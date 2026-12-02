import React, { useEffect, useState } from 'react';
import { createRoot } from 'react-dom/client';
import {
  ArrowRight,
  BarChart3,
  BookOpenText,
  Clock3,
  Code2,
  Feather,
  Landmark,
  Radio,
  Waves,
} from 'lucide-react';
import type { SurvivalReport } from '../../shared/analytics/survival';
import type { NarrativeReport } from '../../shared/analytics/narratives';
import type { TreasuryReport } from '../../shared/analytics/treasury';
import { Badge, Credit, LoadState, Methodology } from './components';
import { useResource } from './data';
import { Survival } from './Survival';
import { Narratives, Treasuries } from './Stories';
import { Studio, presets, type Settings } from './Studio';
import { dateLabel, formatNumber, type Candles, type Edition, type Health, type Section } from './types';
import './styles.css';

const sections = {
  survival: {
    nav: 'Pool Survival',
    label: 'Launchpad survival study',
    title: 'Which Solana pools',
    accent: 'survive the launch?',
    desc: 'A field study of liquidity and trading activity across Solana venues. Explore which pools still have reserves and traders after launch.',
    icon: BarChart3,
  },
  narratives: {
    nav: 'Narrative Rotation',
    label: 'Narrative rotation & weekly note',
    title: 'Where did trading',
    accent: 'concentrate?',
    desc: 'Read Solana’s sector rotation through market share, 24-hour market-cap change and turnover, then take the weekly research note with you.',
    icon: Waves,
  },
  treasuries: {
    nav: 'Treasury Radar',
    label: 'Public treasury cushion radar',
    title: 'How much room',
    accent: 'before break-even?',
    desc: 'Compare the SOL and BTC on public company balance sheets. Disclosed costs reveal how far each position can fall before its gains disappear.',
    icon: Landmark,
  },
  studio: {
    nav: 'Chart Studio',
    label: 'Embeddable chart studio',
    title: 'A market chart',
    accent: 'for your story.',
    desc: 'Choose a Solana pool or token, set its candle interval and theme, and publish a source-labeled price chart on your own page.',
    icon: Code2,
  },
} as const;
const sectionIds = Object.keys(sections) as Section[];
function route(): Section {
  const hash = window.location.hash.slice(1);
  return sectionIds.includes(hash as Section) ? (hash as Section) : 'survival';
}
function Brand() {
  return (
    <a href="#survival" className="brand" aria-label="GeckoLens Observatory home">
      <img src="/favicon.svg" alt="" width="43" height="43" />
      <span>
        GeckoLens <em>Observatory</em>
      </span>
    </a>
  );
}
function Pulse({ health, error }: { health?: Health; error?: string }) {
  const stat = (value?: number | null) => (value == null ? '—' : formatNumber(Math.round(value)));
  return (
    <div className="ticker">
      <div className="container ticker-inner">
        <span className="network">
          <i className="sol-mark">
            <i />
            <i />
            <i />
          </i>
          Solana mainnet
        </span>
        <span className="ticker-divider" />
        <span>
          Slot <b>{stat(health?.solanaSlot)}</b>
        </span>
        <span className="ticker-dot">·</span>
        <span>
          Epoch <b>{stat(health?.solanaEpoch)}</b>
        </span>
        <span className="ticker-dot">·</span>
        <span>
          TPS <b>{stat(health?.solanaTps)}</b>
        </span>
        <span className="ticker-status">
          <Radio size={13} />
          {!health
            ? error
              ? 'RPC unavailable'
              : 'Connecting to RPC'
            : health.pulseAsOf
              ? 'Observed network pulse'
              : 'RPC unavailable'}
        </span>
      </div>
    </div>
  );
}
function App() {
  const [section, setSection] = useState<Section>(route);
  const [drawer, setDrawer] = useState(false);
  const [settings, setSettings] = useState<Settings>({
    pool: presets[0].address,
    timeframe: 'day',
    theme: 'light',
  });
  useEffect(() => {
    const update = () => {
      setSection(route());
      window.scrollTo(0, 0);
    };
    window.addEventListener('hashchange', update);
    return () => window.removeEventListener('hashchange', update);
  }, []);
  useEffect(() => {
    document.title = sections[section].label + ' · GeckoLens Observatory';
  }, [section]);
  const health = useResource<Health>('/api/health', 60_000);
  const query = new URLSearchParams({ pool: settings.pool, timeframe: settings.timeframe }).toString();
  const story = useResource<Edition<SurvivalReport | NarrativeReport | TreasuryReport>>(
    section === 'studio' ? null : '/api/story/' + section
  );
  const widget = useResource<Edition<Candles>>(section === 'studio' ? '/api/embed/ohlcv?' + query : null);
  const edition = section === 'studio' ? widget.data : story.data;
  const info = sections[section];
  return (
    <>
      <a
        className="skip-link"
        href="#main"
        onClick={(e) => {
          e.preventDefault();
          document.getElementById('main')?.focus();
        }}
      >
        Skip to article
      </a>
      <Pulse health={health.data} error={health.error} />
      <header className="masthead">
        <div className="container mast-inner">
          <Brand />
          <div className="mast-tools">
            <Badge mode={edition?.mode} />
            <button className="method-btn" onClick={() => setDrawer(true)}>
              <BookOpenText size={16} />
              <span>Methodology</span>
            </button>
          </div>
        </div>
      </header>
      <nav aria-label="Research sections" className="section-nav">
        <div className="container nav-inner">
          {sectionIds.map((s) => {
            const Item = sections[s].icon;
            return (
              <a key={s} href={'#' + s} aria-current={s === section ? 'page' : undefined}>
                <Item size={15} strokeWidth={1.8} />
                {sections[s].nav}
              </a>
            );
          })}
        </div>
      </nav>
      <main className="container" id="main" tabIndex={-1}>
        <article>
          <header className="hero">
            <div className="hero-copy">
              <div className="kicker">
                <span />
                {info.label}
              </div>
              <h1>
                {info.title}
                <br />
                <em>{info.accent}</em>
              </h1>
              <p className="deck">{info.desc}</p>
              <div className="byline">
                <span>
                  <Feather size={14} />
                  Research desk
                </span>
                {edition && (
                  <>
                    <i /> <time dateTime={edition.asOf}>{dateLabel(edition.asOf)}</time>
                    <Badge mode={edition.mode} />
                  </>
                )}
              </div>
            </div>
            <figure className="plate">
              <img
                src="/observatory.webp"
                width="1200"
                height="554"
                alt="An engraved illustration of a radio telescope overlooking layered hills beneath a terracotta sun."
                fetchPriority="high"
              />
            </figure>
          </header>
          {section === 'studio' ? (
            <Studio
              settings={settings}
              setSettings={setSettings}
              edition={widget.data}
              error={widget.error}
              retry={widget.retry}
              publicUrl={health.data?.publicUrl ?? 'https://observatory.sicbot.cn'}
            />
          ) : !story.data ? (
            <LoadState error={story.error} retry={story.retry} />
          ) : section === 'survival' ? (
            <Survival report={story.data.data as SurvivalReport} />
          ) : section === 'narratives' ? (
            <Narratives report={story.data.data as NarrativeReport} />
          ) : (
            <Treasuries report={story.data.data as TreasuryReport} />
          )}
          {edition && (
            <div className="edition-source">
              <div>
                <Clock3 size={15} />
                <span>{edition.sourceNote}</span>
              </div>
              <button onClick={() => setDrawer(true)}>
                View provenance <ArrowRight size={14} />
              </button>
            </div>
          )}
          <div className="article-credit">
            <Credit />
          </div>
        </article>
      </main>
      <footer className="site-footer">
        <div className="container">
          <Brand />
          <Credit />
        </div>
      </footer>
      <Methodology section={section} edition={edition} open={drawer} close={() => setDrawer(false)} />
    </>
  );
}
createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <App />
  </React.StrictMode>
);
