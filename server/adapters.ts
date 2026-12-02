import type { PoolInput } from '../shared/analytics/survival.js';
import type { CategoryInput } from '../shared/analytics/narratives.js';
import type { TreasuryInput } from '../shared/analytics/treasury.js';

export const WRAPPED_SOL = 'So11111111111111111111111111111111111111112';
export const SOL_USDC = 'Czfq3xZZDmsdGdUyrNLtRhGc47cXcZtLG4crryfu44zE';
export const poolFeeds = ['new_pools', 'trending_pools', 'pools'] as const;
export const baskets: Record<string, string[]> = {
  'AI Agents': ['ai-rig-complex', 'zerebro', 'goatseus-maximus'],
  Memecoins: ['bonk', 'dogwifcoin', 'popcat'],
  DeFi: ['jupiter-exchange-solana', 'raydium', 'jito-governance-token', 'orca'],
  DePIN: ['helium', 'hivemapper', 'nosana', 'render-token'],
  'RWA / Tokenized Stocks': ['tesla-xstock', 'nvidia-xstock', 'sp500-xstock', 'apple-xstock'],
};
export const marketsPath =
  '/coins/markets?' +
  new URLSearchParams({
    vs_currency: 'usd',
    ids: Object.values(baskets).flat().join(','),
    per_page: '100',
  }).toString();

function object(value: unknown): Record<string, unknown> {
  return typeof value === 'object' && value !== null ? (value as Record<string, unknown>) : {};
}

function string(value: unknown): string {
  return typeof value === 'string' ? value : '';
}

function numeric(value: unknown): number | null {
  if (typeof value !== 'number' && !(typeof value === 'string' && value.trim())) return null;
  const n = Number(value);
  return Number.isFinite(n) ? n : null;
}

function nonnegative(value: unknown): number | null {
  const n = numeric(value);
  return n !== null && n >= 0 ? n : null;
}

function array(value: unknown): unknown[] {
  if (!Array.isArray(value)) throw new Error('Incomplete response');
  return value;
}

export function parsePools(payload: unknown): PoolInput[] {
  return array(object(payload).data).flatMap((item) => {
    const row = object(item);
    const attr = object(row.attributes);
    const dexId = string(object(object(object(row.relationships).dex).data).id);
    const venue = Object.entries({
      raydium: 'Raydium',
      orca: 'Orca',
      meteora: 'Meteora',
      pumpswap: 'PumpSwap',
    }).find(([id]) => dexId === id || dexId.startsWith(id + '-'))?.[1];
    const reserveUsd = nonnegative(attr.reserve_in_usd);
    const volume24hUsd = nonnegative(object(attr.volume_usd).h24);
    const address = string(attr.address);
    const createdAt = string(attr.pool_created_at);
    const name = string(attr.name);
    if (
      !venue ||
      reserveUsd === null ||
      volume24hUsd === null ||
      !address ||
      !name ||
      !Number.isFinite(Date.parse(createdAt))
    )
      return [];
    return [{ address, name, venue, createdAt, reserveUsd, volume24hUsd }];
  });
}

export function parseBaskets(payload: unknown): CategoryInput[] {
  const byId = new Map(array(payload).map((item) => [object(item).id, object(item)]));
  return Object.entries(baskets).map(([name, ids]) => {
    let marketCapUsd = 0;
    let volume24hUsd = 0;
    let previousCap = 0;
    let completeChange = true;
    for (const id of ids) {
      const coin = byId.get(id);
      const cap = nonnegative(coin?.market_cap);
      const volume = nonnegative(coin?.total_volume);
      if (cap === null || cap === 0 || volume === null) throw new Error('Incomplete basket');
      marketCapUsd += cap;
      volume24hUsd += volume;
      const delta = numeric(coin?.market_cap_change_24h);
      if (delta === null || cap - delta <= 0) completeChange = false;
      else previousCap += cap - delta;
    }
    const change24hPct = completeChange ? (marketCapUsd / previousCap - 1) * 100 : null;
    return { name, marketCapUsd, volume24hUsd, change24hPct };
  });
}

export function parseHoldings(payload: unknown, asset: 'BTC' | 'SOL'): TreasuryInput[] {
  const holdings = array(object(payload).companies).flatMap((item) => {
    const row = object(item);
    const company = string(row.name);
    const units = nonnegative(row.total_holdings);
    if (!company || units === null || units === 0) return [];
    return [
      {
        company,
        symbol: string(row.symbol),
        asset,
        holdings: units,
        entryValueUsd: nonnegative(row.total_entry_value_usd),
        marketValueUsd: nonnegative(row.total_current_value_usd),
      },
    ];
  });
  if (!holdings.length) throw new Error('No company observations');
  return holdings;
}

export type Timeframe = 'day' | 'hour';
export interface Candle {
  time: number;
  open: number;
  high: number;
  low: number;
  close: number;
  volume: number;
}
export interface PoolMeta {
  address: string;
  name: string;
  baseSymbol: string;
  quoteSymbol: string;
}
export type TokenSide = 'base' | 'quote';
export interface ChartData extends PoolMeta {
  timeframe: Timeframe;
  candles: Candle[];
  pricedToken?: TokenSide;
  pricedSymbol?: string;
}

export function parseMetadata(payload: unknown): PoolMeta {
  const attr = object(object(object(payload).data).attributes);
  const address = string(attr.address);
  const name = string(attr.name);
  if (!address || !name) throw new Error('Missing pool metadata');
  const [baseSymbol, quote = ''] = name.split(' / ');
  return { address, name, baseSymbol, quoteSymbol: quote.split(' ')[0] };
}

export function selectMintPool(payload: unknown, mint: string): { meta: PoolMeta; side: TokenSide } {
  const candidates = array(object(payload).data)
    .flatMap((item) => {
      const row = object(item);
      const relations = object(row.relationships);
      const side = (['base', 'quote'] as const).find(
        (s) => object(object(relations[s + '_token']).data).id === 'solana_' + mint
      );
      if (!side) return [];
      return [{ row, side, reserve: nonnegative(object(row.attributes).reserve_in_usd) ?? 0 }];
    })
    .sort((a, b) => b.reserve - a.reserve);
  if (!candidates.length) throw new Error('No matching pools');
  return { meta: parseMetadata({ data: candidates[0].row }), side: candidates[0].side };
}

export function parseCandles(payload: unknown): Candle[] {
  const observations = array(object(object(object(payload).data).attributes).ohlcv_list);
  const points = new Map<number, Candle>();
  for (const observation of observations) {
    if (!Array.isArray(observation) || observation.length < 6) continue;
    const [time, open, high, low, close, volume] = observation.map(nonnegative);
    if (
      time === null ||
      open === null ||
      high === null ||
      low === null ||
      close === null ||
      volume === null ||
      time <= 0 ||
      high < Math.max(open, close) ||
      low > Math.min(open, close)
    )
      continue;
    points.set(time, { time, open, high, low, close, volume });
  }
  if (!points.size) throw new Error('No OHLCV observations for this pool');
  return [...points.values()].sort((a, b) => a.time - b.time);
}
