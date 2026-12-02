import express, { type Request, type Response, type NextFunction, type RequestHandler } from 'express';
import { resolve } from 'node:path';
import { PublicKey } from '@solana/web3.js';
import { ChartUnavailable, CoinGecko, type ClientOptions } from './coingecko.js';
import { createPulse, type Pulse } from './solanaPulse.js';
import { SOL_USDC, type Timeframe } from './adapters.js';
import { renderChart, renderChartError } from './embed.js';

interface AppOptions extends ClientOptions {
  pulse?: () => Promise<Pulse>;
  publicUrl?: string;
  staticDir?: string;
}
function chartQuery(req: Request): { address: string; timeframe: Timeframe; dark: boolean } {
  const { pool = SOL_USDC, timeframe = 'day', theme = 'light' } = req.query;
  if (typeof pool !== 'string' || !/^[1-9A-HJ-NP-Za-km-z]{32,44}$/.test(pool))
    throw new ChartUnavailable(400, 'Enter a valid Solana pool address or token mint.');
  try {
    new PublicKey(pool);
  } catch {
    throw new ChartUnavailable(400, 'Enter a valid 32-byte Solana address.');
  }
  if (timeframe !== 'day' && timeframe !== 'hour')
    throw new ChartUnavailable(400, 'Choose day or hour as the timeframe.');
  if (theme !== 'light' && theme !== 'dark')
    throw new ChartUnavailable(400, 'Choose light or dark as the chart theme.');
  return { address: pool, timeframe, dark: theme === 'dark' };
}

const route =
  (handler: (req: Request, res: Response) => Promise<unknown>): RequestHandler =>
  (req, res, next) => {
    handler(req, res).catch(next);
  };

export function createApp(options: AppOptions = {}) {
  const app = express();
  app.disable('x-powered-by');
  const data = new CoinGecko(options);
  const pulse = options.pulse ?? createPulse({ offline: options.offline });
  const staticDir = options.staticDir ?? resolve('web/dist');
  const publicUrl =
    options.publicUrl ?? process.env.OBSERVATORY_PUBLIC_URL ?? 'https://observatory.sicbot.cn';
  app.get(
    '/api/health',
    route(async (_req, res) => {
      const [story, chain] = await Promise.all([data.survival(), pulse()]);
      res.json({ mode: story.mode, proConfigured: data.proConfigured, publicUrl, ...chain });
    })
  );
  app.get(
    '/api/story/survival',
    route(async (_req, res) => res.json(await data.survival()))
  );
  app.get(
    '/api/story/narratives',
    route(async (_req, res) => res.json(await data.narratives()))
  );
  app.get(
    '/api/story/treasuries',
    route(async (_req, res) => res.json(await data.treasuries()))
  );
  app.get(
    '/api/embed/ohlcv',
    route(async (req, res) => {
      const { address, timeframe } = chartQuery(req);
      res.json(await data.chart(address, timeframe));
    })
  );
  app.get(
    '/embed/chart',
    route(async (req, res) => {
      res.set(
        'Content-Security-Policy',
        "default-src 'none'; style-src 'unsafe-inline'; frame-ancestors *; base-uri 'none'; form-action 'none'"
      );
      res.type('html');
      const { address, timeframe, dark } = chartQuery(req);
      res.send(renderChart(await data.chart(address, timeframe), dark));
    })
  );
  app.use('/api', (_req, res) => {
    res.status(404).json({ error: 'Unknown API route.' });
  });
  app.use(express.static(staticDir));
  app.get('*', (_req, res) => res.sendFile(resolve(staticDir, 'index.html')));
  app.use((error: unknown, req: Request, res: Response, _next: NextFunction) => {
    const status = error instanceof ChartUnavailable ? error.status : 500;
    const message =
      error instanceof ChartUnavailable ? error.message : 'The observatory could not serve this request.';
    if (req.path === '/embed/chart')
      return res
        .status(status)
        .type('html')
        .send(renderChartError(message, req.query.theme === 'dark'));
    return res.status(status).json({ error: message });
  });
  return app;
}
