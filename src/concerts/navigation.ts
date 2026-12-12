import { HUB, showId, showPath } from './domain';

export const WORLD = '/i-was-there';
export type Section = 'map' | 'browse' | 'upcoming' | 'my-shows' | 'account';
export type Origin = Section | 'venue' | `profile:${string}`;
const profileId = /^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i;

// Only known destinations are accepted. Never use a supplied URL as a return target.
export function readOrigin(value: unknown): Origin | null {
  if (typeof value !== 'string') return null;
  if (['map', 'browse', 'upcoming', 'my-shows', 'venue'].includes(value)) return value as Origin;
  return value.startsWith('profile:') && profileId.test(value.slice(8)) ? value as Origin : null;
}
export function sectionPath(section: Section) {
  return WORLD + (section === 'map' ? '' : '?tab=' + section);
}
export function showLink(id: string, origin?: Origin | null) {
  const source = readOrigin(origin);
  return showPath(id) + (source ? '?' + new URLSearchParams({ from: source }).toString() : '');
}
// Auth callbacks use the canonical show URL, not user-controlled navigation hints.
// My Shows is the only non-show destination used by the email flows.
export function validDiaryReturn(path: unknown): path is string {
  if (typeof path !== 'string') return false;
  if (path === sectionPath('my-shows') || path === sectionPath('account')) return true;
  const prefix = HUB + '/show/';
  return path.startsWith(prefix) && showId.test(path.slice(prefix.length)) && !/[\r\n]/.test(path);
}
export function originSection(origin: Origin | null): Section | '' {
  if (origin === 'venue' || origin === 'map') return 'map';
  if (origin === 'upcoming' || origin === 'my-shows') return origin;
  if (origin?.startsWith('profile:')) return '';
  return 'browse';
}
export function backTarget(origin: Origin | null, venueHref?: string) {
  switch (origin) {
    case 'map': return { href: sectionPath('map'), label: 'Back to map' };
    case 'venue': return venueHref ? { href: venueHref, label: 'Back to venue' } : { href: WORLD, label: 'Back to map' };
    case 'upcoming': return { href: sectionPath('upcoming'), label: 'Back to upcoming shows' };
    case 'my-shows': return { href: sectionPath('my-shows'), label: 'Back to My Shows' };
    default:
      if (origin?.startsWith('profile:') && profileId.test(origin.slice(8))) {
        return { href: WORLD + '?profile=' + encodeURIComponent(origin.slice(8)), label: 'Back to fan profile' };
      }
      return { href: sectionPath('browse'), label: 'Back to past shows' };
  }
}

// Tab-local, non-sensitive UI state. Auth callback URLs remain canonical.
export function readNavigationState<T>(key: string, fallback: T): T {
  try { return JSON.parse(sessionStorage.getItem('ml_concert_nav:' + key) || 'null') ?? fallback; }
  catch { return fallback; }
}
export function writeNavigationState(key: string, value: unknown) {
  try { sessionStorage.setItem('ml_concert_nav:' + key, JSON.stringify(value)); } catch {}
}
export function callbackOrigin(id: string, params: URLSearchParams, now = Date.now()): Origin | null {
  if (!showId.test(id)) return null;
  if (!['code','error','error_code','error_description'].some(key => params.has(key))) return null;
  const saved = readNavigationState<{origin: unknown; at: number} | null>('email:' + id, null);
  if (!saved || !Number.isFinite(saved.at) || saved.at > now || now - saved.at > 3600000) return null;
  return readOrigin(saved.origin);
}
export function saveShowOrigin(id: string, origin: Origin | null) {
  if (showId.test(id)) writeNavigationState('email:' + id, { origin, at: Date.now() });
}

// Cursors are opaque to the UI; reject malformed or oversized browser state.
export function restoreCursors(value: unknown): unknown[] {
  if (!Array.isArray(value) || !value.length || value.length > 2000 || value[0] !== null) return [null];
  const valid = value.slice(1).every(cursor => cursor && typeof cursor === 'object' && !Array.isArray(cursor) &&
    typeof cursor.filter === 'string' && /^[a-f0-9]{32}$/.test(cursor.filter) && Number.isInteger(cursor.day) && cursor.day >= 0 && cursor.day <= 999999 &&
    typeof cursor.time === 'string' && /^(?:[01]\d|2[0-3]):[0-5]\d:[0-5]\d(?:\.\d{1,6})?$|^24:00:00$/.test(cursor.time) &&
    typeof cursor.id === 'string' && showId.test(cursor.id) && JSON.stringify(cursor).length <= 260);
  return valid ? value : [null];
}
export function restorePage(value: unknown): number {
  return typeof value === 'number' && Number.isSafeInteger(value) && value >= 0 && value <= 10000 ? value : 0;
}
export function restoreGroup(value: unknown): 'attended' | 'upcoming' | 'unresolved' {
  return value === 'upcoming' || value === 'unresolved' ? value : 'attended';
}
