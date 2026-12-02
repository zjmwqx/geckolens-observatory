import { describe, expect, it } from 'vitest';
import { AGE_BUCKETS, analyzeSurvival, type PoolInput } from '../shared/analytics/survival.js';

const asOf = '2026-10-10T12:00:00.000Z';
const DAY = 86_400_000;
function pool(address: string, ageDays: number, values: Partial<PoolInput> = {}): PoolInput {
  return {
    address,
    name: address,
    venue: 'Orca',
    createdAt: new Date(Date.parse(asOf) - ageDays * DAY).toISOString(),
    reserveUsd: 10_000,
    volume24hUsd: 1_000,
    ...values,
  };
}

describe('sampled pool survival', () => {
  it('treats exact age boundaries as the beginning of the next cohort', () => {
    const data = [pool('new', 0), pool('23h', 23 / 24), pool('day', 1), pool('week', 7), pool('month', 30)];
    const report = analyzeSurvival(data, asOf);
    expect(report.ageBuckets.map((row) => row.bucket)).toEqual(AGE_BUCKETS);
    expect(report.ageBuckets.map((row) => row.total)).toEqual([2, 1, 1, 1]);
    expect(report.venues[0].ageBuckets).toEqual(report.ageBuckets);
    expect(report.venues[0].surviving).toBe(5);
    expect(report.survivalRatePct).toBe(100);
    expect(report.topSurvivor?.address).toBe('23h');
    expect(data[0].address).toBe('new');
  });

  it('requires both thresholds independently and includes a funded pool with no trades in the denominator', () => {
    const report = analyzeSurvival(
      [
        pool('quiet', 12, { volume24hUsd: 0, reserveUsd: 105_000 }),
        pool('small', 35, { venue: 'Raydium', reserveUsd: 9_999, volume24hUsd: 9_000 }),
        pool('liquid', 2, { venue: 'Raydium', reserveUsd: 15_000 }),
        pool('threshold', 2),
      ],
      asOf
    );
    expect(report.total).toBe(4);
    expect(report.surviving).toBe(2);
    expect(report.survivalRatePct).toBe(50);
    expect(report.topSurvivor?.address).toBe('liquid');
    expect(report.venues.map((row) => [row.venue, row.survivalRatePct])).toEqual([
      ['Orca', 50],
      ['Raydium', 50],
    ]);
    expect(report.venues[1].ageBuckets[0].survivalRatePct).toBeNull();
    expect(report.insights[1]).toContain('share a qualifying rate of 50%');
    expect(report.insights[1]).toContain('1 of 2 on Orca and 1 of 2 on Raydium');
    expect(report.insights.join(' ')).toContain('1 funded pool holds');
    expect(report.insights.join(' ')).toContain('$15,000');
    expect(report.medianDecayPct).toBeNull();
  });

  it('compares venue counts and quantifies how one missed cutoff changes a thin perfect rate', () => {
    const rows = [
      pool('a1', 1),
      pool('a2', 2),
      ...Array.from({ length: 4 }, (_, index) => pool('b' + index, 1, { venue: 'Raydium' })),
      ...Array.from({ length: 7 }, (_, index) =>
        pool('c' + index, 1, { venue: 'PumpSwap', volume24hUsd: index < 4 ? 1000 : 999 })
      ),
    ];
    const note = analyzeSurvival(rows, asOf).insights[1];
    expect(note).toContain('Orca clears both thresholds in 2 of 2 sampled pools (100%)');
    expect(note).toContain('4 of 7 (57.1%) on PumpSwap');
    expect(note).toContain('bring its rate to 66.7%');
    expect(analyzeSurvival([...rows].reverse(), asOf).insights[1]).toBe(note);
  });

  it('keeps the venue comparison factual for a larger perfect sample', () => {
    const data = [
      ...Array.from({ length: 6 }, (_, index) => pool(String(index), 2)),
      pool('miss', 3, { venue: 'Meteora', volume24hUsd: 50 }),
    ];
    expect(analyzeSurvival(data, asOf).insights[1]).toBe(
      'Orca clears both thresholds in 6 of 6 sampled pools (100%), against 0 of 1 (0%) on Meteora.'
    );
  });

  it('reports a measured zero separately from an unobserved cohort', () => {
    const report = analyzeSurvival(
      [pool('a', 0, { volume24hUsd: 999 }), pool('b', 0, { volume24hUsd: 0 })],
      asOf
    );
    expect(report.surviving).toBe(0);
    expect(report.topSurvivor).toBeNull();
    expect(report.ageBuckets[0].survivalRatePct).toBe(0);
    expect(report.ageBuckets[1].survivalRatePct).toBeNull();
    expect(report.insights[1]).toContain('2 funded pools hold');
    expect(report.insights.join(' ')).toContain('2 funded pools hold');
  });

  it('takes the median of paired reserve declines, preserving increases and ignoring absent baselines', () => {
    const rows = [
      pool('doubled', 10, { initialReserveUsd: 5_000 }),
      pool('unchanged', 10, { initialReserveUsd: 10_000 }),
      pool('halved', 10, { initialReserveUsd: 20_000 }),
      pool('unobserved', 10, { initialReserveUsd: null }),
      pool('zero-start', 10, { initialReserveUsd: 0 }),
      pool('unknown-start', 10, { initialReserveUsd: NaN }),
    ];
    expect(analyzeSurvival(rows.slice(0, 2), asOf).medianDecayPct).toBe(-50);
    const report = analyzeSurvival(rows, asOf);
    expect(report.medianDecayPct).toBe(0);
    expect(report.baselinePoolCount).toBe(3);
    expect(report.insights.join(' ')).toContain('3 pools with an earlier');
    expect(report.pools.find((row) => row.address === 'halved')?.decayPct).toBe(50);
  });

  it('removes repeat addresses across feeds and rejects invalid or future-dated observations', () => {
    const rows = [
      pool('', 1),
      pool('venue', 1, { venue: '' }),
      pool('date', 1, { createdAt: 'unknown' }),
      pool('future', -1),
      pool('reserve', 1, { reserveUsd: Infinity }),
      pool('negative reserve', 1, { reserveUsd: -1 }),
      pool('vol', 1, { volume24hUsd: NaN }),
      pool('negative volume', 1, { volume24hUsd: -1 }),
      pool('a', 1),
      pool('a', 12, { venue: 'Meteora', reserveUsd: 1 }),
    ];
    const result = analyzeSurvival(rows, asOf);
    expect(result.total).toBe(1);
    expect(result.pools[0]).toMatchObject({ venue: 'Orca', ageDays: 1 });
  });

  it('keeps empty statistics undefined and requires a valid observation time', () => {
    const result = analyzeSurvival([], asOf);
    expect(result).toMatchObject({
      survivalRatePct: null,
      topSurvivor: null,
      medianDecayPct: null,
      venues: [],
    });
    expect(result.insights[0]).toContain('No pools');
    expect(() => analyzeSurvival([], 'unavailable')).toThrow(RangeError);
  });
});
