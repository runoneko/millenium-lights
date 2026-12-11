import test from 'node:test';
import assert from 'node:assert/strict';
import { byMode, count, fold, matches } from '../../src/concerts/facets';

const show = (id: string, localDate: string, country: string, city: string, tour: string | null, venue = 'Arena') =>
  ({ publicId: id, localDate, country, city, tour, venue, status: 'completed', label: null }) as any;
const rows = [
  show('a', '2022-06-07', 'GB', 'London', 'DNA World Tour', 'The O2 Arena'),
  show('b', '2019-03-15', 'ES', 'Madrid', 'DNA World Tour', 'WiZink Center'),
  show('c', '2019-11-16', 'ES', 'San Sebastián', 'Larger Than Life', 'Velódromo de Anoeta'),
  show('d', '2000-04-02', 'US', 'Chicago', null),
];
const none = { query: '', year: '', country: '', tour: '' };

test('only countries, tours and years that have a show are offered', () => {
  assert.deepEqual([...count(rows, none, 'country', s => s.country).keys()].sort(), ['ES', 'GB', 'US']);
  assert.deepEqual([...count(rows, none, 'tour', s => s.tour || null).keys()].sort(), ['DNA World Tour', 'Larger Than Life']);
  assert.equal(count(rows, none, 'year', s => s.localDate.slice(0, 4)).get('2019'), 2);
});
test('counts keep the other filters, so a choice never leads to an empty list', () => {
  const f = { ...none, tour: 'DNA World Tour' };
  assert.deepEqual([...count(rows, f, 'country', s => s.country).entries()].sort(), [['ES', 1], ['GB', 1]]);
  assert.equal(rows.filter(s => matches(s, { ...f, country: 'ES' })).length, 1);
});
test('search ignores case and accents and needs every word', () => {
  assert.equal(fold('Velódromo'), 'velodromo');
  assert.deepEqual(rows.filter(s => matches(s, { ...none, query: 'SAN sebastian' })).map(s => s.publicId), ['c']);
  assert.deepEqual(rows.filter(s => matches(s, { ...none, query: 'madrid larger' })).map(s => s.publicId), []);
  assert.deepEqual(rows.filter(s => matches(s, { ...none, query: 'spain' })).map(s => s.publicId).sort(), ['b', 'c']);
});
test('past shows newest first, upcoming soonest first', () => {
  assert.deepEqual([...rows].sort(byMode(false)).map(s => s.publicId), ['a', 'c', 'b', 'd']);
  assert.deepEqual([...rows].sort(byMode(true)).map(s => s.publicId), ['d', 'b', 'c', 'a']);
});
