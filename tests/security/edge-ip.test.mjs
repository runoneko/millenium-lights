// Regression test for the IP helper shared by the Edge Functions light, wish and contact.
// Extracts validIp/clientIp from each function (same code in all three) and checks the trust rule.
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import assert from 'node:assert/strict';
const R = (h) => ({ headers: { get: (k) => h[k] ?? null } });
for (const fn of ['light', 'wish', 'contact']) {
  const s = readFileSync(`supabase/functions/${fn}/index.ts`, 'utf8');
  const code = s.slice(s.indexOf('function validIp'), s.indexOf('Deno.serve('))
    .replace(': string | null | undefined', '').replaceAll(': string | null', '').replace('(req: Request)', '(req)');
  const make = (env) => new Function('Deno', code + '; return { validIp, clientIp };')({ env: { get: (k) => env[k] } });
  test(`${fn}: IP validation`, () => {
    const { validIp } = make({});
    assert.equal(validIp('85.253.10.20'), '85.253.10.20');
    assert.equal(validIp('2001:DB8::1'), '2001:db8::1');
    for (const bad of ['999.1.1.1', '10.0.0.0/8', 'example.com', '', ' ', '1.2.3.4 5']) assert.equal(validIp(bad), null, bad);
  });
  test(`${fn}: cloudflare trust rule`, () => {
    const { clientIp } = make({ IP_SOURCE: 'cloudflare' });
    assert.equal(clientIp(R({ 'cf-connecting-ip': '85.253.10.20', 'x-forwarded-for': '85.253.10.20' })), '85.253.10.20');
    assert.equal(clientIp(R({ 'cf-connecting-ip': '85.253.10.20', 'x-forwarded-for': '203.0.113.7, 85.253.10.20' })), '85.253.10.20');
    assert.equal(clientIp(R({ 'cf-connecting-ip': '85.253.10.20', 'x-forwarded-for': '85.253.10.20, 203.0.113.7' })), null);
    assert.equal(clientIp(R({ 'x-forwarded-for': '85.253.10.20' })), null);
    assert.equal(clientIp(R({ 'cf-connecting-ip': 'garbage' })), null);
  });
  test(`${fn}: refuses the request when there is no trusted IP`, () => {
    assert.match(s, /const ip = clientIp\(req\);\n\s+if \(!ip\) return reply\(\{ ok: false, error: 'ip' \}, 400, h\);/);
  });
}
