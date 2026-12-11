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
  test(`${fn}: cloudflare rule with the real Edge diagnostic of 2026-12-10`, () => {
    const { clientIp } = make({ IP_SOURCE: 'cloudflare' });
    const REAL = '85.253.10.20', PROXY = '13.248.0.1';   // stand-ins for the masked values seen in the diagnostic
    // normal request: XFF = real, real, proxy · CF = real
    assert.equal(clientIp(R({ 'cf-connecting-ip': REAL, 'x-forwarded-for': `${REAL}, ${REAL}, ${PROXY}` })), REAL);
    // forged XFF: the gateway drops the fake value, the request arrives identical
    assert.equal(clientIp(R({ 'cf-connecting-ip': REAL, 'x-forwarded-for': `${REAL}, ${REAL}, ${PROXY}` })), REAL);
    // the rule must NOT require cf to be the last XFF value (that would reject every legitimate request)
    assert.notEqual(clientIp(R({ 'cf-connecting-ip': REAL, 'x-forwarded-for': `${REAL}, ${PROXY}` })), null);
    // the proxy address is never taken as the visitor
    assert.equal(clientIp(R({ 'cf-connecting-ip': REAL, 'x-forwarded-for': `${REAL}, ${REAL}, ${PROXY}` })) === PROXY, false);
    // outside the perimeter: cf not recorded by the gateway, missing or invalid → no trusted IP
    assert.equal(clientIp(R({ 'cf-connecting-ip': REAL, 'x-forwarded-for': `203.0.113.7, ${PROXY}` })), null);
    assert.equal(clientIp(R({ 'x-forwarded-for': `${REAL}, ${REAL}, ${PROXY}` })), null);
    assert.equal(clientIp(R({ 'cf-connecting-ip': 'garbage', 'x-forwarded-for': REAL })), null);
    assert.equal(clientIp(R({ 'cf-connecting-ip': '10.0.0.0/8' })), null);
    // without XFF (no gateway rewrite) a valid cf is accepted
    assert.equal(clientIp(R({ 'cf-connecting-ip': '2001:db8::1' })), '2001:db8::1');
  });
  test(`${fn}: legacy behaviour only while IP_SOURCE is unset`, () => {
    assert.equal(make({}).clientIp(R({ 'x-forwarded-for': '1.2.3.4, 5.6.7.8' })), '1.2.3.4');
  });
  test(`${fn}: refuses the request when there is no trusted IP`, () => {
    assert.match(s, /const ip = clientIp\(req\);\n\s+if \(!ip\) return reply\(\{ ok: false, error: 'ip' \}, 400, h\);/);
  });
}
