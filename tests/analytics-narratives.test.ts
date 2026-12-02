import { describe, expect, it } from 'vitest';
import { analyzeNarratives, type CategoryInput } from '../shared/analytics/narratives.js';

const asOf = '2026-10-10T00:20:00Z';
function category(name: string, cap: number, volume: number, change: number | null): CategoryInput {
  return { name, marketCapUsd: cap, volume24hUsd: volume, change24hPct: change };
}

describe('narrative rotation', () => {
  it('ranks capital and trading intensity independently and produces sourced copy', () => {
    const rows = [
      category('DeFi', 300, 30, -5),
      category('AI Agents', 100, 90, 6.5),
      category('DePIN', 0, 12, null),
    ];
    const result = analyzeNarratives(rows, asOf, 'SNAPSHOT');
    expect(result.totalMarketCapUsd).toBe(400);
    expect(result.categories[0]).toMatchObject({ name: 'DeFi', marketCapSharePct: 75, velocityPct: 10 });
    expect(result.categories[1].velocityPct).toBe(90);
    expect(result.categories[2]).toMatchObject({
      marketCapSharePct: 0,
      velocityPct: null,
      change24hPct: null,
    });
    expect(result.weeklyNote).toContain('The DeFi basket accounts for 75.0%');
    expect(result.weeklyNote).toContain('The AI Agents basket had the highest turnover');
    expect(result.weeklyNote).toContain('90.0% of market cap, compared with 10.0% for the DeFi basket');
    expect(result.weeklyNote).toContain('11.5 percentage points');
    expect(result.weeklyNote).toContain('https://www.coingecko.com/en/api');
    expect(result.xThread).toContain('1/4');
    expect(result.xThread).toContain('4/4');
    for (const text of [result.weeklyNote, result.xThread]) {
      expect(text).toContain('SNAPSHOT');
      expect(text).toContain('2026-10-10 UTC');
      expect(text).toContain('24 hours');
    }
    expect(result.xThread.split('\n\n').every((post) => post.length <= 280)).toBe(true);
    expect(rows[0].name).toBe('DeFi');
  });

  it('retains zero volume and zero daily change while scrubbing unavailable change', () => {
    const result = analyzeNarratives(
      [category('Memes', 10, 0, NaN), category('AI Agents', 10, 10, 0)],
      asOf,
      'LIVE_PUBLIC'
    );
    expect(result.categories.map((row) => row.name)).toEqual(['AI Agents', 'Memes']);
    expect(result.categories[1]).toMatchObject({ velocityPct: 0, change24hPct: null });
    expect(result.weeklyNote).toContain('The AI Agents basket also recorded the highest turnover');
    expect(result.weeklyNote).toContain('only category');
    expect(result.weeklyNote).toContain('change of 0.0%');
    expect(result.xThread).toContain('LIVE_PUBLIC');
  });

  it('describes a tied daily move without implying a winner', () => {
    const rows = [category('AI', 2, 0, 4), category('DeFi', 1, 0, 4)];
    const result = analyzeNarratives(rows, asOf, 'LIVE_PRO');
    expect(result.weeklyNote).toContain('All 2 categories');
    expect(result.weeklyNote).toContain('+4.0%');
    expect(result.weeklyNote).toContain('no trading volume');
  });

  it('excludes unusable inputs and leaves ratios unavailable at zero market cap', () => {
    const inputs = [
      category('', 2, 1, 0),
      category('bad cap', Infinity, 0, 1),
      category('negative cap', -1, 0, 0),
      category('bad volume', 1, NaN, 0),
      category('neg volume', 1, -1, 0),
      category('RWA', 0, 0, null),
    ];
    const result = analyzeNarratives(inputs, asOf, 'LIVE_PUBLIC');
    expect(result.categories).toHaveLength(1);
    expect(result.categories[0]).toMatchObject({ marketCapSharePct: null, velocityPct: null });
    expect(result.weeklyNote).toContain('unavailable');
    expect(analyzeNarratives([], asOf, 'SNAPSHOT').totalMarketCapUsd).toBe(0);
  });
});
