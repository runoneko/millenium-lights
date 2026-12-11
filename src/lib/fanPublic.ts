// No session SDK on the light map; this module requests only public projections.
import { CONFIG, FAN_IDENTITY } from '../config';
export const fanId = /^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i;
export const fanPath = (id: string) => '/i-was-there?profile=' + encodeURIComponent(id);
export async function fanPublicRpc<T>(name: 'concert_light_profile' | 'concert_fan_profile' | 'concert_identity_ready', body: object, signal?: AbortSignal): Promise<T> {
  const endpoint = import.meta.env.VITE_CONCERTS_URL || CONFIG.SUPABASE_URL;
  const key = import.meta.env.VITE_CONCERTS_ANON_KEY || CONFIG.SUPABASE_ANON_KEY;
  if (!FAN_IDENTITY || !endpoint || !key || (import.meta.env.DEV && !['127.0.0.1','localhost','[::1]'].includes(new URL(endpoint).hostname))) throw Error('Fan profiles unavailable.');
  const stop = new AbortController();
  const abort = () => stop.abort();
  if (signal?.aborted) abort();
  signal?.addEventListener('abort', abort, { once: true });
  const timer = setTimeout(abort, 10000);
  try {
    const response = await fetch(endpoint.replace(/\/$/, '') + '/rest/v1/rpc/' + name, { method: 'POST', headers: { apikey: key, Authorization: 'Bearer ' + key, 'Content-Type': 'application/json' }, body: JSON.stringify(body), signal: stop.signal, cache: 'no-store', referrerPolicy: 'no-referrer' });
    if (!response.ok) throw Error('Fan profiles unavailable. Please try again.');
    return await response.json() as T;
  } finally { clearTimeout(timer); signal?.removeEventListener('abort', abort); }
}
export async function profileForLight(id: string, signal?: AbortSignal) {
  const result = await fanPublicRpc<string | null>('concert_light_profile', { p_light: id }, signal);
  return typeof result === 'string' && fanId.test(result) ? result : null;
}

// The map has no session SDK, so it cannot ask which lights are linked to the signed-in diary. The diary page records
// the linked light ids here whenever it loads them, and the map only reads that hint to word its link. It grants nothing.
const linkedKey = 'ml_linked_lights';
export function linkedHint(id: string): boolean {
  try { const a = JSON.parse(localStorage.getItem(linkedKey) || '[]'); return Array.isArray(a) && a.includes(id); } catch { return false; }
}
export function saveLinkedHint(ids: string[]) {
  try { localStorage.setItem(linkedKey, JSON.stringify(ids.filter((x) => typeof x === 'string').slice(0, 50))); } catch { /* storage unavailable */ }
}
