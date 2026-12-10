// The Christmas lightstick: a festive wrapping for a lightstick lit on Christmas Day. The colour is unchanged (blue or white);
// the wrapping is remembered by the "light_designs" table (separate from the lights themselves) and drawn only on the stick
// shown in panels and the lighting ceremony. The map dot, counters and clusters are untouched.
import { useEffect, useState } from 'react';
import { CONFIG, XMAS } from '../config';
import { LS } from './util';

const KEY = 'ml_xmas_wrapped';
const local = () => LS.get<string[]>(KEY, []) || [];
export const markWrapped = (id: string) => LS.set(KEY, [...new Set([...local(), id])].slice(-50));
const known = new Map<string, boolean>();

async function rpc<T>(fn: string, args: Record<string, unknown>): Promise<T> {
  const r = await fetch(CONFIG.SUPABASE_URL.replace(/\/$/, '') + '/rest/v1/rpc/' + fn, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', apikey: CONFIG.SUPABASE_ANON_KEY, Authorization: 'Bearer ' + CONFIG.SUPABASE_ANON_KEY },
    body: JSON.stringify(args),
  });
  if (!r.ok) throw new Error('design ' + r.status);
  return r.json();
}

/** Wrap a just-lit lightstick (needs its private key). Never blocks or fails the lighting: it is decoration. */
export async function wrapLight(id: string, token: string) {
  markWrapped(id); known.set(id, true);
  if (!CONFIG.SUPABASE_URL) return;
  try { await rpc('set_light_design', { p_id: id, p_token: token, p_design: 'christmas' }); } catch { /* the wrapping stays on this device */ }
}

// Only lightsticks lit during the Christmas season (UTC Dec 4 to 27) can be wrapped, so older ones are never even asked about.
const inWindow = (at?: number) => !!at && at >= Date.UTC(XMAS.year, 11, 4) && at < Date.UTC(XMAS.year, 11, 27);

/** Is this lightstick wrapped for Christmas? Own lightsticks answer instantly from this device. */
export function useWrapped(id?: string, at?: number): boolean {
  const [on, setOn] = useState(() => !!id && (known.get(id) ?? local().includes(id)));
  useEffect(() => {
    if (!id) return setOn(false);
    if (known.has(id) || local().includes(id)) { setOn(true); return; }
    if (!inWindow(at) || !CONFIG.SUPABASE_URL) return setOn(false);
    let live = true;
    rpc<string[]>('light_designs_by_id', { p_ids: [id] }).then((l) => { const v = Array.isArray(l) && l.includes(id); known.set(id, v); if (live) setOn(v); }).catch(() => {});
    return () => { live = false; };
  }, [id, at]);
  return on;
}
