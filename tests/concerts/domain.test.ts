import test from 'node:test';
import assert from 'node:assert/strict';
import {
  validDate,
  dateText,
  safePath,
  HUB,
  validName,
  readPending,
  safeSource,
} from '../../src/concerts/domain';
import { schedule, validate } from '../../scripts/catalog/records';
import { localDatabase } from '../../scripts/catalog/local';
import { providerDate, providerPages } from '../../scripts/catalog/provider';
import fixture from './fixtures/performances.json';
import { detailHTML, lookup } from '../../api/concert-show.js';
import { concertsPage } from '../../scripts/concerts';
import { lines } from '../../src/concerts/Share';
test('calendar round trip, leap years and international date line', () => {
  for (const tz of ['America/Los_Angeles', 'Europe/Tallinn', 'Pacific/Kiritimati']) {
    process.env.TZ = tz;
    assert.match(dateText('2027-01-01'), /January 1, 2027/);
  }
  assert.equal(validDate('2020-02-29'), true);
  for (const d of ['2029-02-29', '2000-2-29', '2001-13-02']) assert.equal(validDate(d), false);
  assert.equal(providerDate('29-02-2020'), '2020-02-29');
  assert.throws(() => providerDate('29-02-2029'));
});
test('auth paths and expiring account-bound action', () => {
  assert(safePath(HUB));
  assert(safePath(HUB + '/show/ml-show-0001'));
  for (const path of [
    '//example.invalid',
    '/',
    'https:%2f%2fother',
    '/concerts-and-events/show/%2e%2e',
    '/concerts-and-events/show/a?next=evil',
  ])
    assert(!safePath(path));
  const p = { id: 'fixture-night-a', intent: 'going', nonce: crypto.randomUUID(), created: 100, actor: 'A' };
  assert(readPending(JSON.stringify(p), p.id, 'A', 105));
  assert(!readPending(JSON.stringify(p), p.id, 'B', 105));
  assert(!readPending(JSON.stringify(p), p.id, 'A', 600101));
});
test('display names preserve accents, optional entered @ and emoji', () => {
  for (const n of ['Silvia', '@silvia', 'Éloïse 🩵']) assert(validName(n));
  for (const n of [' ', 'a'.repeat(41), 'one\u0007two', 'a@example.invalid']) assert(!validName(n));
});
test('guide parity, stable IDs and safe evidence', () => {
  const rows = schedule();
  assert.equal(rows.length, 60);
  assert.equal(new Set(rows.map((r) => r.publicId)).size, 60);
  for (const r of rows) validate(r);
  assert(!safeSource('javascript:alert(1)'));
  assert(!safeSource('https://x:y@example.invalid/'));
});
test('fixture firewall, input schema, ambiguous wall time', () => {
  const f = fixture.records[0] as any;
  assert.throws(() => validate(f), /TEST DATA/);
  for (const r of fixture.records) validate(r as any, true);
  for (const diff of [
    { externalId: 'a/b' },
    { sourceUrl: 'http://local' },
    { localDate: '2029-02-29' },
    { localDate: '2026-10-25', localTime: '03:30' },
  ])
    assert.throws(() => validate({ ...f, ...diff }, true));
  assert.throws(() => validate({ ...schedule()[0], provider: 'setlistfm' }), /permission/);
});
test('local database URL blocks remote hosts and connection overrides', () => {
  for (const u of [
    'postgres://x@remote/concert_test',
    'postgres://127.0.0.1/postgres',
    'postgres://127.0.0.1/concert_test?host=remote',
  ])
    assert.throws(() => localDatabase(u));
  assert.match(localDatabase('postgres://127.0.0.1:5432/concert_test'), /127.0.0.1/);
});
test('provider adapter handles pagination, missing fields, backoff and stable ID', async () => {
  const calls: number[] = [];
  let delay = 0,
    first = true;
  const records = [];
  for await (const list of providerPages(
    async (p) => {
      calls.push(p);
      if (first) {
        first = false;
        return new Response('', { status: 429, headers: { 'Retry-After': '1' } });
      }
      return Response.json({
        setlist: [{ id: 'one', versionId: 'v2', eventDate: '29-02-2020' }],
        itemsPerPage: 1,
        total: 2,
      });
    },
    1,
    3,
    async (ms) => {
      delay += ms;
    }
  ))
    records.push(...list);
  assert.deepEqual(calls, [1, 1, 2]);
  assert.equal(delay, 1000);
  assert.equal(records[0].externalId, 'one');
  assert.equal(records[0].venue, null);
});
test('provider caps retries and fails closed on auth errors and timeouts', async () => {
  for (const status of [401, 403, 503, 0]) {
    let count = 0;
    await assert.rejects(async () => {
      for await (const _ of providerPages(
        async () => {
          count++;
          if (!status) throw Error();
          return new Response('', { status });
        },
        3,
        1,
        async () => {}
      )) {
      }
    });
    assert.equal(count, status === 401 || status === 403 ? 1 : 3);
  }
});
test('detail handler conceals missing/unpublished records and escapes metadata', async () => {
  const env = {
    VITE_CONCERTS_DIARY: 'on',
    VITE_CONCERTS_URL: 'http://127.0.0.1',
    VITE_CONCERTS_ANON_KEY: 'test',
  };
  for (const id of ['bad/../path', 'unknown'])
    assert.equal((await lookup(id, env, async () => Response.json(null))).status, 404);
  assert.equal((await lookup('valid-id', env, async () => new Response('', { status: 503 }))).status, 503);
  const s = {
    ...schedule()[0],
    artist: 'Backstreet Boys',
    venue: 'A <Hall>',
    tour: 'Title </script>',
    publicId: 'valid-id',
  };
  const html = detailHTML(concertsPage(), s);
  assert(html.includes('A &lt;Hall&gt;'));
  assert(!html.includes('Title </script>'));
  const json = JSON.parse(html.match(/<script type="application\/ld\+json">(.+?)<\/script>/s)[1]);
  assert.equal(json.startDate, s.localDate);
});
test('canvas wraps unbroken Unicode labels', () => {
  const ctx = { measureText: (s) => ({ width: Array.from(s).length * 10 }) } as any;
  const rows = lines(ctx, 'Éloïse ' + '🩵'.repeat(40), 90);
  assert(rows.every((r) => Array.from(r).length <= 9));
  assert(rows.join('').includes('Éloïse'));
});

import { sanitizeAnalytics } from '../../src/lib/analytics';
test('Umami before-send removes private data, query, hash, detail ID and referrer', () => {
  const path = { origin: 'https://bsbarmy.com', pathname: HUB + '/show/private-show' };
  const raw = {
    name: 'concert-attendance-saved',
    url: path.pathname + '?code=sensitive',
    referrer: 'https://mail.invalid/#token_hash=sensitive',
    title: 'Private title',
    data: { name: 'Silvia', email: 'bad@example.invalid', q: 'sensitive' },
  };
  const safe = sanitizeAnalytics(raw, path);
  assert.deepEqual(safe, {
    name: 'concert-attendance-saved',
    url: HUB + '/show',
    referrer: '',
    title: 'Millennium Lights | Concerts',
  });
  for (const name of [
    'concerts-opened','concert-search','concert-year-filter','concert-show-viewed','concert-auth-started',
    'concert-attendance-saved','concert-going-saved','concert-attendance-removed','concert-visibility-changed',
    'concert-my-shows-opened','concert-favorite-set','concert-memory-submitted','concert-memory-deleted',
    'concert-share-preview','concert-share-completed','concert-suggestion-sent',
  ]) {
    const event=sanitizeAnalytics({name,data:{unexpected:'synthetic private value'}},path);
    assert.equal(event.name,name);
    assert.equal(event.data,undefined);
  }
  assert.equal(sanitizeAnalytics({ name: 'entered email' }, path), null);
  assert.equal(
    sanitizeAnalytics({ url: '/light/abc123?ref=map' }, { ...path, pathname: '/' }).url,
    '/light?ref=map'
  );
  assert.equal(
    sanitizeAnalytics({ referrer: 'https://auth.invalid/path?otp=private' }, { ...path, pathname: '/about' })
      .referrer,
    ''
  );
});

import { permission, licensedCandidates } from '../../scripts/catalog/rights';
test('licensed adapter verifies written scope and artist before candidate review', async () => {
  const proof = {
    project: 'Millennium Lights',
    provider: 'setlistfm',
    approvedBy: 'Local test operator',
    reference: 'fixture-only',
    artistMbid: crypto.randomUUID(),
    expires: '2199-12-31',
    persistentStorage: true,
  } as const;
  assert.throws(() => permission({ ...proof, persistentStorage: false } as any));
  assert.throws(() => permission({ ...proof, expires: '2000-01-01' }));
  const mock = async (raw: string | URL | Request) =>
    String(raw).includes('/setlists?')
      ? Response.json({
          setlist: [
            {
              id: 'a12345',
              versionId: 'v2',
              eventDate: '29-02-2020',
              venue: { id: 'v1', name: 'Test', city: { name: 'Example', country: { code: 'EE' } } },
              url: 'https://www.setlist.fm/setlist/example',
            },
          ],
          itemsPerPage: 1,
          total: 1,
        })
      : Response.json({ mbid: proof.artistMbid, name: 'Backstreet Boys' });
  const rows = await licensedCandidates(proof, 'synthetic', 1, 1, mock);
  assert.equal(rows[0].externalId, 'a12345');
  assert.equal(rows[0].venueId, 'v1');
  assert.equal(rows[0].published, false);
  await assert.rejects(
    licensedCandidates(proof, 'synthetic', 1, 1, async () => Response.json({ name: 'Other' })),
    /mismatch/
  );
});
