import { Connection } from '@solana/web3.js';

export interface Pulse {
  solanaEpoch: number | null;
  solanaSlot: number | null;
  solanaTps: number | null;
  pulseAsOf: string | null;
}
interface PulseOptions {
  offline?: boolean;
  rpcUrl?: string;
  connection?: Pick<Connection, 'getEpochInfo' | 'getRecentPerformanceSamples'>;
}
const unavailable: Pulse = { solanaEpoch: null, solanaSlot: null, solanaTps: null, pulseAsOf: null };

export function createPulse(options: PulseOptions = {}): () => Promise<Pulse> {
  let saved: { expires: number; promise: Promise<Pulse> } | undefined;
  async function sample(): Promise<Pulse> {
    if (options.offline ?? process.env.OBSERVATORY_OFFLINE === '1') return unavailable;
    try {
      const connection =
        options.connection ??
        new Connection(
          options.rpcUrl ?? process.env.SOLANA_RPC_URL ?? 'https://api.mainnet-beta.solana.com',
          {
            commitment: 'confirmed',
            disableRetryOnRateLimit: true,
            fetch: (input, init) => fetch(input, { ...init, signal: AbortSignal.timeout(4500) }),
          }
        );
      const [epoch, performance] = await Promise.allSettled([
        connection.getEpochInfo('confirmed'),
        connection.getRecentPerformanceSamples(4),
      ]);
      const samples =
        performance.status === 'fulfilled' ? performance.value.filter((s) => s.samplePeriodSecs > 0) : [];
      const seconds = samples.reduce((sum, s) => sum + s.samplePeriodSecs, 0);
      const transactions = samples.reduce((sum, s) => sum + s.numTransactions, 0);
      return {
        solanaEpoch: epoch.status === 'fulfilled' ? epoch.value.epoch : null,
        solanaSlot: epoch.status === 'fulfilled' ? epoch.value.absoluteSlot : null,
        solanaTps: seconds ? Math.round(transactions / seconds) : null,
        pulseAsOf: seconds || epoch.status === 'fulfilled' ? new Date().toISOString() : null,
      };
    } catch {
      return unavailable;
    }
  }
  return () => {
    if (!saved || Date.now() >= saved.expires) saved = { expires: Date.now() + 30_000, promise: sample() };
    return saved.promise;
  };
}
