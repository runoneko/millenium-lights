import test from 'node:test';
import assert from 'node:assert/strict';
import { isoDate, imageType, looksLikeSpam, parseReport, safeDiagnostics, safeRoute, scrub } from '../../supabase/functions/report/validate.ts';

const base = { requestId: '0b6c4f4a-1c2d-4e5f-8a9b-0c1d2e3f4a5b', category: 'visual', description: 'Ticket overlaps the menu', elapsed: '5000' };
test('valid report is normalised', () => {
  const r = parseReport({ ...base, email: 'fan@example.com', route: '/i-was-there?tab=browse&profile=abc&code=secret', section: 'i-was-there' });
  assert.equal(typeof r, 'object');
  if (typeof r === 'string') return;
  assert.equal(r.source_route, '/i-was-there?tab=browse');
  assert.equal(r.reporter_email, 'fan@example.com');
});
test('invalid payloads are refused', () => {
  assert.equal(parseReport({ ...base, category: 'drop table' }), 'invalid');
  assert.equal(parseReport({ ...base, description: 'hi' }), 'invalid');
  assert.equal(parseReport({ ...base, requestId: 'x' }), 'invalid');
  assert.equal(parseReport({ ...base, email: 'not-an-email' }), 'email');
  assert.equal(parseReport({ ...base, sourceUrl: 'javascript:alert(1)' }), 'url');
  assert.equal(parseReport({ ...base, entityType: 'users' }), 'invalid');
});
test('routes keep only safe parameters', () => {
  assert.equal(safeRoute('https://evil.example/x'), '');
  assert.equal(safeRoute('/i-was-there?venue=The%20O2&access_token=abc'), '/i-was-there?venue=The+O2');
});
test('diagnostics keep known fields and scrub errors', () => {
  const d = safeDiagnostics({ browser: 'Chrome 131', cookie: 'sid=1', localStorage: { a: 1 }, errors: ['fail for me@x.com at https://a.b/c?token=1', 'x'.repeat(500)] });
  assert.deepEqual(Object.keys(d).sort(), ['browser', 'errors']);
  assert.ok(!String(d.errors).includes('me@x.com') && !String(d.errors).includes('token=1'));
  assert.equal(scrub('Bearer eyJhbGciOiJIUzI1NiJ9.eyJzdWIiOiIxIn0.abcdefghijk'), 'Bearer [redacted]');
});
test('spam signals', () => {
  assert.equal(looksLikeSpam({ ...base }, base.description), false);
  assert.equal(looksLikeSpam({ ...base, website: 'x' }, base.description), true);
  assert.equal(looksLikeSpam({ ...base, elapsed: '200' }, base.description), true);
  assert.equal(looksLikeSpam(base, 'http://a http://b http://c http://d'), true);
});
test('real file types only', () => {
  assert.equal(imageType(new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])), 'png');
  assert.equal(imageType(new Uint8Array([0xff, 0xd8, 0xff, 0xe0])), 'jpg');
  assert.equal(imageType(new TextEncoder().encode('RIFF\0\0\0\0WEBPVP8 ')), 'webp');
  assert.equal(imageType(new TextEncoder().encode('<svg onload=alert(1)>')), null);
  assert.equal(imageType(new TextEncoder().encode('%PDF-1.7')), null);
});

test('missing concert dates: ISO only, unknown means no date, never invented', () => {
  const m = { ...base, category: 'missing_concert', description: 'Show in Caracas', city: 'Caracas', venue: 'Poliedro de Caracas' };
  const known = parseReport({ ...m, date: '2001-05-12' });
  assert.ok(typeof known === 'object' && known.suggested_correction?.startsWith('Date: 2001-05-12 · City: Caracas'));
  const unknown = parseReport({ ...m, date: '2001-05-12', dateUnknown: 'on' });
  assert.ok(typeof unknown === 'object' && unknown.suggested_correction?.startsWith('Date: unknown'));
  assert.equal(parseReport({ ...m, date: '12-05-2001' }), 'date');
  assert.equal(parseReport({ ...m, date: '' }), 'date');
  assert.equal(parseReport({ ...m, date: '2001-02-30' }), 'date');
  assert.equal(parseReport({ ...m, date: '2001-05-12', city: '', venue: '' }), 'place');
  assert.equal(isoDate('2001-05-12'), '2001-05-12');
  assert.equal(isoDate('05/12/2001'), false);
});
