import { showPath, showId, HUB } from './domain';

// A small, allowlisted navigation hint, never a redirect URL or an auth credential.
export type ShowOrigin = 'map' | 'venue' | 'browse' | 'upcoming' | 'my-shows';
export function readShowOrigin(params: URLSearchParams): ShowOrigin | null {
  const value = params.get('from');
  return value === 'map' || value === 'venue' || value === 'browse' || value === 'upcoming' || value === 'my-shows' ? value : null;
}
export function showNavigationPath(id: string, origin?: ShowOrigin | null) {
  return showPath(id) + (origin ? '?from=' + origin : '');
}
export function showReturn(origin: ShowOrigin | null, venue: {venue: string; city: string; country: string}) {
  if (origin === 'venue') return { href: '/i-was-there?' + new URLSearchParams({venue: venue.venue, city: venue.city, country: venue.country}), label: 'Back to venue' };
  if (origin === 'map') return { href: '/i-was-there', label: 'Back to map' };
  if (origin === 'upcoming') return { href: '/i-was-there?tab=upcoming', label: 'Back to Upcoming Shows' };
  if (origin === 'my-shows') return { href: '/i-was-there?tab=my-shows', label: 'Back to My Shows' };
  return { href: '/i-was-there?tab=browse', label: 'Back to Browse Shows' };
}
// Callback destinations remain same-origin, limited to a known show or My Shows.
export function validDiaryReturn(path: string) {
  if (path === '/i-was-there?tab=my-shows') return true;
  const [base, query, ...extra] = path.split('?');
  if (extra.length || !base.startsWith(HUB + '/show/') || !showId.test(base.slice((HUB + '/show/').length))) return false;
  if (query === undefined) return true;
  const origin = readShowOrigin(new URLSearchParams(query));
  return !!origin && query === 'from=' + origin;
}
