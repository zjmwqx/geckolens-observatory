import { useEffect, useRef, useState, type ReactNode } from 'react';
import {
  ArrowUpRight,
  BookOpenText,
  Check,
  ChevronDown,
  Copy,
  Database,
  LoaderCircle,
  RotateCcw,
  X,
} from 'lucide-react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  LabelList,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { dateLabel, geckoUrl, pct, type Edition, type Mode } from './types';

export function Credit() {
  return (
    <a className="credit" href={geckoUrl} target="_blank" rel="noreferrer">
      Data powered by CoinGecko API <ArrowUpRight size={12} aria-hidden="true" />
    </a>
  );
}
export function Badge({ mode }: { mode?: Mode }) {
  return mode ? (
    <span className={'mode ' + (mode === 'SNAPSHOT' ? 'archive' : 'live')}>
      <i aria-hidden="true" />
      {mode}
    </span>
  ) : null;
}
export function ChartFoot({ children }: { children?: ReactNode }) {
  return (
    <footer className="chart-foot">
      <Credit />
      <span>{children}</span>
    </footer>
  );
}
export function CardTitle({ icon, label, title }: { icon?: ReactNode; label: string; title: string }) {
  return (
    <div className="card-heading">
      <span className="eyebrow">
        {icon}
        {label}
      </span>
      <h2>{title}</h2>
    </div>
  );
}
export function LoadState({ error, retry }: { error?: string; retry: () => void }) {
  return (
    <div className="load-state" role="status">
      {error ? (
        <>
          <Database size={24} />
          <h2>Edition unavailable</h2>
          <p>{error}</p>
          <button className="btn" onClick={retry}>
            <RotateCcw size={16} />
            Try again
          </button>
        </>
      ) : (
        <>
          <LoaderCircle size={22} className="spin" />
          <span>Reading the data sources…</span>
        </>
      )}
    </div>
  );
}
export function CopyButton({
  label,
  value,
  disabled = false,
}: {
  label: string;
  value: string;
  disabled?: boolean;
}) {
  const [state, setState] = useState<'ready' | 'copied' | 'manual'>('ready');
  const field = useRef<HTMLTextAreaElement>(null);
  useEffect(() => {
    setState('ready');
  }, [value]);
  useEffect(() => {
    if (state === 'manual') {
      field.current?.focus();
      field.current?.select();
    }
    if (state !== 'copied') return;
    const timer = window.setTimeout(() => setState('ready'), 2200);
    return () => clearTimeout(timer);
  }, [state]);
  async function copy() {
    try {
      if (navigator.clipboard) await navigator.clipboard.writeText(value);
      else throw new Error('Clipboard unavailable');
      setState('copied');
    } catch {
      setState('manual');
    }
  }
  return (
    <span className="copy-control">
      <button className="btn" onClick={copy} disabled={disabled} aria-live="polite">
        {state === 'copied' ? <Check size={15} /> : <Copy size={15} />}
        {state === 'copied' ? 'Copied' : label}
      </button>
      {state === 'manual' && (
        <label className="manual-copy">
          Select and copy the text
          <textarea readOnly value={value} ref={field} />
        </label>
      )}
    </span>
  );
}
export function SelectField({
  label,
  value,
  onChange,
  children,
}: {
  label: string;
  value: string;
  onChange: (v: string) => void;
  children: ReactNode;
}) {
  return (
    <label className="select-field">
      <span>{label}</span>
      <span className="select-wrap">
        <select value={value} onChange={(e) => onChange(e.target.value)}>
          {children}
        </select>
        <ChevronDown size={14} />
      </span>
    </label>
  );
}
export type PlotRow = { name: string; value: number | null; color: string; detail: string };
export function BarPlot({ rows, title, fixedMax }: { rows: PlotRow[]; title: string; fixedMax?: number }) {
  const compact = useSmallScreen();
  const data = rows.map((row) => ({ ...row, plotValue: row.value ?? 0 }));
  const lower = Math.min(0, ...data.map((row) => row.plotValue));
  const upper = Math.max(0, ...data.map((row) => row.plotValue));
  const axisRange: [number | 'auto', number | 'auto'] = fixedMax
    ? [0, fixedMax]
    : [lower < 0 ? 'auto' : 0, upper > 0 ? 'auto' : 0];
  return (
    <div className="plot-wrap" aria-label={title}>
      <div className="bar-plot" style={{ height: 36 + Math.max(rows.length, 2) * 46 }}>
        <ResponsiveContainer width="100%" height="100%">
          <BarChart
            accessibilityLayer
            data={data}
            layout="vertical"
            margin={{ left: 0, top: 1, right: compact ? 37 : 46, bottom: 0 }}
            barSize={22}
          >
            <CartesianGrid horizontal={false} stroke="#d9d4ca" strokeDasharray="2 4" />
            <XAxis
              type="number"
              domain={axisRange}
              ticks={fixedMax ? [0, 25, 50, 75, 100] : undefined}
              tick={{ fontSize: 10, fill: '#746f65', fontFamily: 'monospace' }}
              tickFormatter={(n) => n + '%'}
              tickLine={false}
              axisLine={{ stroke: '#cec9c0' }}
              height={26}
            />
            <YAxis
              type="category"
              dataKey="name"
              tickFormatter={(name) => (String(name).length > 14 ? String(name).split(/[ /]/)[0] : name)}
              interval={0}
              tickLine={false}
              axisLine={false}
              width={compact ? 78 : 103}
              tick={{ fontSize: compact ? 10.5 : 12, fill: '#343632', fontWeight: 600 }}
            />
            <Tooltip
              cursor={{ fill: 'rgba(130,113,77,.07)' }}
              content={({ active, payload }) => {
                const row = payload?.[0]?.payload as PlotRow | undefined;
                return active && row ? (
                  <div className="chart-tip">
                    <strong>
                      {row.name} · {pct(row.value)}
                    </strong>
                    <span>{row.detail}</span>
                  </div>
                ) : null;
              }}
            />
            <Bar dataKey="plotValue" isAnimationActive={false} radius={[0, 2, 2, 0]}>
              {data.map((row) => (
                <Cell key={row.name} fill={row.color} />
              ))}
              <LabelList
                dataKey="value"
                position="right"
                formatter={(v: number | null) => pct(v)}
                fill="#353731"
                fontFamily="monospace"
                fontSize={11}
                fontWeight={600}
                offset={7}
              />
            </Bar>
          </BarChart>
        </ResponsiveContainer>
      </div>
      <ul className="sr-only">
        {rows.map((r) => (
          <li key={r.name}>
            {r.name}, {pct(r.value)}. {r.detail}
          </li>
        ))}
      </ul>
    </div>
  );
}
function useSmallScreen() {
  const [compact, setCompact] = useState(() => window.matchMedia('(max-width: 580px)').matches);
  useEffect(() => {
    const media = window.matchMedia('(max-width: 580px)');
    const update = () => setCompact(media.matches);
    media.addEventListener('change', update);
    return () => media.removeEventListener('change', update);
  }, []);
  return compact;
}
export function Methodology({
  edition,
  section,
  open,
  close,
}: {
  edition?: Edition<unknown>;
  section: string;
  open: boolean;
  close: () => void;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    if (open) dialog.current?.showModal();
    else dialog.current?.close();
  }, [open]);
  const method: Record<string, string> = {
    survival:
      'Each address counts once. Reserve of at least $10,000 and trailing 24-hour volume of at least $1,000 qualify a pool at observation time. Age groups compare different sampled pools. Median reserve decay needs two observations of the same address.',
    narratives:
      'Share divides each category’s capitalization by the tracked basket total. Velocity divides 24-hour volume by capitalization. The weekly edition reports a single 24-hour change window.',
    treasuries:
      'Drawdown buffer is (market value − acquisition cost) ÷ market value, floored at zero. Unrealized return divides that gain or loss by acquisition cost. A missing or zero cost basis leaves both percentages unavailable.',
    studio:
      'Each candle records the opening, highest, lowest and closing USD price for its interval. Pool-address charts price the base token in USD. A token mint selects its matching side of the pool, including the quote token. The closing-price label names the priced token.',
  };
  return (
    <dialog
      ref={dialog}
      className="method-dialog"
      aria-labelledby="method-title"
      onCancel={close}
      onClick={(e) => {
        if (e.target === dialog.current) close();
      }}
    >
      <div className="method-inner">
        <div className="dialog-heading">
          <BookOpenText size={23} />
          <button className="icon-btn" onClick={close} aria-label="Close methodology">
            <X size={21} />
          </button>
        </div>
        <h2 id="method-title">Methodology &amp; API provenance</h2>
        <p>{method[section]}</p>
        {edition ? (
          <>
            <div className="source-line">
              <Badge mode={edition.mode} />
              <time dateTime={edition.asOf}>{dateLabel(edition.asOf)} UTC</time>
            </div>
            <p>{edition.sourceNote}</p>
            <h3>Sources for this view</h3>
            <ol className="trace-list">
              {edition.provenance.map((trace, i) => (
                <li key={trace.endpoint + i}>
                  <strong>{trace.endpoint}</strong>
                  <div>
                    <Badge mode={trace.mode} />
                    <span>{new Date(trace.timestamp).toISOString().slice(0, 19).replace('T', ' ')} UTC</span>
                  </div>
                  <span>
                    {trace.status} · {trace.latencyMs} ms
                  </span>
                </li>
              ))}
            </ol>
          </>
        ) : (
          <p>The source trace appears when this view has an edition.</p>
        )}
        <Credit />
      </div>
    </dialog>
  );
}
