import { useEffect, useState } from 'react';
import { owner } from '../api';
import type { Diary, Own } from '../domain';

// My Shows reads 25 shows at a time, but an anniversary (above all "your first concert") needs the whole attended history.
// This reads the remaining pages through the SAME existing RPC (concert_owner), once, in memory only: nothing is
// stored on the device and nothing new exists on the server. People with up to 25 shows cost no extra request at all
// when My Shows is already on the Attended tab; otherwise one. Each further 25 shows is one more read.
const PAGE = 25, MAX_PAGES = 40;      // 1,000 shows; beyond that the list is flagged incomplete and "first concert" is withheld
export interface Attended { rows: Own[]; complete: boolean }
let memo: (Attended & { key: string }) | null = null;

export function useAttended(actor: string, diary: Diary, group: string, page: number, version: number): Attended | null {
  const key = [actor, version, diary.total].join(':');
  const [state, set] = useState<Attended | null>(() => (memo?.key === key ? memo : null));
  useEffect(() => {
    if (memo?.key === key) { set(memo); return; }
    const stop = new AbortController();
    (async () => {
      const first = group === 'attended' && page === 0 ? diary : await owner(actor, null, 'attended', 0, stop.signal);
      const wanted = Math.ceil(first.groupCount / PAGE), pages = Math.min(MAX_PAGES, wanted);
      let rows = [...first.items];
      for (let p = 1; p < pages && !stop.signal.aborted; p++) rows = rows.concat((await owner(actor, null, 'attended', p, stop.signal)).items);
      if (stop.signal.aborted) return;
      const seen = new Set<string>();
      const clean = rows.filter((r) => r.intent === 'attended' && !seen.has(r.show.publicId) && seen.add(r.show.publicId));
      memo = { key, rows: clean, complete: wanted <= MAX_PAGES };
      set(memo);
    })().catch(() => { /* decoration only: if it cannot load, the section simply stays hidden */ });
    return () => stop.abort();
  }, [key]);
  return state;
}
