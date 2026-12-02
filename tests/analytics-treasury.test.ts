import { describe, expect, it } from 'vitest';
import { analyzeTreasuries, type TreasuryInput } from '../shared/analytics/treasury.js';

function holding(company: string, cost: number | null, value: number | null, units = 5): TreasuryInput {
  return {
    asset: 'SOL',
    company,
    symbol: company,
    holdings: units,
    entryValueUsd: cost,
    marketValueUsd: value,
  };
}

describe('treasury cushion', () => {
  it('measures PnL against entry value and break-even drawdown against current value', () => {
    const report = analyzeTreasuries([
      holding('Above', 100, 125),
      holding('Below', 100, 60),
      holding('At', 100, 100),
    ]);
    expect(report.companies[2]).toMatchObject({
      company: 'Above',
      pnlUsd: 25,
      pnlPct: 25,
      bufferPct: 20,
      status: 'above-cost',
    });
    expect(report.companies[1]).toMatchObject({
      company: 'Below',
      pnlUsd: -40,
      pnlPct: -40,
      bufferPct: 0,
      status: 'underwater',
    });
    expect(report.companies[0]).toMatchObject({ company: 'At', pnlPct: 0, bufferPct: 0, status: 'at-cost' });
    expect(report.insights.join(' ')).toContain('1 of 3');
    expect(report.insights.join(' ')).toContain('20.0%');
  });

  it('distinguishes a total loss from an unreported valuation', () => {
    const report = analyzeTreasuries([holding('Absent', 10, null), holding('Empty', 10, 0)]);
    expect(report.companies[0]).toMatchObject({
      company: 'Empty',
      pnlPct: -100,
      bufferPct: 0,
      status: 'underwater',
    });
    expect(report.companies[1]).toMatchObject({
      company: 'Absent',
      pnlPct: null,
      bufferPct: null,
      status: 'unavailable',
    });
    expect(report.insights.join(' ')).toContain('unavailable for 1');
  });

  it('does not infer cost basis or percentages for missing/invalid disclosures', () => {
    const rows = [
      holding('zero-cost', 0, 10),
      holding('unknown cost', null, 10),
      holding('negative cost', -1, 10),
      holding('nonfinite cost', Infinity, 1),
      holding('nonfinite value', 1, Infinity),
      holding('negative value', 1, -1),
    ];
    const report = analyzeTreasuries(rows);
    expect(report.companies).toHaveLength(rows.length);
    for (const row of report.companies) {
      expect(row).toMatchObject({ pnlUsd: null, pnlPct: null, bufferPct: null, status: 'unavailable' });
    }
    expect(report.insights.join(' ')).toContain('No disclosed positions');
  });

  it('excludes zero, negative and nonfinite holdings and handles an empty list', () => {
    expect(
      analyzeTreasuries([holding('a', 1, 2, 0), holding('b', 2, 3, -1), holding('c', 1, 2, NaN)]).companies
    ).toEqual([]);
    expect(analyzeTreasuries([]).companies).toEqual([]);
  });
});
