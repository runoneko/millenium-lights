import type { Show } from './domain';
import { countryName } from './region';

// Pure filtering for the Shows catalogue (no React): the choices offered are built from the shows themselves.
export const PAGE = 25;
export const fold = (s: string) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
const time = (s: Show) => s.localTime || '24:00';
export const byMode = (upcoming: boolean) => (a: Show, b: Show) =>
  (upcoming ? a.localDate.localeCompare(b.localDate) : b.localDate.localeCompare(a.localDate)) ||
  time(a).localeCompare(time(b)) || a.publicId.localeCompare(b.publicId);

export type Filters = { query: string; year: string; country: string; tour: string };
export function matches(s: Show, f: Filters, skip?: keyof Filters) {
  if (skip !== 'year' && f.year && s.localDate.slice(0, 4) !== f.year) return false;
  if (skip !== 'country' && f.country && s.country !== f.country) return false;
  if (skip !== 'tour' && f.tour && (s.tour || '') !== f.tour) return false;
  if (skip !== 'query' && f.query) {
    const hay = fold([s.venue, s.city, countryName(s.country), s.tour, s.label].filter(Boolean).join(' '));
    if (!fold(f.query).split(/\s+/).filter(Boolean).every(w => hay.includes(w))) return false;
  }
  return true;
}
// How many shows each choice would give, keeping the OTHER filters (so a choice never leads to an empty page).
export function count<K extends string>(rows: Show[], f: Filters, skip: keyof Filters, key: (s: Show) => K | null) {
  const m = new Map<K, number>();
  for (const s of rows) { if (!matches(s, f, skip)) continue; const k = key(s); if (k) m.set(k, (m.get(k) || 0) + 1); }
  return m;
}

