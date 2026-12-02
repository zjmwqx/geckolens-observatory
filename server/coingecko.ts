import { analyzeSurvival, type PoolInput } from '../shared/analytics/survival.js';
import { analyzeNarratives, type CategoryInput, type DataMode } from '../shared/analytics/narratives.js';
import { analyzeTreasuries, type TreasuryInput } from '../shared/analytics/treasury.js';
import archiveFile from './archive.json' with { type: 'json' };
import {
  marketsPath,
  parseBaskets,
  parseCandles,
  parseHoldings,
  parseMetadata,
  parsePools,
  poolFeeds,
  selectMintPool,
  SOL_USDC,
  WRAPPED_SOL,
  type ChartData,
  type Timeframe,
  type PoolMeta,
  type TokenSide,
} from './adapters.js';

export interface Trace {
  endpoint: string;
  timestamp: string;
  latencyMs: number;
  mode: DataMode;
  status: string;
}
export interface Envelope<T> {
  mode: DataMode;
  asOf: string;
  sourceNote: string;
  provenance: Trace[];
  data: T;
}
type LiveMode = Exclude<DataMode, 'SNAPSHOT'>;
type Provider = 'onchain' | 'market';
type Reader = (provider: Provider, path: string) => Promise<unknown>;
interface Capture<T> {
  asOf: string;
  sources: Trace[];
  data: T;
}
interface Archive {
  baseline: { asOf: string; reserveByAddress: Record<string, number>; sources: Trace[] };
  survival: Capture<PoolInput[]>;
  narratives: Capture<CategoryInput[]>;
  treasuries: Capture<TreasuryInput[]>;
  charts: Record<string, Capture<ChartData>>;
}
const archive = archiveFile as Archive;
const BASE = {
  LIVE_PRO: {
    market: 'https://pro-api.coingecko.com/api/v3',
    onchain: 'https://pro-api.coingecko.com/api/v3/onchain',
  },
  LIVE_PUBLIC: {
    market: 'https://api.coingecko.com/api/v3',
    onchain: 'https://api.geckoterminal.com/api/v2',
  },
};
export interface ClientOptions {
  key?: string;
  offline?: boolean;
  fetchImpl?: typeof fetch;
  now?: () => number;
  ttlMs?: number;
}
class UpstreamError extends Error {
  constructor(readonly status: number) {
    super('Upstream HTTP ' + status);
  }
}
export class ChartUnavailable extends Error {
  constructor(
    readonly status: number,
    message: string
  ) {
    super(message);
  }
}
async function collect<T>(promises: Promise<T>[]): Promise<T[]> {
  const outcomes = await Promise.allSettled(promises);
  return outcomes.map((result) => {
    if (result.status === 'rejected') throw result.reason;
    return result.value;
  });
}

export class CoinGecko {
  private readonly key: string;
  private readonly offline: boolean;
  private readonly fetchImpl: typeof fetch;
  private readonly now: () => number;
  private readonly ttlMs: number;
  private readonly cache = new Map<string, { expires: number; value: Promise<unknown> }>();

  constructor(options: ClientOptions = {}) {
    this.key = (options.key ?? process.env.COINGECKO_API_KEY ?? '').trim();
    this.offline = options.offline ?? process.env.OBSERVATORY_OFFLINE === '1';
    this.fetchImpl = options.fetchImpl ?? fetch;
    this.now = options.now ?? Date.now;
    this.ttlMs = options.ttlMs ?? 180_000;
  }
  get proConfigured() {
    return Boolean(this.key);
  }

  private cached<T>(key: string, load: () => Promise<T>): Promise<T> {
    const existing = this.cache.get(key);
    if (existing && existing.expires > this.now()) return existing.value as Promise<T>;
    if (!existing && this.cache.size >= 128) this.cache.delete(this.cache.keys().next().value!);
    const entry = { expires: this.now() + this.ttlMs, value: load() };
    this.cache.set(key, entry);
    entry.value.catch(() => {
      if (this.cache.get(key) === entry) this.cache.delete(key);
    });
    return entry.value;
  }

  private async source<T>(
    id: string,
    captured: Capture<T> | undefined,
    sourceNote: string,
    load: (read: Reader) => Promise<T>
  ): Promise<Envelope<T>> {
    const provenance: Trace[] = [];
    const tiers: LiveMode[] = this.offline ? [] : this.key ? ['LIVE_PRO', 'LIVE_PUBLIC'] : ['LIVE_PUBLIC'];
    let missing = this.offline;
    for (const mode of tiers) {
      const read: Reader = async (provider, path) => {
        const endpoint = BASE[mode][provider] + path;
        const start = this.now();
        let status = 'Connection failed';
        try {
          const response = await this.fetchImpl(endpoint, {
            headers:
              mode === 'LIVE_PRO'
                ? { 'x-cg-pro-api-key': this.key, Accept: 'application/json' }
                : { Accept: 'application/json' },
            signal: AbortSignal.timeout(5_000),
            redirect: 'error',
          });
          status = 'HTTP ' + response.status;
          if (!response.ok) throw new UpstreamError(response.status);
          return await response.json();
        } finally {
          provenance.push({
            endpoint,
            timestamp: new Date(start).toISOString(),
            latencyMs: this.now() - start,
            mode,
            status,
          });
        }
      };
      try {
        const data = await load(read);
        return { mode, data, asOf: new Date(this.now()).toISOString(), sourceNote, provenance };
      } catch (error) {
        missing =
          (error instanceof UpstreamError && [400, 404, 422].includes(error.status)) ||
          (error instanceof ChartUnavailable && error.status === 404);
        if (!(error instanceof UpstreamError) && provenance.at(-1)?.status === 'HTTP 200') {
          provenance[provenance.length - 1].status += ' · incomplete observations';
        }
      }
    }
    if (!captured)
      throw new ChartUnavailable(
        missing ? 404 : 503,
        missing
          ? 'No chart for this address is available from the selected sources. Check the mint or pool address.'
          : 'The data provider is temporarily unavailable and this pool has no archived chart.'
      );
    return {
      mode: 'SNAPSHOT',
      asOf: captured.asOf,
      data: captured.data,
      sourceNote,
      provenance: [
        ...provenance,
        ...captured.sources.map((trace) => ({ ...trace, status: 'Archived ' + trace.status })),
        {
          endpoint: 'archive/' + id,
          timestamp: captured.asOf,
          latencyMs: 0,
          mode: 'SNAPSHOT',
          status: 'Dated public API capture',
        },
      ],
    };
  }

  survival() {
    return this.cached('survival', async () => {
      const { baseline } = archive;
      const sourceNote =
        'First pages of new, trending and top Solana pools, deduplicated by address across four venue families. This cross-section favors visible pools. Reserve change compares matched addresses with the archived observation at ' +
        baseline.asOf +
        '.';
      const result = await this.source('survival', archive.survival, sourceNote, async (read) => {
        const feeds = await collect(
          poolFeeds.map(async (feed) =>
            parsePools(await read('onchain', '/networks/solana/' + feed + '?page=1'))
          )
        );
        const pools = [...new Map(feeds.flat().map((pool) => [pool.address, pool])).values()];
        if (!pools.length) throw new Error('Empty pool observations');
        return pools;
      });
      const paired = result.data.map((pool) => ({
        ...pool,
        initialReserveUsd: baseline.reserveByAddress[pool.address] ?? null,
      }));
      return {
        ...result,
        provenance: [
          ...result.provenance,
          ...baseline.sources.map((trace) => ({ ...trace, status: 'Reserve baseline · ' + trace.status })),
        ],
        data: analyzeSurvival(paired, result.asOf),
      };
    });
  }

  narratives() {
    return this.cached('narratives', async () => {
      const sourceNote =
        'Five mutually exclusive editorial baskets of 18 Solana-linked assets. CoinGecko reports asset-wide market caps and volumes across trading venues. Daily change uses the sum of constituent market-cap changes against the reconstructed prior cap.';
      const result = await this.source('narratives', archive.narratives, sourceNote, async (read) =>
        parseBaskets(await read('market', marketsPath))
      );
      return { ...result, data: analyzeNarratives(result.data, result.asOf, result.mode) };
    });
  }

  treasuries() {
    return this.cached('treasuries', async () => {
      const sourceNote =
        'CoinGecko public treasury disclosures for BTC and SOL. Filings can lag trading markets. Missing or zero cost bases have no calculable break-even buffer.';
      const result = await this.source('treasuries', archive.treasuries, sourceNote, async (read) => {
        const legs = await collect(
          [
            ['BTC', 'bitcoin'],
            ['SOL', 'solana'],
          ].map(async ([asset, id]) =>
            parseHoldings(await read('market', '/companies/public_treasury/' + id), asset as 'BTC' | 'SOL')
          )
        );
        return legs.flat();
      });
      return { ...result, data: analyzeTreasuries(result.data) };
    });
  }

  chart(requested: string, timeframe: Timeframe) {
    const address = requested === WRAPPED_SOL ? SOL_USDC : requested;
    const key = address + ':' + timeframe;
    return this.cached('chart:' + key, async () => {
      const sourceNote =
        'Up to 60 observed USD candles. Pool addresses select the base token. Mints select their side of the most liquid returned pair, with wrapped SOL pinned to Orca SOL/USDC. Intervals use UTC. The latest candle can still be open, and intervals without trades may be absent.';
      const archiveKey =
        address === 'JUPyiwrYJFskUPiHa7hkeR8VUtAeFoSYbKedZNsDvCN'
          ? 'C8Gr6AUuq9hEdSYJzoEpNcdjpojPZwqG5MtQbeouNNwg:' + timeframe
          : key;
      const result = await this.source(
        'charts/' + archiveKey,
        archive.charts[archiveKey],
        sourceNote,
        async (read) => {
          const base = '/networks/solana';
          let meta: PoolMeta;
          let side: TokenSide = 'base';
          try {
            meta = parseMetadata(await read('onchain', base + '/pools/' + address));
          } catch (error) {
            if (!(error instanceof UpstreamError) || ![400, 404, 422].includes(error.status)) throw error;
            const candidates = await read('onchain', base + '/tokens/' + address + '/pools?page=1');
            try {
              const match = selectMintPool(candidates, address);
              meta = match.meta;
              side = match.side;
            } catch {
              throw new ChartUnavailable(404, 'No active pool for this mint');
            }
          }
          const candles = parseCandles(
            await read(
              'onchain',
              base +
                '/pools/' +
                meta.address +
                '/ohlcv/' +
                timeframe +
                '?aggregate=1&limit=60&currency=usd&token=' +
                side
            )
          );
          return {
            ...meta,
            timeframe,
            candles,
            pricedToken: side,
            pricedSymbol: side === 'base' ? meta.baseSymbol : meta.quoteSymbol,
          };
        }
      );
      return {
        ...result,
        data: {
          ...result.data,
          pricedToken: result.data.pricedToken ?? 'base',
          pricedSymbol: result.data.pricedSymbol ?? result.data.baseSymbol,
        },
      };
    });
  }
}
