import type { DataMode } from '../../shared/analytics/narratives';

export type Mode = DataMode;
export type Section = 'survival' | 'narratives' | 'treasuries' | 'studio';
export interface Trace {
  endpoint: string;
  timestamp: string;
  latencyMs: number;
  mode: Mode;
  status: string;
}
export interface Edition<T> {
  mode: Mode;
  asOf: string;
  data: T;
  provenance: Trace[];
  sourceNote: string;
}
export interface Health {
  mode: Mode;
  proConfigured: boolean;
  solanaSlot: number | null;
  solanaEpoch: number | null;
  solanaTps: number | null;
  pulseAsOf: string | null;
  publicUrl: string;
}
export interface Candles {
  name: string;
  address: string;
  timeframe: string;
  baseSymbol: string;
  quoteSymbol: string;
  candles: { time: number; open: number; high: number; low: number; close: number; volume: number }[];
}
export const formatNumber = (value: number) =>
  new Intl.NumberFormat('en-US', { maximumFractionDigits: 1 }).format(value);
export const pct = (value: number | null, digits = 1) =>
  value === null ? '—' : value.toFixed(digits).replace(/\.0$/, '') + '%';
export const usd = (value: number | null) =>
  value === null
    ? '—'
    : new Intl.NumberFormat('en-US', {
        style: 'currency',
        currency: 'USD',
        notation: 'compact',
        maximumFractionDigits: 2,
      }).format(value);
export const dateLabel = (date: string) =>
  new Date(date).toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
    timeZone: 'UTC',
  });
export const venueColors: Record<string, string> = {
  Raydium: '#c2410c',
  PumpSwap: '#1d4ed8',
  Meteora: '#15803d',
  Orca: '#a98242',
};
export const chartColors = Object.values(venueColors);
export const geckoUrl = 'https://www.coingecko.com/en/api';
