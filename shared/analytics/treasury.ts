export interface TreasuryInput {
  company: string;
  symbol: string;
  asset: 'BTC' | 'SOL';
  holdings: number;
  entryValueUsd: number | null;
  marketValueUsd: number | null;
}
export interface TreasuryRow extends TreasuryInput {
  pnlUsd: number | null;
  pnlPct: number | null;
  bufferPct: number | null;
  status: 'above-cost' | 'at-cost' | 'underwater' | 'unavailable';
}
export interface TreasuryReport {
  companies: TreasuryRow[];
  insights: string[];
}

function risk(row: TreasuryInput): TreasuryRow {
  const { entryValueUsd: cost, marketValueUsd: value } = row;
  // Disclosures with zero or missing cost give no positive break-even basis.
  if (
    cost === null ||
    value === null ||
    !Number.isFinite(cost) ||
    !Number.isFinite(value) ||
    cost <= 0 ||
    value < 0
  ) {
    return { ...row, pnlUsd: null, pnlPct: null, bufferPct: null, status: 'unavailable' };
  }
  const pnlUsd = value - cost;
  return {
    ...row,
    pnlUsd,
    pnlPct: (100 * pnlUsd) / cost,
    bufferPct: pnlUsd > 0 ? (100 * pnlUsd) / value : 0,
    status: pnlUsd < 0 ? 'underwater' : pnlUsd === 0 ? 'at-cost' : 'above-cost',
  };
}

export function analyzeTreasuries(input: readonly TreasuryInput[]): TreasuryReport {
  const companies = input
    .filter((row) => Number.isFinite(row.holdings) && row.holdings > 0)
    .map(risk)
    .sort(
      (a, b) =>
        (a.bufferPct ?? Infinity) - (b.bufferPct ?? Infinity) || a.company.localeCompare(b.company, 'en')
    );
  const comparable = companies.filter((row) => row.bufferPct !== null);
  const underwater = comparable.filter((row) => row.status === 'underwater').length;
  const insights: string[] = [];
  if (comparable.length) {
    insights.push(
      `${underwater} of ${comparable.length} comparable treasury positions are below their disclosed acquisition cost. A position at or below cost has no remaining drawdown cushion.`
    );
    const widest = comparable[comparable.length - 1];
    if (widest.status === 'above-cost') {
      insights.push(
        `${widest.company} has the largest cushion. Its ${widest.asset} position could fall ${widest.bufferPct!.toFixed(1)}% from its reported value before reaching acquisition cost.`
      );
    }
  } else {
    insights.push(
      'No disclosed positions have both a positive acquisition cost and a current market value for comparison.'
    );
  }
  const missing = companies.length - comparable.length;
  if (missing)
    insights.push(
      `The cushion is unavailable for ${missing} positions with an incomplete valuation or cost basis.`
    );
  return { companies, insights };
}
