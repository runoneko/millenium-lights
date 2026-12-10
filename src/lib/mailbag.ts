// A Very Backstreet Christmas: reading the Backstreet Christmas Mailbag (from Dec 25, the visitor's own day).
// Calls the public read-only functions; the DATABASE decides whether the Mailbag is open (it re-checks the date with its
// own clock), so a visitor who changes their clock still gets { sealed: true } and no wish at all.
import { CONFIG, XMAS } from '../config';
import { visitorTz, xmasDemo } from './christmas';

export type Card = { id: string; n: string; c: string; cc: string; m: string; s: number | null; d: string };
export type Stats = { sealed: boolean; wishes: number; countries: number; by: [string, number][] };
export type Page = { sealed: boolean; items: Card[] };

const DEMO: Card[] = [
  ['Sample · Ana', 'Lisbon', 'PT', 'Thank you for every song that got me through the year. Merry Christmas, boys!', 1999],
  ['Sample · Mika', 'Tallinn', 'EE', 'Greetings from the snow! We sang Larger Than Life in the kitchen again.', 2001],
  ['Sample · Lena', 'Berlin', 'DE', 'Frohe Weihnachten! See you at the next show.', null],
  ['Sample · Joe', 'Orlando', 'US', 'Wishing you a Christmas as bright as a blue lightstick.', 1996],
  ['Sample · Marta', 'Madrid', 'ES', 'Gracias por tanto. Feliz Navidad desde España.', 2003],
].map(([n, c, cc, m, s], i) => ({ id: 'demo' + i, n, c, cc, m, s, d: '2026-12-25' }) as Card);

async function rpc<T>(fn: string, args: Record<string, unknown>): Promise<T> {
  const r = await fetch(CONFIG.SUPABASE_URL.replace(/\/$/, '') + '/rest/v1/rpc/' + fn, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', apikey: CONFIG.SUPABASE_ANON_KEY, Authorization: 'Bearer ' + CONFIG.SUPABASE_ANON_KEY },
    body: JSON.stringify(args),
  });
  if (!r.ok) throw new Error('mailbag ' + r.status);
  return r.json();
}
const base = () => ({ p_year: XMAS.year, p_tz: visitorTz() });

export async function getStats(): Promise<Stats> {
  if (xmasDemo()) { const by = DEMO.reduce<Record<string, number>>((a, c) => (a[c.cc] = (a[c.cc] || 0) + 1, a), {}); return { sealed: false, wishes: DEMO.length, countries: Object.keys(by).length, by: Object.entries(by) }; }
  return rpc<Stats>('christmas_stats', base());
}
export async function getPage(country: string, offset: number, limit = 24): Promise<Page> {
  if (xmasDemo()) { const l = DEMO.filter((c) => !country || c.cc === country); return { sealed: false, items: l.slice(offset, offset + limit) }; }
  return rpc<Page>('christmas_wishes_page', { ...base(), p_country: country || null, p_offset: offset, p_limit: limit });
}
export async function getWish(id: string): Promise<{ sealed: boolean; missing?: boolean; item?: Card }> {
  if (xmasDemo()) { const c = DEMO.find((x) => x.id === id); return c ? { sealed: false, item: c } : { sealed: false, missing: true }; }
  if (!/^[A-Za-z0-9_-]{4,40}$/.test(id)) return { sealed: false, missing: true };
  return rpc('christmas_wish', { ...base(), p_id: id });
}
export async function reportWish(id: string): Promise<void> {
  if (xmasDemo() || id.startsWith('demo')) return;
  await rpc('report_christmas_wish', { p_year: XMAS.year, p_id: id });
}
export const wishLink = (id: string) => CONFIG.SITE + 'christmas/' + XMAS.year + '?w=' + encodeURIComponent(id);
export const flag = (cc: string) => /^[A-Z]{2}$/.test(cc) ? String.fromCodePoint(...[...cc].map((ch) => 127397 + ch.charCodeAt(0))) : '';
