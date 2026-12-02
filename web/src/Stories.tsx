import { useState } from 'react';
import { Activity, ChevronLeft, ChevronRight, FileText, Landmark, Layers, Newspaper } from 'lucide-react';
import type { NarrativeReport } from '../../shared/analytics/narratives';
import type { TreasuryReport } from '../../shared/analytics/treasury';
import { BarPlot, CardTitle, ChartFoot, CopyButton, SelectField } from './components';
import { chartColors, formatNumber, pct, usd } from './types';

const metrics = {
  'Market share': 'marketCapSharePct',
  '24h change': 'change24hPct',
  Velocity: 'velocityPct',
} as const;
type Metric = keyof typeof metrics;
const metricHints: Record<Metric, string> = {
  'Market share': 'Category capitalization as a share of the tracked basket.',
  '24h change': 'Change in category market capitalization over the last 24 hours.',
  Velocity: '24-hour trading volume relative to category market cap.',
};
export function Narratives({ report }: { report: NarrativeReport }) {
  const [metric, setMetric] = useState<Metric>('Market share');
  const [format, setFormat] = useState('Research note');
  const rows = report.categories.map((cat, i) => ({
    name: cat.name,
    value: cat[metrics[metric]],
    color: chartColors[i % chartColors.length],
    detail: usd(cat.volume24hUsd) + ' in 24h volume · ' + usd(cat.marketCapUsd) + ' market cap',
  }));
  const note = report.weeklyNote
    .split(/\n\s*\n/)
    .filter((p) => !p.startsWith('# ') && !p.startsWith('[Data powered'));
  return (
    <>
      <div className="study-grid">
        <section className="paper-card">
          <div className="card-pad">
            <CardTitle label="Sector comparison" icon={<Activity size={14} />} title="The rotation chart" />
            <p className="card-desc">{metricHints[metric]}</p>
            <div className="segments chart-metric" role="group" aria-label="Category metric">
              {(Object.keys(metrics) as Metric[]).map((k) => (
                <button key={k} aria-pressed={metric === k} onClick={() => setMetric(k)}>
                  {k}
                </button>
              ))}
            </div>
            {rows.length ? (
              <BarPlot
                title={metric + ' by sector'}
                rows={rows}
                fixedMax={metric === 'Market share' ? 100 : undefined}
              />
            ) : (
              <p className="empty">No categories in this observation.</p>
            )}
          </div>
          <ChartFoot>{report.categories.length} categories</ChartFoot>
        </section>
        <aside className="readout">
          <span className="eyebrow">
            <Layers size={15} />
            Sector readout
          </span>
          <h2>Where activity concentrates</h2>
          <div className="readout-stat">{usd(report.totalMarketCapUsd)}</div>
          <p className="stat-deck">Combined market cap of the tracked basket.</p>
          <div className="note-divider" />
          <p className="readout-body">{report.insights[1] ?? report.insights[0]}</p>
          <ChartFoot />
        </aside>
      </div>
      <section className="paper-card note-paper">
        <div className="card-pad">
          <CardTitle
            label="From the research desk"
            icon={<Newspaper size={15} />}
            title="Weekly Research Note"
          />
          <div className="note-tools">
            <div className="segments" role="group" aria-label="Publication format">
              {['Research note', 'X thread'].map((k) => (
                <button key={k} aria-pressed={format === k} onClick={() => setFormat(k)}>
                  {k}
                </button>
              ))}
            </div>
            <div className="actions">
              <CopyButton label="Copy Markdown" value={report.weeklyNote} />
              <CopyButton label="Copy X Thread" value={report.xThread} />
            </div>
          </div>
          <div className="note-copy">
            {format === 'X thread'
              ? report.xThread.split(/\n\s*\n/).map((p, i) => (
                  <p key={i} className="thread-post">
                    {p}
                  </p>
                ))
              : note.map((p, i) =>
                  p.startsWith('## ') ? <h3 key={i}>{p.slice(3)}</h3> : <p key={i}>{p}</p>
                )}
          </div>
        </div>
        <ChartFoot>24-hour observation window</ChartFoot>
      </section>
    </>
  );
}
export function Treasuries({ report }: { report: TreasuryReport }) {
  const [asset, setSelectedAsset] = useState('All assets');
  const [page, setPage] = useState(0);
  const setAsset = (next: string) => {
    setSelectedAsset(next);
    setPage(0);
  };
  const rows = report.companies.filter((row) => asset === 'All assets' || row.asset === asset);
  const pageSize = 12;
  const maxPage = Math.max(0, Math.ceil(rows.length / pageSize) - 1);
  const pageIndex = Math.min(page, maxPage);
  const pageStart = pageIndex * pageSize;
  const comparable = rows.filter((row) => row.bufferPct !== null);
  const widest = [...comparable].sort((a, b) => b.bufferPct! - a.bufferPct!).slice(0, 6);
  const strongest = widest[0];
  return (
    <>
      <div className="study-grid">
        <section className="paper-card">
          <div className="card-pad">
            <CardTitle
              label="Balance-sheet exposure"
              icon={<Landmark size={15} />}
              title="Distance to break-even"
            />
            <p className="card-desc">
              Asset price decline each holding can absorb before falling below cost.
            </p>
            <div className="segments chart-metric" role="group" aria-label="Filter treasury asset">
              {['All assets', 'SOL', 'BTC'].map((k) => (
                <button key={k} aria-pressed={asset === k} onClick={() => setAsset(k)}>
                  {k}
                </button>
              ))}
            </div>
            <div className="risk-bars">
              {widest.map((row) => (
                <div className="risk-item" key={row.company + row.asset}>
                  <div className="risk-caption">
                    <strong>{row.company}</strong>
                    <span>
                      {row.asset} · {pct(row.bufferPct)}
                    </span>
                  </div>
                  <div className="track">
                    <i
                      style={{
                        width: row.bufferPct + '%',
                        background: row.asset === 'SOL' ? '#526eaa' : '#ae573a',
                      }}
                    />
                  </div>
                </div>
              ))}
            </div>
            {!comparable.length && <p className="empty">No disclosed comparable basis for this selection.</p>}
          </div>
          <ChartFoot>{widest.length} widest disclosed cushions</ChartFoot>
        </section>
        <aside className="readout">
          <span className="eyebrow">
            <FileText size={15} />
            Risk readout
          </span>
          <h2>Room to fall</h2>
          <div className="readout-stat">{pct(strongest?.bufferPct ?? null)}</div>
          <p className="stat-deck">
            {strongest
              ? strongest.company + ' has the widest cushion in this selection.'
              : 'No comparable company holding.'}
          </p>
          <div className="note-divider" />
          <p className="readout-body">
            {comparable.filter((row) => row.status === 'underwater').length} of {comparable.length} comparable
            positions sit below acquisition cost. At that point, the remaining buffer is zero.
          </p>
          <ChartFoot />
        </aside>
      </div>
      <section className="paper-card">
        <div className="card-pad">
          <div className="heading-controls">
            <CardTitle label="Company disclosures" title="The treasury ledger" />
            <SelectField label="Asset" value={asset} onChange={setAsset}>
              {['All assets', 'SOL', 'BTC'].map((k) => (
                <option key={k}>{k}</option>
              ))}
            </SelectField>
          </div>
          <div className="table-scroll" tabIndex={0} aria-label="Company treasury data">
            <table>
              <thead>
                <tr>
                  {[
                    'Company',
                    'Asset',
                    'Holdings',
                    'Entry value',
                    'Market value',
                    'Unrealized PnL',
                    'Buffer',
                  ].map((n) => (
                    <th key={n}>{n}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {rows.slice(pageStart, pageStart + pageSize).map((row) => (
                  <tr key={row.company + row.symbol + row.asset}>
                    <th>
                      <strong>{row.company}</strong>
                      <small>{row.symbol}</small>
                    </th>
                    <td>{row.asset}</td>
                    <td>{formatNumber(row.holdings)}</td>
                    <td>{usd(row.entryValueUsd)}</td>
                    <td>{usd(row.marketValueUsd)}</td>
                    <td className={row.pnlPct === null ? '' : row.pnlPct < 0 ? 'negative' : 'positive'}>
                      {pct(row.pnlPct)}
                      <small>{usd(row.pnlUsd)}</small>
                    </td>
                    <td>{pct(row.bufferPct)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {!rows.length && <p className="empty">No holdings for this selection.</p>}
          <div className="pagination">
            <span>
              {rows.length ? pageStart + 1 : 0}–{Math.min(pageStart + pageSize, rows.length)} of {rows.length}{' '}
              positions
            </span>
            <div>
              <button
                className="icon-btn"
                disabled={pageIndex === 0}
                onClick={() => setPage(pageIndex - 1)}
                aria-label="Previous treasury page"
              >
                <ChevronLeft size={16} />
              </button>
              <button
                className="icon-btn"
                disabled={pageIndex === maxPage}
                onClick={() => setPage(pageIndex + 1)}
                aria-label="Next treasury page"
              >
                <ChevronRight size={16} />
              </button>
            </div>
          </div>
        </div>
        <ChartFoot>USD valuations · disclosed holdings</ChartFoot>
      </section>
    </>
  );
}
