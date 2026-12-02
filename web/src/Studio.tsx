import { useState } from 'react';
import { Code2, ExternalLink, Moon, SlidersHorizontal, Sun } from 'lucide-react';
import { Badge, CardTitle, ChartFoot, CopyButton, SelectField } from './components';
import type { Candles, Edition } from './types';

export const presets = [
  { name: 'SOL / USDC · Orca', address: 'Czfq3xZZDmsdGdUyrNLtRhGc47cXcZtLG4crryfu44zE' },
  { name: 'JUP / SOL', address: 'C8Gr6AUuq9hEdSYJzoEpNcdjpojPZwqG5MtQbeouNNwg' },
];
export interface Settings {
  pool: string;
  timeframe: 'day' | 'hour';
  theme: 'light' | 'dark';
}
export function Studio({
  settings,
  setSettings,
  edition,
  publicUrl,
  error,
  retry,
}: {
  settings: Settings;
  setSettings: (s: Settings) => void;
  edition?: Edition<Candles>;
  publicUrl: string;
  error?: string;
  retry: () => void;
}) {
  const [custom, setCustom] = useState(!presets.some((p) => p.address === settings.pool));
  const [address, setAddress] = useState(settings.pool);
  const [inputError, setInputError] = useState('');
  const query = new URLSearchParams({
    pool: settings.pool,
    timeframe: settings.timeframe,
    theme: settings.theme,
  }).toString();
  const path = '/embed/chart?' + query;
  const src = new URL(path, publicUrl).href;
  const code =
    '<iframe src="' +
    src.replaceAll('&', '&amp;') +
    '" title="GeckoLens Observatory price chart" width="100%" height="380" loading="lazy" style="border:0"></iframe>';
  function pick(value: string) {
    setInputError('');
    setCustom(value === 'custom');
    if (value === 'custom') setAddress('');
    else {
      setAddress(value);
      setSettings({ ...settings, pool: value });
    }
  }
  function apply() {
    const value = address.trim();
    if (!/^[1-9A-HJ-NP-Za-km-z]{32,44}$/.test(value)) {
      setInputError('Enter a Solana pool address or token mint in base58.');
      return;
    }
    setInputError('');
    setSettings({ ...settings, pool: value });
  }
  return (
    <div className="studio-grid">
      <section className="paper-card studio-controls">
        <div className="card-pad">
          <CardTitle
            label="Chart settings"
            icon={<SlidersHorizontal size={14} />}
            title="Configure your embed"
          />
          <SelectField label="Pool or token" value={custom ? 'custom' : settings.pool} onChange={pick}>
            {presets.map((p) => (
              <option key={p.address} value={p.address}>
                {p.name}
              </option>
            ))}
            <option value="custom">Custom address…</option>
          </SelectField>
          {custom && (
            <form
              onSubmit={(e) => {
                e.preventDefault();
                apply();
              }}
            >
              <label className="form-label">
                Solana pool address or token mint
                <input
                  value={address}
                  spellCheck={false}
                  onChange={(e) => setAddress(e.target.value)}
                  placeholder="Paste a base58 address"
                />
              </label>
              <button className="btn" type="submit">
                Apply address
              </button>
              {inputError && (
                <p className="error" role="alert">
                  {inputError}
                </p>
              )}
            </form>
          )}
          <fieldset>
            <legend>Candle interval</legend>
            <div className="segments">
              {(['hour', 'day'] as const).map((v) => (
                <button
                  key={v}
                  aria-pressed={settings.timeframe === v}
                  onClick={() => setSettings({ ...settings, timeframe: v })}
                >
                  {v === 'day' ? 'Daily' : 'Hourly'}
                </button>
              ))}
            </div>
          </fieldset>
          <fieldset>
            <legend>Theme</legend>
            <div className="segments">
              {(['light', 'dark'] as const).map((v) => (
                <button
                  key={v}
                  aria-pressed={settings.theme === v}
                  onClick={() => setSettings({ ...settings, theme: v })}
                >
                  {v === 'light' ? <Sun size={14} /> : <Moon size={14} />}
                  {v === 'light' ? 'Light' : 'Dark'}
                </button>
              ))}
            </div>
          </fieldset>
        </div>
        <ChartFoot />
      </section>
      <section className="paper-card">
        <div className="preview-heading">
          <span className="eyebrow">Embed preview</span>
          <a href={path} target="_blank" rel="noreferrer">
            Open chart <ExternalLink size={13} />
          </a>
        </div>
        <iframe
          key={path}
          className="widget-preview"
          src={path}
          title="Preview of your embeddable price chart"
        />
        <div className="embed-code">
          <CardTitle label="Publish this chart" icon={<Code2 size={15} />} title="Drop-in HTML" />
          <p className="card-desc">
            Paste this iframe into a page or publishing platform that supports HTML embeds.
          </p>
          <textarea
            aria-label="HTML iframe embed code"
            readOnly
            value={code}
            onFocus={(e) => e.currentTarget.select()}
          />
          <div className="actions">
            <CopyButton label="Copy embed code" value={code} disabled={!edition} />
            <Badge mode={edition?.mode} />
          </div>
          {error && (
            <div>
              <p className="error" role="alert">
                {error}
              </p>
              <button className="btn" onClick={retry}>
                Retry chart
              </button>
            </div>
          )}
        </div>
        <ChartFoot>{edition ? edition.data.candles.length + ' candles · USD' : ''}</ChartFoot>
      </section>
    </div>
  );
}
