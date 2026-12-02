import { useCallback, useEffect, useState } from 'react';

export function useResource<T>(url: string | null, refreshMs?: number) {
  const [result, setResult] = useState<{ url: string; data?: T; error?: string }>();
  const [attempt, setAttempt] = useState(0);
  const retry = useCallback(() => setAttempt((a) => a + 1), []);
  useEffect(() => {
    if (!url) return;
    const controller = new AbortController();
    async function getData(path: string) {
      try {
        const res = await fetch(path, { signal: controller.signal, headers: { Accept: 'application/json' } });
        const body = await res.json();
        if (!res.ok)
          throw new Error(
            typeof body.error === 'string' ? body.error : 'The data source could not complete this request.'
          );
        setResult({ url: path, data: body });
      } catch (e) {
        if (!controller.signal.aborted)
          setResult({ url: path, error: e instanceof Error ? e.message : 'Unable to load this edition.' });
      }
    }
    void getData(url);
    const timer = refreshMs ? window.setInterval(() => void getData(url), refreshMs) : undefined;
    return () => {
      controller.abort();
      clearInterval(timer);
    };
  }, [url, attempt, refreshMs]);
  const current = result?.url === url ? result : undefined;
  return { data: current?.data, error: current?.error, retry };
}
