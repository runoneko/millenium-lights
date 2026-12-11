import { useState, useEffect } from 'react';
export function useLoad<T>(key: string, fetcher: (signal: AbortSignal) => Promise<T>, delay = 0) {
  const [retry, setRetry] = useState(0);
  const identity = JSON.stringify([key, retry]);
  const [result, set] = useState<{ identity: string; value?: T; error?: string }>({ identity: '' });
  useEffect(() => {
    const c = new AbortController();
    const timer = setTimeout(() => {
      Promise.resolve().then(() => fetcher(c.signal))
        .then((value) => {
          if (!c.signal.aborted) set({ identity, value });
        })
        .catch((e) => {
          if (!c.signal.aborted) set({ identity, error: e instanceof Error ? e.message || 'Connection failed.' : 'Connection failed.' });
        });
    }, delay);
    return () => {
      clearTimeout(timer);
      c.abort();
    };
  }, [identity]);
  return { ...(result.identity === identity ? result : {}), retry: () => setRetry((n) => n + 1) };
}
