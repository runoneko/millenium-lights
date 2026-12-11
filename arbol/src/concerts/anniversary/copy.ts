import { parseCivil, type Civil } from './logic';
const MONTH = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
export const yearsText = (n: number) => `${n} ${n === 1 ? 'year' : 'years'}`;
export const longDate = (iso: string) => { const c = parseCivil(iso); return c ? `${MONTH[c.m - 1]} ${c.d}, ${c.y}` : iso; };
export const monthDay = (c: Civil) => `${MONTH[c.m - 1].slice(0, 3)} ${c.d}`;
/** "29 years ago today, you were there." / "29 years ago on Jan 28, you were there." */
export const headline = (years: number, offset: number, on: Civil) =>
  `${yearsText(years)} ago ${offset === 0 ? 'today' : 'on ' + monthDay(on)}, you were there.`;
// Shows that are no longer listed come back without an artist, so the line must work without one.
export const firstLine = (artist?: string | null) => `Your first ${artist ? artist + ' ' : ''}concert. A night to remember.`;
export const inDays = (offset: number) => (offset === 1 ? 'Tomorrow' : `In ${offset} days`);
export const cardTitle = (years: number, offset: number) => `${yearsText(years)} ago${offset === 0 ? ' today' : ''}.`;
