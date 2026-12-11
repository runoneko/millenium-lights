import { validDate } from './domain';
import { createClient } from '@supabase/supabase-js';
import { CONFIG, FAN_IDENTITY } from '../config';
import type { Diary, Intent, Own, Page, PublicEntry, Show } from './domain';

export const endpoint = import.meta.env.VITE_CONCERTS_URL || CONFIG.SUPABASE_URL;
export const publicKey = import.meta.env.VITE_CONCERTS_ANON_KEY || CONFIG.SUPABASE_ANON_KEY;
export function configured() {
  if (!endpoint || !publicKey) return false;
  try {
    return !import.meta.env.DEV || ['127.0.0.1', 'localhost', '[::1]'].includes(new URL(endpoint).hostname);
  } catch {
    return false;
  }
}
let client: ReturnType<typeof createClient>;
/** The diary session token, if any, so an issue report can be tied to the account. Never fails. */
export async function sessionToken(): Promise<string | null> {
  try { return configured() ? (await sessionClient().auth.getSession()).data.session?.access_token ?? null : null; } catch { return null; }
}
export function sessionClient() {
  if (!configured()) throw Error('Catalog connection unavailable.');
  return (client ??= createClient(endpoint, publicKey, {
    auth: { storageKey: 'ml_concert_session', persistSession: true, detectSessionInUrl: false, ...(FAN_IDENTITY ? { flowType: 'pkce' as const } : {}) },
    global: {
      fetch: (input, init) => fetch(input, { ...init, cache: 'no-store', referrerPolicy: 'no-referrer' }),
    },
  }));
}
const messages: Record<string, string> = {
  AUTH_REQUIRED: 'Sign in again to continue.',
  PROFILE_REQUIRED: 'Choose a display name to continue.',
  INVALID_INPUT: 'Check the information you entered.',
  CONFLICT: 'This record changed. Review its current state and try again.',
  NOT_FOUND: 'This show is unavailable.',
  FEATURE_DISABLED: 'Diary changes are currently paused.',
  RATE_LIMITED: 'Please wait a minute and try again.',
  ATTENDANCE_REQUIRED: 'Save an eligible attended show first.',
  SHOW_UNAVAILABLE: 'This action is unavailable for this performance.',
};
function validResponse(name: string, data: any) {
  switch (name) {
    case 'concert_years':
      return Array.isArray(data) && data.every(Number.isInteger);
    case 'concert_search':
      return (
        Array.isArray(data?.items) &&
        data.items.every((s) => typeof s.publicId === 'string' && validDate(s.localDate))
      );
    case 'concert_public':
      return (
        Array.isArray(data?.items) &&
        Number.isInteger(data.count) &&
        data.items.every((item) => typeof item.entry === 'string' && typeof item.name === 'string')
      );
    case 'concert_show':
      return data === null || (typeof data?.publicId === 'string' && validDate(data.localDate));
    case 'concert_owner':
      return Array.isArray(data?.items) && Number.isInteger(data.total) && Number.isInteger(data.groupCount);
    case 'concert_venue_points':
      return Array.isArray(data);   // bad rows are dropped one by one in venuePoints, so one odd row never hides every venue
    case 'concert_change':
      return data?.ok === true && typeof data.changed === 'boolean';
    default:
      return false;
  }
}
async function rpc<T>(name: string, body: object, signal?: AbortSignal, actor?: string): Promise<T> {
  if (!configured())
    throw Error('The concert database is unavailable. You can still open the tour guide.');
  let bearer = publicKey;
  if (actor) {
    const { data } = await sessionClient().auth.getSession();
    if (!data.session || data.session.user.id !== actor) throw Error(messages.AUTH_REQUIRED);
    bearer = data.session.access_token;
  }
  const stop = new AbortController(),
    abort = () => stop.abort();
  signal?.addEventListener('abort', abort, { once: true });
  if (signal?.aborted) abort();
  const timeout = setTimeout(abort, 10000);
  try {
    const request = () =>
      fetch(endpoint.replace(/\/$/, '') + '/rest/v1/rpc/' + name, {
        method: 'POST',
        headers: { apikey: publicKey, Authorization: 'Bearer ' + bearer, 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
        cache: 'no-store',
        referrerPolicy: 'no-referrer',
        signal: stop.signal,
      });
    let res: Response;
    for (let attempt = 0; ; attempt++) {
      try {
        res = await request();
        if (res.status < 500 || attempt || name === 'concert_change') break;
      } catch {
        if (stop.signal.aborted || attempt || name === 'concert_change')
          throw Error('Connection interrupted. Please retry.');
      }
      await new Promise((resolve) => setTimeout(resolve, 200 + Math.random() * 180));
      if (stop.signal.aborted) throw Error('Request interrupted.');
    }
    const data = await res.json().catch(() => undefined);
    if (!res.ok) {
      const code = Object.hasOwn(messages, data?.message)
        ? data.message
        : res.status === 401
          ? 'AUTH_REQUIRED'
          : res.status === 429
            ? 'RATE_LIMITED'
            : 'TEMPORARY_FAILURE';
      throw Object.assign(Error(messages[code] || 'Unable to load or save changes. Please retry.'), {
        code,
        retryable: res.status >= 500 || res.status === 429,
      });
    }
    if (!validResponse(name, data)) throw Error('Unexpected concert response. Please refresh.');
    return data as T;
  } finally {
    clearTimeout(timeout);
    signal?.removeEventListener('abort', abort);
  }
}
export const search = (
  mode: string,
  query: string,
  year: number | null,
  cursor: unknown,
  signal: AbortSignal,
  country: string | null = null,
  limit = 25
) =>
  rpc<Page<Show>>('concert_search', { p_mode: mode, p_query: query, p_year: year, p_country: country, p_cursor: cursor, p_limit: limit }, signal);
export interface VenuePoint { venue: string; city: string; country: string; point: [number, number] }
const goodPoint = (v: any): v is VenuePoint => typeof v?.venue === 'string' && typeof v.city === 'string' && Array.isArray(v.point) && v.point.length === 2 && v.point.every((n: unknown) => typeof n === 'number' && Number.isFinite(n));
export const venuePoints = (signal: AbortSignal) => rpc<unknown[]>('concert_venue_points', {}, signal).then((list) => list.filter(goodPoint));
export const years = (mode: string, signal: AbortSignal) =>
  rpc<number[]>('concert_years', { p_mode: mode }, signal);
export const detail = (id: string, signal: AbortSignal) =>
  rpc<Show | null>('concert_show', { p_id: id }, signal);
export const entries = (id: string, kind: string, after: unknown, signal: AbortSignal) =>
  rpc<Page<PublicEntry>>('concert_public', { p_id: id, p_kind: kind, p_after: after }, signal);
export const owner = (actor: string, id: string | null, group: string, page: number, signal: AbortSignal) =>
  rpc<Diary>('concert_owner', { p_id: id, p_group: group, p_page: page }, signal, actor);
export interface Change {
  p_op:
    | 'save'
    | 'profile'
    | 'remove'
    | 'visibility'
    | 'favorite'
    | 'memory'
    | 'draft'
    | 'delete-memory'
    | 'report';
  p_id?: string;
  p_intent?: Intent;
  p_visible?: boolean;
  p_text?: string;
  p_revision?: number;
  p_entry?: string;
}
export const change = (actor: string, input: Change) =>
  rpc<{ ok: true; changed: boolean; item: Own | null; favorite: string | null }>(
    'concert_change',
    input,
    undefined,
    actor
  );
