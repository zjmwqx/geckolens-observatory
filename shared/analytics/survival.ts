/** Pool age is measured at one observation time, in elapsed 24-hour days. */
export const AGE_BUCKETS = ['<24h', '1-7d', '7-30d', '30d+'] as const;
export type AgeBucket = (typeof AGE_BUCKETS)[number];
export const RESERVE_FLOOR_USD = 10_000;
export const VOLUME_FLOOR_USD = 1_000;

export interface PoolInput {
  address: string;
  name: string;
  venue: string;
  createdAt: string;
  reserveUsd: number;
  volume24hUsd: number;
  /** Earlier observed reserve for this exact pool, if the source has one. */
  initialReserveUsd?: number | null;
}

export interface PoolRow extends PoolInput {
  ageDays: number;
  bucket: AgeBucket;
  survives: boolean;
  decayPct: number | null;
}

export interface SurvivalStats {
  total: number;
  surviving: number;
  survivalRatePct: number | null;
  medianDecayPct: number | null;
  baselinePoolCount: number;
  topSurvivor: PoolRow | null;
}

export interface AgeCohort extends SurvivalStats {
  bucket: AgeBucket;
}
export interface VenueCohort extends SurvivalStats {
  venue: string;
  ageBuckets: AgeCohort[];
}
export interface SurvivalReport extends SurvivalStats {
  pools: PoolRow[];
  venues: VenueCohort[];
  ageBuckets: AgeCohort[];
  insights: string[];
}

const DAY_MS = 86_400_000;

function bucketFor(ageDays: number): AgeBucket {
  if (ageDays < 1) return '<24h';
  if (ageDays < 7) return '1-7d';
  if (ageDays < 30) return '7-30d';
  return '30d+';
}

function stats(rows: PoolRow[]): SurvivalStats {
  const survivors = rows.filter((pool) => pool.survives);
  const changes = rows.flatMap((row) => (row.decayPct === null ? [] : [row.decayPct])).sort((a, b) => a - b);
  const middle = Math.floor(changes.length / 2);
  let medianDecayPct: number | null = null;
  if (changes.length) {
    medianDecayPct = changes.length % 2 ? changes[middle] : (changes[middle - 1] + changes[middle]) / 2;
  }
  return {
    total: rows.length,
    surviving: survivors.length,
    survivalRatePct: rows.length ? (100 * survivors.length) / rows.length : null,
    medianDecayPct,
    baselinePoolCount: changes.length,
    topSurvivor: survivors[0] ?? null,
  };
}

function byAge(rows: PoolRow[]): AgeCohort[] {
  return AGE_BUCKETS.map((bucket) => ({ bucket, ...stats(rows.filter((pool) => pool.bucket === bucket)) }));
}

function compareVenues(venues: VenueCohort[]): string {
  // All listed venues have observations. For tied rates show the smallest leading
  // sample and the largest trailing sample so the denominators stay visible.
  const ranked = [...venues].sort(
    (a, b) => b.surviving / b.total - a.surviving / a.total || a.total - b.total
  );
  const high = ranked[0];
  const low = ranked[ranked.length - 1];
  const rate = (surviving: number, total: number) =>
    ((100 * surviving) / total).toLocaleString('en-US', { maximumFractionDigits: 1 }) + '%';
  const highRate = rate(high.surviving, high.total);
  const lowRate = rate(low.surviving, low.total);
  let comparison =
    high.surviving * low.total === low.surviving * high.total
      ? `The ${venues.length} sampled venues share a qualifying rate of ${highRate}. The counts are ${high.surviving} of ${high.total} on ${high.venue} and ${low.surviving} of ${low.total} on ${low.venue}.`
      : `${high.venue} clears both thresholds in ${high.surviving} of ${high.total} sampled pools (${highRate}), against ${low.surviving} of ${low.total} (${lowRate}) on ${low.venue}.`;
  if (high.surviving === high.total && high.total <= 5) {
    comparison += ` One more ${high.venue} pool below either cutoff would bring its rate to ${rate(high.surviving, high.total + 1)}.`;
  }
  return comparison;
}

export function analyzeSurvival(input: readonly PoolInput[], asOf: string): SurvivalReport {
  const observedAt = Date.parse(asOf);
  if (!Number.isFinite(observedAt)) throw new RangeError('Invalid pool observation time');
  const seen = new Set<string>();
  const pools: PoolRow[] = [];
  for (const pool of input) {
    const ageDays = (observedAt - Date.parse(pool.createdAt)) / DAY_MS;
    if (
      !pool.address ||
      !pool.venue ||
      seen.has(pool.address) ||
      !Number.isFinite(ageDays) ||
      ageDays < 0 ||
      !Number.isFinite(pool.reserveUsd) ||
      pool.reserveUsd < 0 ||
      !Number.isFinite(pool.volume24hUsd) ||
      pool.volume24hUsd < 0
    )
      continue;
    seen.add(pool.address);
    const initial = pool.initialReserveUsd;
    pools.push({
      ...pool,
      ageDays,
      bucket: bucketFor(ageDays),
      survives: pool.reserveUsd >= RESERVE_FLOOR_USD && pool.volume24hUsd >= VOLUME_FLOOR_USD,
      decayPct:
        typeof initial === 'number' && Number.isFinite(initial) && initial > 0
          ? (100 * (initial - pool.reserveUsd)) / initial
          : null,
    });
  }
  pools.sort((a, b) => b.reserveUsd - a.reserveUsd || a.address.localeCompare(b.address, 'en'));
  const all = stats(pools);
  const ageBuckets = byAge(pools);
  const venues = Array.from(new Set(pools.map((pool) => pool.venue)))
    .sort()
    .map((venue) => {
      const venuePools = pools.filter((pool) => pool.venue === venue);
      return { venue, ...stats(venuePools), ageBuckets: byAge(venuePools) };
    });
  const insights: string[] = [];
  if (all.survivalRatePct === null) {
    insights.push('No pools have a valid creation date, reserve and trading volume for this observation.');
  } else {
    insights.push(
      `${all.surviving} of ${all.total} sampled pools (${all.survivalRatePct.toFixed(0)}%) clear both the $10,000 reserve and $1,000 daily trading thresholds.`
    );
    if (venues.length > 1) insights.push(compareVenues(venues));
    const quiet = pools.filter(
      (pool) => pool.reserveUsd >= RESERVE_FLOOR_USD && pool.volume24hUsd < VOLUME_FLOOR_USD
    ).length;
    if (quiet)
      insights.push(
        `${quiet} funded ${quiet === 1 ? 'pool holds' : 'pools hold'} at least $10,000 in reserves yet trade${quiet === 1 ? 's' : ''} below $1,000 a day. Counting liquidity alone would include ${quiet === 1 ? 'it' : 'them'} among the survivors.`
      );
    const lead = all.topSurvivor;
    if (lead)
      insights.push(
        `${lead.name} on ${lead.venue} has the largest reserve among qualifying pools, with ${usd(lead.reserveUsd)} backing ${usd(lead.volume24hUsd)} of trading in the past day.`
      );
    if (all.medianDecayPct === null) {
      insights.push(
        'This sample has no matched earlier reserves, so a median liquidity decline cannot be estimated.'
      );
    } else {
      insights.push(
        `Among ${all.baselinePoolCount} pools with an earlier reserve observation, median liquidity decay was ${all.medianDecayPct.toFixed(1)}%. A negative reading indicates reserve growth.`
      );
    }
  }
  return { ...all, pools, venues, ageBuckets, insights };
}

function usd(amount: number): string {
  return amount.toLocaleString('en-US', { style: 'currency', currency: 'USD', maximumFractionDigits: 0 });
}
