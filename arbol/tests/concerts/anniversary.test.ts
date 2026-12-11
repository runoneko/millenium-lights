import test from 'node:test';
import assert from 'node:assert/strict';
import { dayNumber, parseCivil, todayCivil, findAnniversaries, onThisDay, anniversaryIn, type Civil } from '../../src/concerts/anniversary/logic';
import { headline, cardTitle, longDate, yearsText, firstLine } from '../../src/concerts/anniversary/copy';

// No test reads the real clock: every "today" is built here.
const day = (s: string) => parseCivil(s)!;
const show = (id: string, date: string, time?: string) => ({ id, date, time });
const pick = (s: { id: string; date: string; time?: string }) => s;
const find = (list: any[], today: string, o = {}) => findAnniversaries(list, pick, day(today), o);
const ids = (h: { item: { id: string } }[]) => h.map((x) => x.item.id);

test('day numbers and parsing: calendar dates, never instants', () => {
  assert.equal(dayNumber(day('1970-01-01')), 0);
  assert.equal(dayNumber(day('2000-03-01')) - dayNumber(day('2000-02-28')), 2);       // leap year
  assert.equal(dayNumber(day('2100-03-01')) - dayNumber(day('2100-02-28')), 1);       // 2100 is not a leap year
  for (const bad of ['1998-02-30', '1998-13-01', '1998-1-1', '', '1998-01-28T00:00:00Z', 'x']) assert.equal(parseCivil(bad), null);
  assert.deepEqual(parseCivil('1998-01-28'), { y: 1998, m: 1, d: 28 });
});
test('todayCivil uses the device calendar day, whatever the UTC date is', () => {
  const late = new Date(2027, 0, 28, 23, 59, 30);             // local 23:59 on 28 Jan, built from local parts
  assert.deepEqual(todayCivil(late), { y: 2027, m: 1, d: 28 });
  const early = new Date(2027, 0, 29, 0, 0, 1);
  assert.deepEqual(todayCivil(early), { y: 2027, m: 1, d: 29 });
});
test('the worked example: 29 years ago today, first concert', () => {
  const r = find([show('van', '1998-01-28')], '2027-01-28', { firstId: 'van' });
  assert.equal(r.recent.length, 1);
  const h = r.recent[0];
  assert.deepEqual([h.years, h.offset, h.first], [29, 0, true]);
  assert.equal(headline(h.years, h.offset, h.on), '29 years ago today, you were there.');
  assert.equal(cardTitle(h.years, h.offset), '29 years ago today.');
  assert.equal(longDate('1998-01-28'), 'January 28, 1998');
});
test('recent window is exactly three days; upcoming is the next thirty', () => {
  const l = [show('a', '2000-06-10')];
  for (const [today, bucket, n] of [['2027-06-10', 'recent', 0], ['2027-06-13', 'recent', -3], ['2027-06-14', 'none', 0], ['2027-05-11', 'upcoming', 30], ['2027-05-10', 'none', 0], ['2027-06-09', 'upcoming', 1]] as const) {
    const r = find(l, today);
    const hits = bucket === 'none' ? [...r.recent, ...r.upcoming] : r[bucket];
    assert.equal(hits.length, bucket === 'none' ? 0 : 1, today);
    if (bucket !== 'none') assert.equal(hits[0].offset, n, today);
  }
});
test('December to January: both directions', () => {
  const a = find([show('nye', '1999-12-31')], '2027-01-02');          // anniversary was 2 days ago, in the previous year
  assert.deepEqual([a.recent[0].years, a.recent[0].offset], [27, -2]);
  const b = find([show('ny', '2000-01-02')], '2026-12-31');           // anniversary is in 2 days, in the next year
  assert.deepEqual([b.upcoming[0].years, b.upcoming[0].offset], [27, 2]);
});
test('29 February is marked on 28 February in common years and on the 29th in leap years', () => {
  assert.deepEqual(anniversaryIn(day('2000-02-29'), 2027), { y: 2027, m: 2, d: 28 });
  assert.deepEqual(anniversaryIn(day('2000-02-29'), 2028), { y: 2028, m: 2, d: 29 });
  assert.equal(find([show('leap', '2000-02-29')], '2027-02-28').recent[0].offset, 0);
  assert.equal(find([show('leap', '2000-02-29')], '2028-02-29').recent[0].years, 28);
  assert.equal(find([show('leap', '2000-02-29')], '2028-02-28').upcoming[0].offset, 1);
});
test('same-year and future concerts have no anniversary', () => {
  assert.equal(find([show('now', '2027-01-20')], '2027-01-28').recent.length, 0);          // 0 years
  assert.equal(find([show('later', '2027-02-10')], '2027-02-01', { firstId: 'x' }).upcoming.length, 0);
  assert.equal(find([show('next-year', '2028-01-28')], '2027-01-28').recent.length, 0);
  assert.equal(find([show('bad', '1998-02-31')], '2027-02-28').recent.length, 0);           // invalid dates are ignored
});
test('several on one day: first concert leads, then older, then id; consecutive nights stay separate', () => {
  const l = [show('c', '2010-07-04'), show('a', '2001-07-04'), show('first', '1998-07-04'), show('night2', '2010-07-05')];
  const r = find(l, '2027-07-04', { firstId: 'first' });
  assert.deepEqual(ids(r.recent), ['first', 'a', 'c']);
  assert.deepEqual(ids(r.upcoming), ['night2']);
  const same = find([show('y', '2005-03-03'), show('x', '2005-03-03')], '2027-03-03');
  assert.deepEqual(ids(same.recent), ['x', 'y']);
});
test('first concert: only the one the person chose; nothing is guessed; a choice that is not in the list marks nobody', () => {
  const l = [show('b', '2005-05-05'), show('c', '2011-05-05'), show('older', '1999-05-05')];
  assert.equal(find(l, '2027-05-05').recent.some((h) => h.first), false);                         // no choice: nobody is "first"
  assert.deepEqual(ids(find(l, '2027-05-05', { firstId: 'b' }).recent.filter((h) => h.first)), ['b']);
  assert.deepEqual(ids(find(l, '2027-05-05', { firstId: 'c' }).recent.filter((h) => h.first)), ['c']);   // may be a later show than others
  assert.equal(find(l, '2027-05-05', { firstId: 'gone' }).recent.some((h) => h.first), false);     // removed show: no sticker
  assert.equal(find(l, '2027-05-05', { firstId: null }).recent.some((h) => h.first), false);
  assert.equal(ids(find(l, '2027-05-05', { firstId: 'c' }).recent)[0], 'c');                       // the chosen one leads
});
test('no history, one show, and hundreds of shows', () => {
  assert.deepEqual(find([], '2027-01-01', { firstId: 'x' }), { recent: [], upcoming: [] });
  assert.equal(find([show('only', '2015-09-09')], '2027-09-09', { firstId: 'only' }).recent[0].first, true);
  const many = Array.from({ length: 600 }, (_, i) => show('s' + String(i).padStart(3, '0'), `${1998 + (i % 29)}-${String(1 + (i % 12)).padStart(2, '0')}-${String(1 + (i % 28)).padStart(2, '0')}`));
  const t0 = Date.now(), r = find(many, '2027-06-15', { firstId: 'x' });
  assert(Date.now() - t0 < 200);
  assert.equal(r.recent.filter((h) => h.first).length <= 1, true);
});
test('the result does not depend on the machine time zone', () => {
  // Same inputs, same answer: nothing in the module reads TZ or the clock.
  const a = JSON.stringify(find([show('x', '1998-01-28')], '2027-01-28', { firstId: 'x' }));
  const prev = process.env.TZ;
  try { process.env.TZ = 'Pacific/Kiritimati'; assert.equal(JSON.stringify(find([show('x', '1998-01-28')], '2027-01-28', { firstId: 'x' })), a); process.env.TZ = 'Pacific/Pago_Pago'; assert.equal(JSON.stringify(find([show('x', '1998-01-28')], '2027-01-28', { firstId: 'x' })), a); }
  finally { if (prev === undefined) delete process.env.TZ; else process.env.TZ = prev; }
});
test('On This Day: same day and month, earlier years, newest first, 29 Feb handled, no future', () => {
  const rows = [show('old', '1998-01-28'), show('new', '2015-01-28'), show('other', '2015-01-29'), show('thisyear', '2027-01-28'), show('future', '2030-01-28')];
  assert.deepEqual(onThisDay(rows, pick, day('2027-01-28')).map((x) => [x.item.id, x.years]), [['new', 12], ['old', 29]]);
  assert.deepEqual(onThisDay([show('leap', '2000-02-29')], pick, day('2027-02-28')).map((x) => x.years), [27]);
  assert.deepEqual(onThisDay([show('leap', '2000-02-29')], pick, day('2027-03-01')), []);
  assert.deepEqual(onThisDay([], pick, day('2027-01-28')), []);
});
test('copy: singular and non-today wording', () => {
  assert.equal(yearsText(1), '1 year');
  assert.equal(headline(1, -2, day('2027-01-26')), '1 year ago on Jan 26, you were there.');
  assert.equal(cardTitle(3, -1), '3 years ago.');
});
import { buildSpec, SIZES } from '../../src/concerts/anniversary/card';
const hit = { years: 29, offset: 0, first: true, show: { publicId: 'van', venue: 'The Vanderbilt', city: 'Plainview', country: 'US', localDate: '1998-01-28', tour: "Backstreet's Back Tour" } };
test('card spec: the worked example, and the name only with permission and approval', () => {
  const s = buildSpec(hit, { name: 'Silvia', approved: true }, false);
  assert.deepEqual([s.title, s.venue, s.place, s.date, s.tour, s.name, s.first], ['29 years ago today.', 'The Vanderbilt', 'Plainview, United States', 'January 28, 1998', "Backstreet's Back Tour", null, true]);
  assert.equal(buildSpec(hit, { name: 'Silvia', approved: true }, true).name, 'Silvia');
  assert.equal(buildSpec(hit, { name: 'Silvia', approved: false }, true).name, null);   // not approved: never printed
  assert.equal(buildSpec(hit, null, true).name, null);
  assert.equal(buildSpec(hit, { name: '  ', approved: true }, true).name, null);
  assert.deepEqual(SIZES, { post: [1080, 1350], story: [1080, 1920] });
});
test('first-concert line works with and without an artist', () => {
  assert.equal(firstLine('Backstreet Boys'), 'Your first Backstreet Boys concert. A night to remember.');
  assert.equal(firstLine(undefined), 'Your first concert. A night to remember.');
});
