import { configured, search } from './api';
import type { Show } from './domain';
import { schedule } from '../../scripts/catalog/records';
import history from '../../scripts/catalog/reviewed-history.json';

export type Performance = {
  venue: string;
  city: string;
  country: string;
  publicId: string;
  localDate: string;
  localTime?: string | null;
  timezone?: string | null;
  status: string;
  tour?: string | null;
  label?: string | null;
};
export type VenueIdentity = { name: string; city: string; country: string };

// A public, deterministic URL using the same identity fields the current read API exposes.
// Keep the existing /i-was-there Vercel rewrite and show URLs intact.
export function venuePath(v: VenueIdentity) {
  return '/i-was-there?' + new URLSearchParams({ venue: v.name, city: v.city, country: v.country }).toString();
}
export function readVenue(params: URLSearchParams): VenueIdentity | null {
  const name = params.get('venue'), city = params.get('city'), country = params.get('country');
  if (!name?.trim() || name.length > 160 || !city?.trim() || city.length > 100 || !/^[A-Z]{2}$/.test(country || '')) return null;
  if (/[\p{Cc}]/u.test(name + city)) return null;
  return { name, city, country: country! };
}
export { countryName } from './region';
export function compareShows(a: Performance, b: Performance) {
  return a.localDate.localeCompare(b.localDate) || (a.localTime || '24:00').localeCompare(b.localTime || '24:00') || a.publicId.localeCompare(b.publicId);
}
function localToday(timezone: string | null | undefined, now: Date) {
  try {
    const parts = new Intl.DateTimeFormat('en', { timeZone: timezone || 'UTC', year: 'numeric', month: '2-digit', day: '2-digit' }).formatToParts(now);
    const value = (type: string) => parts.find(p => p.type === type)?.value;
    return `${value('year')}-${value('month')}-${value('day')}`;
  } catch { return now.toISOString().slice(0, 10); }
}
export function nextPerformance(shows: Performance[], now = new Date()) {
  return shows.filter(s => s.status === 'scheduled' && s.localDate >= localToday(s.timezone, now)).sort(compareShows)[0];
}
export function venueShows(shows: Performance[], v: VenueIdentity) {
  return [...new Map(shows.filter(s => s.venue === v.name && s.city === v.city && s.country === v.country).map(s => [s.publicId, s])).values()];
}
export async function catalog(signal: AbortSignal, venue?: VenueIdentity): Promise<Performance[]> {
  let rows: Performance[];
  if (!configured()) {
    // Same reviewed static catalog used by the original atlas; normalize country and time zone.
    rows = [...history.records, ...schedule()];
  } else {
    if (!venue) {
      // The atlas needs everything: reuse the shared, cached load instead of paging the catalogue a second time.
      const both = await Promise.all((['browse', 'upcoming'] as const).map(m => loadMode(m, signal)));
      return [...new Map(both.flatMap(b => b.rows as Performance[]).map(s => [s.publicId, s])).values()];
    }
    const query = venue.name.length <= 120 ? venue.name : venue.city;
    const pages = await Promise.all(['browse', 'upcoming'].map(async mode => {
      const found: Performance[] = [];
      let cursor: unknown = null;
      const seen = new Set<string>();
      do {
        const page = await search(mode, query, null, cursor, signal, venue.country || null, 50);
        if(page.next){const key=JSON.stringify(page.next);if(seen.has(key))throw Error('Concert catalog pagination interrupted. Please retry.');seen.add(key);}
        found.push(...page.items);
        cursor = page.next;
      } while (cursor && !signal.aborted);
      return found;
    }));
    rows = pages.flat();
  }
  return venue ? venueShows(rows, venue) : [...new Map(rows.map(s => [s.publicId, s])).values()];
}

// The whole catalogue of one mode ("browse" = past, "upcoming"), read once per page load and shared by every view
// that filters locally. It is small (documented performances only); a hard cap keeps a surprise from freezing a phone,
// and `complete: false` makes the caller fall back to server paging, so a filter never shows a partial answer.
const MAX_PAGES = 40;
// Public catalogue only (no personal data). Kept ten minutes so reopening the diary is instant; a new show appears after that.
const CACHE_MS = 10 * 60 * 1000;
function cachedRows(mode: string, maxAge = CACHE_MS): Show[] | null {
  try {
    const v = JSON.parse(localStorage.getItem('ml_catalog_' + mode) || 'null');
    return v && Date.now() - v.at < maxAge && Array.isArray(v.rows) && v.rows.length ? v.rows : null;
  } catch { return null; }
}
/** The atlas may show an older copy (up to a week) at once while the fresh catalogue loads. Never used for filters. */
export function staleCatalog(): Show[] {
  const week = 7 * 24 * 3600 * 1000;
  return [...new Map([...(cachedRows('browse', week) || []), ...(cachedRows('upcoming', week) || [])].map(s => [s.publicId, s])).values()];
}
// Rows received so far while the catalogue pages in, so the atlas can draw venues page by page instead of waiting.
const partial = new Map<string, Show[]>(), listeners = new Set<() => void>();
export function catalogProgress(): Show[] { return [...new Map([...(partial.get('browse') || []), ...(partial.get('upcoming') || [])].map(s => [s.publicId, s])).values()]; }
export function onCatalogProgress(fn: () => void) { listeners.add(fn); return () => { listeners.delete(fn); }; }
function cacheRows(mode: string, rows: Show[]) {
  try { localStorage.setItem('ml_catalog_' + mode, JSON.stringify({ at: Date.now(), rows })); } catch { /* storage full or blocked: just skip */ }
}
const loaded = new Map<string, Promise<{ rows: Show[]; complete: boolean }>>();
export function loadMode(mode: 'browse' | 'upcoming', signal?: AbortSignal) {
  let p = loaded.get(mode);
  if (!p) {
    p = (async () => {
      const hit = cachedRows(mode);
      if (hit) return { rows: hit, complete: true };
      const rows: Show[] = [], seen = new Set<string>();
      let cursor: unknown = null;
      for (let i = 0; i < MAX_PAGES; i++) {
        const page = await search(mode, '', null, cursor, new AbortController().signal, null, 50);
        rows.push(...page.items);
        partial.set(mode, rows.slice()); listeners.forEach(fn => fn());
        if (!page.next) { const all = [...new Map(rows.map(s => [s.publicId, s])).values()]; cacheRows(mode, all); return { rows: all, complete: true }; }
        const key = JSON.stringify(page.next);
        if (seen.has(key)) throw Error('Concert catalog pagination interrupted. Please retry.');
        seen.add(key); cursor = page.next;
      }
      return { rows, complete: false };
    })();
    p.catch(() => { if (loaded.get(mode) === p) loaded.delete(mode); });
    loaded.set(mode, p);
  }
  return signal ? new Promise<{ rows: Show[]; complete: boolean }>((res, rej) => { p!.then(res, rej); signal.addEventListener('abort', () => rej(Error('Request interrupted.')), { once: true }); }) : p;
}
