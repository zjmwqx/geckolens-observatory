import { useState } from 'react';
import {
  ArrowDownWideNarrow,
  ArrowRight,
  Check,
  ChevronLeft,
  ChevronRight,
  Filter,
  Search,
  Telescope,
} from 'lucide-react';
import type { AgeBucket, SurvivalReport } from '../../shared/analytics/survival';
import { BarPlot, CardTitle, ChartFoot, SelectField } from './components';
import { chartColors, formatNumber, pct, usd, venueColors } from './types';

const ages: (AgeBucket | 'All ages')[] = ['All ages', '<24h', '1-7d', '7-30d', '30d+'];
const ageLabels: Record<string, string> = {
  'All ages': 'All ages',
  '<24h': '<24h',
  '1-7d': '1–7d',
  '7-30d': '7–30d',
  '30d+': '30d+',
};
export function Survival({ report }: { report: SurvivalReport }) {
  const [age, setAge] = useState<AgeBucket | 'All ages'>('All ages');
  const compare = report.venues
    .map((venue) => ({
      venue: venue.venue,
      stats: age === 'All ages' ? venue : venue.ageBuckets.find((bucket) => bucket.bucket === age)!,
    }))
    .filter((row) => row.stats)
    .sort((a, b) => (b.stats.survivalRatePct ?? -1) - (a.stats.survivalRatePct ?? -1));
  const rows = compare.map(({ venue, stats }, idx) => ({
    name: venue,
    value: stats.survivalRatePct,
    color: venueColors[venue] ?? chartColors[idx % chartColors.length],
    detail: stats.surviving + ' of ' + stats.total + ' sampled pools qualify',
  }));
  const scope = age === 'All ages' ? report : report.ageBuckets.find((row) => row.bucket === age)!;
  const note = report.insights.filter((_, i) => i > 0);
  return (
    <>
      <div className="study-grid">
        <section className="paper-card chart-card">
          <div className="card-pad">
            <CardTitle
              label="Cohort comparison"
              icon={<ArrowDownWideNarrow size={14} />}
              title="Survival by trading venue"
            />
            <p className="card-desc">Share of sampled pools clearing both activity thresholds.</p>
            <div className="chart-controls">
              <span>Pool age</span>
              <div className="segments" role="group" aria-label="Chart pool age">
                {ages.map((a) => (
                  <button key={a} aria-pressed={age === a} onClick={() => setAge(a)}>
                    {ageLabels[a]}
                  </button>
                ))}
              </div>
            </div>
            {rows.length ? (
              <BarPlot
                rows={rows}
                fixedMax={100}
                title={'Pool survival by trading venue, ' + ageLabels[age]}
              />
            ) : (
              <p className="empty">No pools observed for this edition.</p>
            )}
          </div>
          <ChartFoot>
            {scope.total} pools · {ageLabels[age]}
          </ChartFoot>
        </section>
        <aside className="readout">
          <span className="eyebrow">
            <Telescope size={16} />
            The field note
          </span>
          <h2>What the numbers mean</h2>
          <div className="readout-stat">{pct(scope.survivalRatePct, 0)}</div>
          <p className="stat-deck">
            {scope.surviving} of {scope.total}{' '}
            {age === 'All ages' ? 'sampled pools' : 'pools aged ' + ageLabels[age]} clear both thresholds.
          </p>
          <div className="note-divider" />
          <p className="readout-body">
            {age === 'All ages' && note.length
              ? note[0]
              : 'A pool needs $10,000 in reserves and $1,000 of daily trading volume to qualify. Age groups describe the pools seen in this edition.'}
          </p>
          <ChartFoot />
        </aside>
      </div>
      <section className="evidence" aria-label="Liquidity observations">
        <div>
          <span className="eyebrow">Largest surviving pool</span>
          <strong>{report.topSurvivor?.name ?? '—'}</strong>
          <small>
            {report.topSurvivor
              ? report.topSurvivor.venue + ' · ' + usd(report.topSurvivor.reserveUsd) + ' reserve'
              : 'No qualifying pool'}
          </small>
        </div>
        <div>
          <span className="eyebrow">Median liquidity decay</span>
          <strong>{pct(report.medianDecayPct)}</strong>
          <small>
            {report.baselinePoolCount
              ? formatNumber(report.baselinePoolCount) + ' paired reserve observations'
              : 'Earlier reserve unavailable'}
          </small>
        </div>
        <div>
          <span className="eyebrow">Studied population</span>
          <strong>{formatNumber(report.total)} pools</strong>
          <small>{report.venues.length} observed venues · Solana</small>
        </div>
      </section>
      <PoolTable report={report} />
    </>
  );
}
function PoolTable({ report }: { report: SurvivalReport }) {
  const [venue, setVenue] = useState('All venues');
  const [status, setStatus] = useState('All pools');
  const [query, setQuery] = useState('');
  const [age, setAge] = useState('All ages');
  const [page, setPage] = useState(0);
  const filtered = report.pools.filter(
    (p) =>
      (venue === 'All venues' || p.venue === venue) &&
      (age === 'All ages' || p.bucket === age) &&
      (status === 'All pools' || p.survives === (status === 'Surviving')) &&
      (p.name + ' ' + p.address).toLowerCase().includes(query.trim().toLowerCase())
  );
  const limit = 8,
    maxPage = Math.max(0, Math.ceil(filtered.length / limit) - 1),
    current = Math.min(page, maxPage);
  const update = (setter: (val: string) => void) => (val: string) => {
    setter(val);
    setPage(0);
  };
  return (
    <section className="paper-card">
      <div className="card-pad">
        <CardTitle label="Pool explorer" icon={<Filter size={14} />} title="Inside the sample" />
        <div className="table-controls">
          <label className="search-box">
            <Search size={16} />
            <input
              aria-label="Search pools by name or address"
              placeholder="Search pool or address"
              value={query}
              onChange={(e) => update(setQuery)(e.target.value)}
            />
          </label>
          <SelectField label="Venue" value={venue} onChange={update(setVenue)}>
            <option>All venues</option>
            {report.venues.map((v) => (
              <option key={v.venue}>{v.venue}</option>
            ))}
          </SelectField>
          <SelectField label="Age" value={age} onChange={update(setAge)}>
            {ages.map((a) => (
              <option key={a} value={a}>
                {ageLabels[a]}
              </option>
            ))}
          </SelectField>
          <SelectField label="Status" value={status} onChange={update(setStatus)}>
            {['All pools', 'Surviving', 'Below threshold'].map((s) => (
              <option key={s}>{s}</option>
            ))}
          </SelectField>
        </div>
        <div
          className="table-scroll"
          tabIndex={0}
          aria-label="Pool data, scroll horizontally for more columns"
        >
          <table>
            <thead>
              <tr>
                {['Pool / venue', 'Age', 'Reserve', '24h volume', 'Status'].map((name) => (
                  <th key={name}>{name}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {filtered.slice(current * limit, (current + 1) * limit).map((p) => (
                <tr key={p.address}>
                  <th>
                    <strong>{p.name}</strong>
                    <small>{p.venue}</small>
                  </th>
                  <td>{ageLabels[p.bucket]}</td>
                  <td>{usd(p.reserveUsd)}</td>
                  <td>{usd(p.volume24hUsd)}</td>
                  <td>
                    <span className={'pool-status ' + (p.survives ? 'positive' : '')}>
                      {p.survives ? <Check size={12} /> : <ArrowRight size={12} />}
                      {p.survives ? 'Surviving' : 'Below threshold'}
                    </span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        {!filtered.length && <p className="empty">No pools match these filters.</p>}
        <div className="pagination">
          <span>
            {filtered.length ? current * limit + 1 : 0}–{Math.min((current + 1) * limit, filtered.length)} of{' '}
            {filtered.length} pools
          </span>
          <div>
            <button
              className="icon-btn"
              disabled={current === 0}
              onClick={() => setPage(current - 1)}
              aria-label="Previous pool page"
            >
              <ChevronLeft size={16} />
            </button>
            <button
              className="icon-btn"
              disabled={current === maxPage}
              onClick={() => setPage(current + 1)}
              aria-label="Next pool page"
            >
              <ChevronRight size={16} />
            </button>
          </div>
        </div>
      </div>
      <ChartFoot>Ordered by reserve</ChartFoot>
    </section>
  );
}
