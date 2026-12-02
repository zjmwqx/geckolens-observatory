import { describe, expect, it, vi } from 'vitest';
import request from 'supertest';
import { createApp } from '../server/app.js';
import { CoinGecko } from '../server/coingecko.js';
import { createPulse } from '../server/solanaPulse.js';
import { SOL_USDC, WRAPPED_SOL } from '../server/adapters.js';

const archiveApp = createApp({ offline: true, key: '' });
const credit = 'https://www.coingecko.com/en/api';
const observedPool = {
  attributes: {
    name: 'SOL / USDC',
    address: SOL_USDC,
    pool_created_at: '2024-01-01T00:00:00Z',
    reserve_in_usd: '98765',
    volume_usd: { h24: '1234' },
  },
  relationships: { dex: { data: { id: 'orca' } } },
};
const reply = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status });

describe('offline production API', () => {
  it('publishes the actual market mode independently of RPC availability and configuration', async () => {
    const { body } = await request(archiveApp).get('/api/health').expect(200);
    expect(body).toMatchObject({
      mode: 'SNAPSHOT',
      proConfigured: false,
      solanaSlot: null,
      solanaTps: null,
      solanaEpoch: null,
      pulseAsOf: null,
    });
    expect(body.publicUrl).toBe('https://observatory.sicbot.cn');
  });
  it.each(['survival', 'narratives', 'treasuries'])(
    'serves dated, attributed %s observations',
    async (name) => {
      const { body } = await request(archiveApp)
        .get('/api/story/' + name)
        .expect(200);
      expect(body.mode).toBe('SNAPSHOT');
      expect(body.asOf).toMatch(/^2026-12-02T/);
      expect(body.provenance).toContainEqual(
        expect.objectContaining({ mode: 'SNAPSHOT', timestamp: body.asOf })
      );
      expect(body.provenance).toContainEqual(
        expect.objectContaining({ mode: 'LIVE_PUBLIC', status: 'Archived HTTP 200' })
      );
      expect(body.data.insights.length).toBeGreaterThan(0);
      if (name === 'survival') {
        expect(body.data.venues).toHaveLength(4);
        expect(body.data.baselinePoolCount).toBeGreaterThan(0);
        expect(body.data.baselinePoolCount).toBeLessThanOrEqual(body.data.total);
      }
      if (name === 'narratives') {
        expect(body.data.categories).toHaveLength(5);
        expect(body.data.weeklyNote).toContain('SNAPSHOT');
        expect(body.data.xThread).toContain('SNAPSHOT');
      }
      if (name === 'treasuries') {
        expect(new Set(body.data.companies.map((r: { asset: string }) => r.asset))).toEqual(
          new Set(['SOL', 'BTC'])
        );
      }
    }
  );
  it.each(['hour', 'day'])(
    'delivers a chronological USD %s OHLCV series and a frameable, scriptless chart',
    async (timeframe) => {
      const query = { pool: WRAPPED_SOL, timeframe, theme: 'dark' };
      const { body } = await request(archiveApp).get('/api/embed/ohlcv').query(query).expect(200);
      expect(body.data).toMatchObject({ address: SOL_USDC, timeframe, name: 'SOL / USDC' });
      expect(body.data.candles.length).toBeGreaterThan(1);
      const times = body.data.candles.map((point: { time: number }) => point.time);
      expect(times).toEqual([...times].sort((a, b) => a - b));
      const widget = await request(archiveApp)
        .get('/embed/chart')
        .query(query)
        .expect(200)
        .expect('Content-Type', /html/);
      expect(widget.headers['x-frame-options']).toBeUndefined();
      expect(widget.headers['content-security-policy']).toContain('frame-ancestors *');
      expect(widget.text).toContain('color-scheme:dark');
      expect(widget.text).toContain('<meta http-equiv="refresh" content="185">');
      expect(widget.text).toContain('SNAPSHOT');
      expect(widget.text).toContain('<svg');
      expect(widget.text).toContain(credit);
      expect(widget.text).not.toContain('<script');
    }
  );
  it.each([
    { pool: 'invalid' },
    { timeframe: 'week' },
    { theme: 'tan' },
    { pool: '111111111111111111111111111111111' },
  ])('rejects unsupported chart inputs', async (query) => {
    await request(archiveApp).get('/api/embed/ohlcv').query(query).expect(400);
    await request(archiveApp)
      .get('/embed/chart')
      .query(query)
      .expect(400)
      .expect(/Chart unavailable/);
  });
  it('never assigns another instrument’s candles to an uncaptured address', async () => {
    const { body } = await request(archiveApp)
      .get('/api/embed/ohlcv')
      .query({ pool: '11111111111111111111111111111111' })
      .expect(404);
    expect(body.error).toBeTruthy();
    expect(body.data).toBeUndefined();
    await request(archiveApp).get('/api/unknown').expect(404);
  });
});

describe('live transport and failover', () => {
  it('attaches the Pro header to Pro requests and coalesces overlapping calls until TTL expiry', async () => {
    let clock = Date.parse('2026-12-03T12:00:00Z');
    const credential = 'transport-test-sentinel';
    const fetchImpl = vi.fn<typeof fetch>(async (url, init) => {
      expect(String(url)).toMatch(/^https:\/\/pro-api.coingecko.com\/api\/v3\/onchain\//);
      expect(new Headers(init?.headers).get('x-cg-pro-api-key')).toBe(credential);
      return reply({ data: [observedPool] });
    });
    const client = new CoinGecko({
      key: credential,
      offline: false,
      now: () => clock,
      ttlMs: 2000,
      fetchImpl,
    });
    const [a, b] = await Promise.all([client.survival(), client.survival()]);
    expect(a).toBe(b);
    expect(a).toMatchObject({ mode: 'LIVE_PRO', data: { total: 1, surviving: 1 } });
    expect(JSON.stringify(a)).not.toContain(credential);
    expect(fetchImpl).toHaveBeenCalledTimes(3);
    clock += 2100;
    expect((await client.survival()).asOf).not.toBe(a.asOf);
    expect(fetchImpl).toHaveBeenCalledTimes(6);
  });
  it('retries the entire story on public sources and never forwards a Pro key', async () => {
    const fakeKey = 'transport-test-sentinel';
    const fetchImpl: typeof fetch = async (input, init) => {
      if (String(input).includes('pro-api.')) return reply({}, 429);
      expect(new Headers(init?.headers).has('x-cg-pro-api-key')).toBe(false);
      return reply({ data: [observedPool] });
    };
    const app = createApp({
      key: fakeKey,
      offline: false,
      fetchImpl,
      pulse: async () => ({
        solanaSlot: 888,
        solanaTps: 2000,
        solanaEpoch: 3,
        pulseAsOf: '2026-12-03T12:00:00Z',
      }),
    });
    const { body } = await request(app).get('/api/story/survival').expect(200);
    expect(body.mode).toBe('LIVE_PUBLIC');
    expect(body.provenance).toContainEqual(expect.objectContaining({ mode: 'LIVE_PRO', status: 'HTTP 429' }));
    expect(body.provenance).toContainEqual(
      expect.objectContaining({ mode: 'LIVE_PUBLIC', status: 'HTTP 200' })
    );
    expect(JSON.stringify(body)).not.toContain(fakeKey);
    const health = await request(app).get('/api/health').expect(200);
    expect(health.body).toMatchObject({
      mode: 'LIVE_PUBLIC',
      proConfigured: true,
      solanaSlot: 888,
      solanaTps: 2000,
    });
  });
  it('labels archived data when upstream fields are incomplete or requests fail', async () => {
    const fetchImpl: typeof fetch = async (input) =>
      String(input).includes('pro-api.') ? reply({}) : Promise.reject(new Error('offline'));
    const { body } = await request(createApp({ key: 'sentinel', offline: false, fetchImpl }))
      .get('/api/story/narratives')
      .expect(200);
    expect(body.mode).toBe('SNAPSHOT');
    expect(body.provenance).toContainEqual(
      expect.objectContaining({ mode: 'LIVE_PRO', status: 'HTTP 200 · incomplete observations' })
    );
    expect(body.provenance).toContainEqual(
      expect.objectContaining({ mode: 'LIVE_PUBLIC', status: 'Connection failed' })
    );
  });
  it('resolves a mint, requests base-token USD pricing and selects the most liquid matching pool', async () => {
    const mint = 'JUPyiwrYJFskUPiHa7hkeR8VUtAeFoSYbKedZNsDvCN';
    const address = 'C8Gr6AUuq9hEdSYJzoEpNcdjpojPZwqG5MtQbeouNNwg';
    const fetchImpl: typeof fetch = async (url) => {
      const path = new URL(String(url)).pathname;
      if (path.endsWith('/pools/' + mint)) return reply({}, 404);
      if (path.endsWith('/tokens/' + mint + '/pools'))
        return reply({
          data: [
            {
              attributes: { address: 'low', name: 'LOW / SOL', reserve_in_usd: '1' },
              relationships: { base_token: { data: { id: 'solana_' + mint } } },
            },
            {
              attributes: { address, name: 'JUP / SOL', reserve_in_usd: '10' },
              relationships: { base_token: { data: { id: 'solana_' + mint } } },
            },
          ],
        });
      expect(path).toContain('/pools/' + address + '/ohlcv/hour');
      expect(String(url)).toContain('currency=usd&token=base');
      return reply({
        data: {
          attributes: {
            ohlcv_list: [
              [200, 2, 4, 1, 3, 10],
              [100, 1, 3, 0, 2, 5],
            ],
          },
        },
      });
    };
    const result = await new CoinGecko({ key: '', offline: false, fetchImpl }).chart(mint, 'hour');
    expect(result.mode).toBe('LIVE_PUBLIC');
    expect(result.data.address).toBe(address);
    expect(result.data.candles[0].close).toBe(2);
  });
  it('prices the quote asset when a mint is on that side of the highest-reserve pool', async () => {
    const mint = '11111111111111111111111111111111';
    const fetchImpl: typeof fetch = async (url) => {
      const path = new URL(String(url)).pathname;
      if (path.endsWith('/pools/' + mint)) return reply({}, 404);
      if (path.endsWith('/tokens/' + mint + '/pools'))
        return reply({
          data: [
            {
              attributes: { address: 'low', name: 'QUOTE / SOL', reserve_in_usd: '1' },
              relationships: { base_token: { data: { id: 'solana_' + mint } } },
            },
            {
              attributes: { address: SOL_USDC, name: 'SOL / QUOTE', reserve_in_usd: '20' },
              relationships: { quote_token: { data: { id: 'solana_' + mint } } },
            },
          ],
        });
      expect(path).toContain('/pools/' + SOL_USDC + '/ohlcv/day');
      expect(String(url)).toContain('currency=usd&token=quote');
      return reply({ data: { attributes: { ohlcv_list: [[200, 1, 1, 1, 1, 10]] } } });
    };
    const app = createApp({ key: '', offline: false, fetchImpl });
    const { body } = await request(app).get('/api/embed/ohlcv').query({ pool: mint }).expect(200);
    expect(body.data).toMatchObject({
      name: 'SOL / QUOTE',
      baseSymbol: 'SOL',
      quoteSymbol: 'QUOTE',
      pricedToken: 'quote',
      pricedSymbol: 'QUOTE',
    });
    await request(app)
      .get('/embed/chart')
      .query({ pool: mint })
      .expect(200)
      .expect(/QUOTE CLOSE · USD/);
  });
});

describe('Solana mainnet pulse', () => {
  it('divides total observed transactions by total sampled seconds and reuses the reading', async () => {
    const connection = {
      getEpochInfo: vi.fn().mockResolvedValue({ epoch: 4, absoluteSlot: 500 }),
      getRecentPerformanceSamples: vi.fn().mockResolvedValue([
        { numTransactions: 900, samplePeriodSecs: 30 },
        { numTransactions: 900, samplePeriodSecs: 60 },
      ]),
    };
    const pulse = createPulse({ offline: false, connection });
    expect(await pulse()).toMatchObject({ solanaEpoch: 4, solanaSlot: 500, solanaTps: 20 });
    await pulse();
    expect(connection.getRecentPerformanceSamples).toHaveBeenCalledTimes(1);
  });
  it('represents an unavailable RPC or empty sample window independently', async () => {
    const pulse = createPulse({
      offline: false,
      connection: {
        getEpochInfo: vi.fn().mockRejectedValue(new Error('timeout')),
        getRecentPerformanceSamples: vi.fn().mockResolvedValue([]),
      },
    });
    expect(await pulse()).toEqual({ solanaEpoch: null, solanaSlot: null, solanaTps: null, pulseAsOf: null });
  });
});
