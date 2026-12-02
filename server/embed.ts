import type { ChartData, Timeframe } from './adapters.js';
import type { Envelope } from './coingecko.js';

const escape = (text: string) =>
  text.replace(
    /[&<>"']/g,
    (char) =>
      ({
        '&': '&amp;',
        '<': '&lt;',
        '>': '&gt;',
        '"': '&quot;',
        "'": '&#39;',
      })[char]!
  );
const price = (value: number) =>
  value === 0
    ? '$0'
    : value < 0.0001
      ? '$' + value.toPrecision(3)
      : new Intl.NumberFormat('en-US', {
          style: 'currency',
          currency: 'USD',
          maximumFractionDigits: value < 1 ? 5 : 2,
        }).format(value);
const date = (unix: number, frame: Timeframe) =>
  new Intl.DateTimeFormat('en-GB', {
    timeZone: 'UTC',
    month: 'short',
    day: 'numeric',
    ...(frame === 'hour' ? ({ hour: '2-digit', minute: '2-digit' } as const) : {}),
  }).format(unix * 1000);
const attribution =
  '<a href="https://www.coingecko.com/en/api" target="_blank" rel="noopener noreferrer">Data powered by CoinGecko API</a>';

function draw(data: ChartData) {
  const { candles, timeframe } = data;
  const first = candles[0];
  const last = candles[candles.length - 1];
  const highest = Math.max(...candles.map((c) => c.high));
  const lowest = Math.min(...candles.map((c) => c.low));
  const padding = highest === lowest ? Math.max(Math.abs(highest) * 0.025, 1e-10) : 0;
  const ceiling = highest + padding;
  const floor = Math.max(0, lowest - padding);
  const span = ceiling - floor;
  const y = (v: number) => 18 + ((ceiling - v) / span) * 94;
  const x = (t: number) => 8 + ((t - first.time) / (last.time - first.time || 1)) * 568;
  const coords = candles.map((c) => x(c.time).toFixed(2) + ',' + y(c.close).toFixed(2)).join(' ');
  const width = Math.max(1, Math.min(10, (568 / candles.length) * 0.7));
  const maxVolume = Math.max(...candles.map((c) => c.volume), 1);
  const grid = [0, 0.5, 1]
    .map((f) => {
      const value = ceiling - span * f;
      return `<path class="guide" d="M8 ${y(value)}H576"/><text x="586" y="${y(value) + 4}">${price(value)}</text>`;
    })
    .join('');
  const volumes = candles
    .map((c) => {
      const height = (20 * c.volume) / maxVolume;
      const tooltip =
        date(c.time, timeframe) +
        ' UTC · Open ' +
        price(c.open) +
        ' · High ' +
        price(c.high) +
        ' · Low ' +
        price(c.low) +
        ' · Close ' +
        price(c.close) +
        ' · Volume ' +
        price(c.volume);
      return `<g><title>${escape(tooltip)}</title><rect class="volume" x="${x(c.time) - width / 2}" y="${142 - height}" width="${width}" height="${height}"/><rect fill="transparent" x="${x(c.time) - width / 2}" y="5" width="${width}" height="138"/></g>`;
    })
    .join('');
  return `<svg viewBox="0 0 684 166" role="img" aria-label="USD closing price and trading volume for ${escape(data.name)}" preserveAspectRatio="none">
  <defs><linearGradient id="wash" x2="0" y2="1"><stop stop-color="var(--terracotta)" stop-opacity=".2"/><stop offset="1" stop-color="var(--terracotta)" stop-opacity=".015"/></linearGradient></defs>
  ${grid}<polygon points="8,117 ${coords} ${x(last.time)},117" fill="url(#wash)"/><polyline points="${coords}" fill="none" stroke="var(--terracotta)" stroke-width="2.4" stroke-linejoin="round" vector-effect="non-scaling-stroke"/>
  <circle cx="${x(last.time)}" cy="${y(last.close)}" r="3.7" fill="var(--terracotta)"/>${volumes}
  <text x="8" y="160">${date(first.time, timeframe)}</text><text x="576" y="160" text-anchor="end">${date(last.time, timeframe)} UTC</text></svg>`;
}

function documentShell(title: string, dark: boolean, content: string, refresh = false) {
  return `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">${refresh ? '<meta http-equiv="refresh" content="185">' : ''}<title>${escape(title)} · GeckoLens Observatory</title><style>
  *{box-sizing:border-box}html{color-scheme:${dark ? 'dark' : 'light'};--paper:${dark ? '#1f211e' : '#faf7f2'};--ink:${dark ? '#f8f4ea' : '#18181b'};--muted:${dark ? '#c0bcb2' : '#64665e'};--rule:${dark ? '#505148' : '#d7d4c9'};--terracotta:${dark ? '#ff9d76' : '#c2410c'};--green:${dark ? '#91d7a1' : '#15803d'}}
  body{margin:0;background:var(--paper);color:var(--ink);font:14px Arial,sans-serif}article{padding:16px 20px 12px;max-width:1280px;margin:auto}header,footer,.headline,.price{display:flex;align-items:center;justify-content:space-between;gap:10px}header{border-bottom:1px solid var(--rule);padding-bottom:8px}.brand{font:700 14px Georgia,serif}.brand i{color:var(--terracotta)}.mode,time,.unit,svg text,.eyebrow{font:10px ui-monospace,Consolas,monospace;letter-spacing:.04em}.mode{color:var(--terracotta);border:1px solid var(--rule);padding:3px 6px}.headline{padding:15px 0 4px;align-items:end}.eyebrow{color:var(--muted);text-transform:uppercase}h1{font:normal clamp(24px,4vw,34px)/1.12 Georgia,serif;letter-spacing:-.04em;margin:4px 0}.price{align-items:end;flex-direction:column;gap:3px}.price strong{font:600 clamp(20px,3.8vw,28px)/1.1 ui-monospace,Consolas,monospace}.unit{color:var(--muted);white-space:nowrap}svg{width:100%;height:clamp(115px,49vh,240px);display:block}svg text{fill:var(--muted);font-size:12px}.guide{stroke:var(--rule);stroke-dasharray:3 4;fill:none}.volume{fill:var(--muted);opacity:.5}footer{border-top:1px solid var(--rule);padding-top:9px;font-size:11px;color:var(--muted);flex-wrap:wrap}a{color:inherit;text-underline-offset:2px}p{color:var(--muted);line-height:1.5}@media(max-width:430px){article{padding:13px}.brand{font-size:13px}.headline{padding-top:10px}time{font-size:9px}}
  </style></head><body><article>${content}</article></body></html>`;
}
export function renderChart(result: Envelope<ChartData>, dark: boolean) {
  const d = result.data;
  const last = d.candles[d.candles.length - 1];
  const observed = new Date(result.asOf).toISOString().slice(0, 16).replace('T', ' ') + ' UTC';
  return documentShell(
    d.name,
    dark,
    `<header><span class="brand">GeckoLens <i>Observatory</i></span><span class="mode">${result.mode}</span></header>
  <div class="headline"><div><div class="eyebrow">Solana · ${d.timeframe === 'day' ? 'Daily' : 'Hourly'} closes</div><h1>${escape(d.name)}</h1></div>
  <div class="price"><strong>${price(last.close)}</strong><span class="unit">${escape(d.pricedSymbol ?? d.baseSymbol)} CLOSE · USD</span></div></div>
  ${draw(d)}<footer>${attribution}<time datetime="${escape(result.asOf)}">Observed ${observed}</time></footer>`,
    true
  );
}
export function renderChartError(message: string, dark: boolean) {
  return documentShell(
    'Chart unavailable',
    dark,
    `<header><span class="brand">GeckoLens <i>Observatory</i></span></header><h1>Chart unavailable</h1><p>${escape(message)}</p><footer>${attribution}</footer>`
  );
}
