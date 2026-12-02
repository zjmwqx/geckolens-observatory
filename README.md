# GeckoLens Observatory

An independent data publication for the CoinGecko × Superteam Long Tail Hackathon, Analytics, Data & Media track. Each story pairs a chart with a question a reader can answer, the records behind it, and the sources needed to check the result.

**Publication URL** · [observatory.sicbot.cn](https://observatory.sicbot.cn)  
**Demo** · [2½-minute walkthrough](docs/demo-script.md)

In the archived 2 December 2026 edition, DeFi held 47.5% of the tracked capitalization, while Memecoins turned over 16.3% of their value in a day, the highest of the five baskets. The same edition counted 195 public treasury positions. Only 97 disclosed enough data to calculate a cushion, and 81 of those were already underwater. The app recomputes both comparisons when fresh observations arrive.

## Inside the edition

| Desk | Reader’s question | Read the result |
| --- | --- | --- |
| Launchpad Survival Study | How many sampled pools still have both capital and trading activity? | Compare Solana venues and age bands, then inspect the underlying pools. |
| Narrative Rotation | Which parts of the tracked market trade most heavily relative to their size? | Compare sector shares, daily changes and turnover. Copy the dated research note or numbered X thread. |
| Treasury Cushion Radar | How far can a company’s holdings fall before they reach acquisition cost? | Compare the remaining drawdown buffer with unrealized PnL for SOL and BTC positions. |
| Embeddable Chart Studio | Can I bring a sourced chart into my own story? | Enter a Solana pool address or token mint, choose a timeframe and theme, and copy an iframe. |

## Screenshots

![The Launchpad Survival Study and venue comparison in GeckoLens Observatory](docs/screenshots/survival.png)

![The Chart Studio and its standalone price widget](docs/screenshots/studio.png)

## Run locally

Use Node.js 22.12 or later and npm. From the project root:

```sh
npm ci
cp .env.example .env
npm run dev
```

On Windows PowerShell use `Copy-Item .env.example .env` for the copy step. Open [localhost:5173](http://localhost:5173). Vite proxies API and embed requests to Express on port 4104. An empty CoinGecko key selects the public API path. Set `OBSERVATORY_OFFLINE=1` for a reproducible edition from archived observations.

| Server variable | Default | Purpose |
| --- | --- | --- |
| `COINGECKO_API_KEY` | empty | Optional CoinGecko Pro key, sent in the Pro request header on the server. |
| `SOLANA_RPC_URL` | `https://api.mainnet-beta.solana.com` | Mainnet RPC used by the masthead. |
| `PORT` | `4104` | Production HTTP port. |
| `OBSERVATORY_PUBLIC_URL` | `https://observatory.sicbot.cn` | Public origin used in exported iframe code. |
| `OBSERVATORY_OFFLINE` | `0` | Set to `1` to serve the bundled observations and suspend RPC reads. |

## How CoinGecko API is used

| Study | Source paths | Method |
| --- | --- | --- |
| Survival | `/networks/solana/new_pools`, `/networks/solana/trending_pools`, `/networks/solana/pools` | Merge the sampled feeds, deduplicate by pool address and map DEX variants to Raydium, PumpSwap, Meteora and Orca. |
| Narratives | `/coins/markets` | Query 18 named Solana-linked constituents across five disjoint editorial baskets in a single USD market request. |
| Treasuries | `/companies/public_treasury/solana` and `/companies/public_treasury/bitcoin` | Read units, total acquisition value and current value from company disclosures aggregated by CoinGecko. |
| Embed | Solana pool metadata, token pool discovery and `/pools/{address}/ohlcv/{day\|hour}` | Resolve the selected instrument and use the observed USD candles for the standalone chart. |

On-chain paths use the Pro `/api/v3/onchain` base or the public GeckoTerminal `/api/v2` base. CoinGecko market and treasury requests use its Pro or public `/api/v3` base. A three-minute server cache shares results between readers. The standalone chart reloads every 185 seconds. A story’s badge identifies the source that supplied its numbers. `LIVE_PRO` and `LIVE_PUBLIC` carry observation times. `SNAPSHOT` carries the archived observation time. Open **Methodology & API Provenance** for request paths, timestamps, latency and outcomes.

The bundled archive includes daily and hourly observations for SOL/USDC and JUP/SOL. Other addresses need a responsive upstream provider. For a mint, the studio prices the requested asset on its side of the highest-reserve matching pair returned by the provider. Wrapped SOL uses the default Orca SOL/USDC pool.

### Reading the numbers

- **Survival** requires at least $10,000 of reserves and $1,000 of trailing 24-hour volume. Age is elapsed time at observation, with boundaries at 1, 7 and 30 days. Each rate uses the qualifying count divided by the observed count in that group. New and popular pool feeds favor active markets, so the denominator describes this sample. Comparing age bands alone cannot establish the probability that a new launch will survive a month.
- **Liquidity decay** is the median of `100 × (earlier reserve − current reserve) / earlier reserve` for matching pool addresses with a positive earlier observation. A negative number means reserve growth. The paired sample count accompanies the estimate. The two bundled reserve observations are 54 seconds apart, so their median describes that short interval. Live editions compare with the dated baseline identified in the source drawer. The top survivor has the largest reported reserve among qualifying pools.
- **Narratives** compare AI Agents, Memecoins, DeFi, DePIN and RWA / Tokenized Stocks. Sector share divides by the combined capitalization of the 18 tracked tokens. Turnover divides trailing 24-hour gross trading volume by current capitalization. The daily basket move compares aggregated current capitalization to aggregated prior capitalization inferred from reported dollar changes. Tokens can trade across multiple chains. The weekly publication summarizes a 24-hour measurement window.
- **Treasuries** report `PnL % = 100 × (value − cost) / cost`. Above cost, the cushion is `100 × (value − cost) / value`. For example, $150 million of holdings acquired for $100 million have a 50% gain and a 33.3% cushion. At or below cost the remaining cushion is zero. Unknown or zero cost yields an unavailable estimate. This measures risk to the reported holding’s cost basis, independent of leverage, hedges and the rest of the company’s balance sheet.

## How Solana is used

The Express server uses `@solana/web3.js` to read mainnet epoch and absolute slot with `getEpochInfo`. It computes observed transactions per second from `getRecentPerformanceSamples` by dividing total sampled transactions by total sampled seconds. This includes validator vote transactions. The pulse has its own timestamp and availability, independent of the market-data badge. Pool addresses and token mints in Chart Studio address Solana mainnet instruments. All chain interactions are read-only.

## API and code layout

| Route | Response |
| --- | --- |
| `GET /api/health` | Market-data mode, Pro configuration flag, pulse, public origin. |
| `GET /api/story/survival` | Pool rows, age and venue cohorts, liquidity comparisons and findings. |
| `GET /api/story/narratives` | Sector metrics, Markdown note and numbered X thread. |
| `GET /api/story/treasuries` | SOL and BTC company positions, basis comparisons and findings. |
| `GET /api/embed/ohlcv?pool=…&timeframe=day` | USD candles, resolved instrument metadata and provenance. |
| `GET /embed/chart?timeframe=hour&theme=dark` | Standalone frameable chart. Omitting the pool selects the default SOL/USDC market. |

`shared/analytics/` contains deterministic TypeScript functions. `server/` owns source selection, normalization, caching, RPC, story responses, embeds and production static serving. `web/` is the React 18 / Vite publication, with Tailwind CSS, Recharts and Lucide. `tests/` exercises the analytics and the HTTP surface with Vitest. The client receives read-only reports.

## Verify and deploy

```sh
npm ci
npm test
npm run build
npm start
```

Run these commands from the project root on the host. Configure the server environment before starting. Express serves the compiled API and `web/dist` together at [localhost:4104](http://localhost:4104). Point your HTTPS reverse proxy for `observatory.sicbot.cn` at port 4104, preserving external iframe access on `/embed/chart`. The embeddable page also works directly in a browser. Publishers can paste its HTML into a platform or blog editor that permits external iframes.

[Data powered by CoinGecko API](https://www.coingecko.com/en/api)
