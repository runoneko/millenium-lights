// Pure anniversary maths. No React, no network, no artist names, no clock: callers pass "today".
// A concert date is a CALENDAR date in the venue's own place ("1998-01-28"). It is never turned into an instant:
// parsing it with Date would shift it by the viewer's UTC offset. Everything here uses whole-day numbers instead.

export interface Civil { y: number; m: number; d: number }
export interface Dated { id: string; date: string; time?: string | null }

const ISO = /^(\d{4})-(\d{2})-(\d{2})$/;
const isLeap = (y: number) => (y % 4 === 0 && y % 100 !== 0) || y % 400 === 0;
const monthDays = (y: number, m: number) => [31, isLeap(y) ? 29 : 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31][m - 1];

/** Days since 1970-01-01 for a civil date (proleptic Gregorian, no time zones, no DST). */
export function dayNumber({ y, m, d }: Civil): number {
  const yy = m <= 2 ? y - 1 : y, era = Math.floor(yy / 400), yoe = yy - era * 400;
  const doy = Math.floor((153 * (m + (m > 2 ? -3 : 9)) + 2) / 5) + d - 1;
  return era * 146097 + yoe * 365 + Math.floor(yoe / 4) - Math.floor(yoe / 100) + doy - 719468;
}
export function parseCivil(value: string): Civil | null {
  const t = ISO.exec(value);
  if (!t) return null;
  const c = { y: +t[1], m: +t[2], d: +t[3] };
  return c.m >= 1 && c.m <= 12 && c.d >= 1 && c.d <= monthDays(c.y, c.m) ? c : null;
}
/** The viewer's own calendar day (device clock and time zone). */
export const todayCivil = (now: Date = new Date()): Civil => ({ y: now.getFullYear(), m: now.getMonth() + 1, d: now.getDate() });
/** Where a concert's anniversary falls in a given year. 29 February is marked on 28 February in common years. */
export function anniversaryIn(c: Civil, year: number): Civil {
  return c.m === 2 && c.d === 29 && !isLeap(year) ? { y: year, m: 2, d: 28 } : { y: year, m: c.m, d: c.d };
}

export interface Hit<T> { item: T; years: number; on: Civil; offset: number; first: boolean }
export interface Options { recentDays?: number; upcomingDays?: number; firstId?: string | null }

/**
 * recent: anniversaries from `recentDays` ago up to today (default 3); upcoming: tomorrow up to `upcomingDays` ahead (default 30).
 * `firstId` is the show the PERSON chose as their first concert. Nothing is guessed from the list: a diary can be partial,
 * and only its owner knows which night was the first.
 */
export function findAnniversaries<T>(items: T[], pick: (t: T) => Dated, today: Civil, o: Options = {}) {
  const recentDays = o.recentDays ?? 3, upcomingDays = o.upcomingDays ?? 30, t0 = dayNumber(today);
  const rows = items.flatMap((item) => {
    const p = pick(item), c = parseCivil(p.date);
    return c && dayNumber(c) <= t0 ? [{ item, p, c }] : [];     // a concert that has not happened has no anniversary
  });
  const firstId = o.firstId ?? null;
  const recent: Hit<T>[] = [], upcoming: Hit<T>[] = [];
  for (const { item, p, c } of rows) {
    for (const year of [today.y - 1, today.y, today.y + 1]) {   // covers the December/January turn in both directions
      const years = year - c.y;
      if (years < 1) continue;
      const on = anniversaryIn(c, year), offset = dayNumber(on) - t0;
      const hit = { item, years, on, offset, first: p.id === firstId };
      if (offset <= 0 && offset >= -recentDays) recent.push(hit);
      else if (offset > 0 && offset <= upcomingDays) upcoming.push(hit);
    }
  }
  const id = (h: Hit<T>) => pick(h.item).id;
  const order = (a: Hit<T>, b: Hit<T>) => Number(b.first) - Number(a.first) || b.years - a.years || id(a).localeCompare(id(b));
  recent.sort((a, b) => b.offset - a.offset || order(a, b));    // today first, then yesterday...
  upcoming.sort((a, b) => a.offset - b.offset || order(a, b));
  return { recent, upcoming };
}

/** Shows (any list) whose day and month match today's, from earlier years. Newest first. */
export function onThisDay<T>(items: T[], pick: (t: T) => Dated, today: Civil): { item: T; years: number }[] {
  const out: { item: T; years: number; id: string }[] = [];
  for (const item of items) {
    const p = pick(item), c = parseCivil(p.date);
    if (!c || c.y >= today.y) continue;
    const on = anniversaryIn(c, today.y);
    if (on.m === today.m && on.d === today.d) out.push({ item, years: today.y - c.y, id: p.id });
  }
  return out.sort((a, b) => a.years - b.years || a.id.localeCompare(b.id)).map(({ item, years }) => ({ item, years }));
}
