export type DataMode = 'LIVE_PRO' | 'LIVE_PUBLIC' | 'SNAPSHOT';

export interface CategoryInput {
  name: string;
  marketCapUsd: number;
  volume24hUsd: number;
  change24hPct: number | null;
}
export interface CategoryRow extends CategoryInput {
  marketCapSharePct: number | null;
  velocityPct: number | null;
}
export interface NarrativeReport {
  categories: CategoryRow[];
  totalMarketCapUsd: number;
  weeklyNote: string;
  xThread: string;
  insights: string[];
}

const percent = (value: number) => `${value.toFixed(1)}%`;
const signed = (value: number) => `${value > 0 ? '+' : ''}${percent(value)}`;

export function analyzeNarratives(
  input: readonly CategoryInput[],
  asOf: string,
  mode: DataMode
): NarrativeReport {
  const date = new Date(asOf).toISOString().slice(0, 10);
  const valid = input.filter(
    (row) =>
      row.name &&
      Number.isFinite(row.marketCapUsd) &&
      row.marketCapUsd >= 0 &&
      Number.isFinite(row.volume24hUsd) &&
      row.volume24hUsd >= 0
  );
  const totalMarketCapUsd = valid.reduce((sum, row) => sum + row.marketCapUsd, 0);
  const categories = valid
    .map((row) => ({
      ...row,
      change24hPct: Number.isFinite(row.change24hPct) ? row.change24hPct : null,
      marketCapSharePct: totalMarketCapUsd > 0 ? (100 * row.marketCapUsd) / totalMarketCapUsd : null,
      velocityPct: row.marketCapUsd > 0 ? (100 * row.volume24hUsd) / row.marketCapUsd : null,
    }))
    .sort((a, b) => b.marketCapUsd - a.marketCapUsd || a.name.localeCompare(b.name, 'en'));

  const insights: string[] = [];
  const largest = categories[0];
  if (largest && largest.marketCapSharePct !== null) {
    insights.push(
      `The ${largest.name} basket accounts for ${percent(largest.marketCapSharePct)} of tracked market cap, the largest share in the sample.`
    );
  } else {
    insights.push(
      'The observed basket has no reported positive market cap. Market share and turnover comparisons are unavailable.'
    );
  }
  const busiest = categories.reduce<CategoryRow | null>((best, row) => {
    if (row.velocityPct === null) return best;
    return best === null || row.velocityPct > best.velocityPct! ? row : best;
  }, null);
  if (busiest) {
    if (busiest.velocityPct === 0) {
      insights.push(
        'The baskets with positive market cap recorded no trading volume over the past 24 hours.'
      );
    } else if (busiest === largest) {
      insights.push(
        `The ${largest.name} basket also recorded the highest turnover. Its 24-hour trading volume equaled ${percent(busiest.velocityPct!)} of its market cap.`
      );
    } else {
      insights.push(
        `The ${busiest.name} basket had the highest turnover. Its daily volume equaled ${percent(busiest.velocityPct!)} of market cap, compared with ${percent(largest.velocityPct!)} for the ${largest.name} basket.`
      );
    }
  }
  const movers = categories
    .filter((row): row is CategoryRow & { change24hPct: number } => row.change24hPct !== null)
    .sort((a, b) => b.change24hPct - a.change24hPct);
  if (movers.length > 1) {
    const strongest = movers[0];
    const weakest = movers[movers.length - 1];
    const spread = strongest.change24hPct - weakest.change24hPct;
    if (spread > 0) {
      insights.push(
        `Over 24 hours, the market cap of the ${strongest.name} basket moved ${signed(strongest.change24hPct)}, against ${signed(weakest.change24hPct)} for the ${weakest.name} basket. The gap was ${spread.toFixed(1)} percentage points.`
      );
    } else {
      insights.push(
        `All ${movers.length} categories with a reported daily change moved ${signed(strongest.change24hPct)} over 24 hours.`
      );
    }
  } else if (movers.length === 1) {
    insights.push(
      `The ${movers[0].name} basket recorded a 24-hour market-cap change of ${signed(movers[0].change24hPct)}. It is the only category with a reported daily change.`
    );
  }
  const credit = `Data powered by CoinGecko API · ${mode}`;
  const weeklyNote = [
    '# Weekly Research Note',
    `GeckoLens Observatory · ${date} UTC · ${mode}`,
    '## Solana narrative rotation',
    ...insights,
    'The edition compares a 24-hour window. Sector shares use the combined capitalization of the tracked categories. Trading volume measures gross activity and cannot establish the direction of capital flows.',
    `[Data powered by CoinGecko API](https://www.coingecko.com/en/api) · ${mode}`,
  ].join('\n\n');
  const posts = [
    `Solana narrative rotation · ${date} UTC · ${mode}\n${insights[0]}`,
    ...insights.slice(1),
    `The window is 24 hours. Shares are relative to the tracked basket. ${credit}\nhttps://www.coingecko.com/en/api`,
  ];
  const xThread = posts.map((post, i) => `${i + 1}/${posts.length} ${post}`).join('\n\n');
  return { categories, totalMarketCapUsd, weeklyNote, xThread, insights };
}
