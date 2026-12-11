export const HUB = '/concerts-and-events';
export const showId = /^[a-z0-9][a-z0-9-]{2,63}$/;
export type Intent = 'attended' | 'going';
export type Status = 'scheduled' | 'completed' | 'postponed' | 'cancelled' | 'unconfirmed';
export interface Show {
  publicId: string;
  artist: string;
  localDate: string;
  localTime: string | null;
  timezone: string | null;
  label: string | null;
  venue: string;
  city: string;
  country: string;
  tour: string | null;
  status: Status;
  sourceUrl: string;
  checkedAt: string;
  eligible: Intent | null;
  available: boolean;
  previousDate?: string;
  replacementId?: string;
}
export interface Memory {
  body: string;
  revision: number;
  status: 'pending' | 'approved' | 'rejected' | 'hidden' | 'draft';
}
export interface Own {
  show: Show;
  intent: Intent | null;
  favorite: boolean;
  visible: boolean;
  memory: Memory | null;
}
export interface Diary {
  profile: { name: string; approved: boolean } | null;
  total: number;
  groupCount: number;
  allCount: number;
  favorite: Show | null;
  items: Own[];
  item: Own | null;
}
export interface PublicEntry {
  entry: string;
  name: string;
  body?: string;
  profile?: string;      // public fan id, present only when that fan chose to have a public profile
}
export interface Page<T> {
  items: T[];
  next: string | Record<string, unknown> | null;
  count?: number;
}
export const showPath = (id: string) => HUB + '/show/' + id;
export function validDate(value: string) {
  if (!/^(19|20|21)\d\d-\d\d-\d\d$/.test(value)) return false;
  const parsed = new Date(value + 'T12:00:00Z');
  return Number.isFinite(parsed.valueOf()) && parsed.toISOString().slice(0, 10) === value;
}
export const dateText = (
  date: string,
  options: Intl.DateTimeFormatOptions = { weekday: 'short', month: 'long', day: 'numeric', year: 'numeric' }
) => new Intl.DateTimeFormat('en', { ...options, timeZone: 'UTC' }).format(new Date(date + 'T12:00:00Z'));
export const safePath = (path: string) =>
  path === HUB || (path.startsWith(HUB + '/show/') && showId.test(path.slice((HUB + '/show/').length)));
export const validName = (s: string) =>
  Array.from(s.trim()).length >= 1 &&
  Array.from(s.trim()).length <= 40 &&
  !/[\p{Cc}]|[^\s]@[^\s]+\.[^\s]|https?:\/\//iu.test(s);
export const safeSource = (s: string) => {
  try {
    const u = new URL(s);
    return u.protocol === 'https:' && !u.username && !u.password && !u.hash && s.length <= 1000;
  } catch {
    return false;
  }
};
export interface Pending {
  id: string;
  intent: Intent;
  created: number;
  nonce: string;
  actor?: string;
}
export function readPending(
  raw: string | null,
  id: string,
  actor: string | null,
  now = Date.now()
): Pending | null {
  try {
    const p = JSON.parse(raw || 'null');
    return p &&
      p.id === id &&
      showId.test(id) &&
      ['going', 'attended'].includes(p.intent) &&
      typeof p.nonce === 'string' &&
      /^[a-f0-9-]{36}$/.test(p.nonce) &&
      Number.isFinite(p.created) &&
      p.created <= now &&
      now - p.created < 600000 &&
      (!p.actor || p.actor === actor)
      ? p
      : null;
  } catch {
    return null;
  }
}
