// Millennium Lights — Santa's Backstreet Mailroom (Supabase Edge Function "wish")
//
// Receives one Christmas wish and hands it to the database function submit_christmas_wish, which checks
// the dates (with the database clock), one wish per browser per Christmas, a generous per-connection limit,
// duplicates and the same word/link filter as lightsticks. Christmas wishes are not lightsticks: they
// never touch the lights table, counts or milestones.
//
// Same secrets as the "light" function (nothing new to add):
//   ALLOWED_ORIGINS, CONTACT_SALT (or HASH_SALT), TURNSTILE_SECRET (optional)
// SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY are provided by Supabase automatically.
// Deploy: supabase functions deploy wish --no-verify-jwt   (exactly like "light")

import { createClient } from 'npm:@supabase/supabase-js@2';

const env = (k: string) => Deno.env.get(k) ?? '';
const ALLOWED = env('ALLOWED_ORIGINS').split(',').map((s) => s.trim()).filter(Boolean);
const SALT = env('HASH_SALT') || env('CONTACT_SALT');

function corsHeaders(origin: string | null): Record<string, string> {
  return {
    'Access-Control-Allow-Origin': origin && ALLOWED.includes(origin) ? origin : (ALLOWED[0] ?? ''),
    'Access-Control-Allow-Methods': 'POST, OPTIONS',
    'Access-Control-Allow-Headers': 'authorization, apikey, content-type, x-client-info',
    'Vary': 'Origin',
  };
}
const reply = (body: unknown, status: number, h: Record<string, string>) =>
  new Response(JSON.stringify(body), { status, headers: { ...h, 'Content-Type': 'application/json', 'Cache-Control': 'no-store' } });
// Control characters out (line breaks in the message are kept), then trimmed and capped.
const str = (v: unknown, max: number) => String(v ?? '').replace(/[\u0000-\u001F\u007F]/g, ' ').trim().slice(0, max);
const text = (v: unknown, max: number) => String(v ?? '').replace(/\r\n?/g, '\n').replace(/[\u0000-\u0009\u000B-\u001F\u007F]/g, ' ')
  .replace(/\n{3,}/g, '\n\n').trim().slice(0, max);
async function sha256(s: string) {
  const buf = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(s));
  return [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, '0')).join('');
}

// The visitor's IP. Secret IP_SOURCE, set after the Edge diagnostic (docs/DIAGNOSTICO-IP.md):
//   'cloudflare'  cf-connecting-ip, valid IPv4/IPv6, and present in x-forwarded-for when that header exists.
//                 Edge rule, different from the database one: here the gateway rewrites XFF as
//                 "client, client, proxy" (forged values disappear), so cf must appear in it, not be its last value.
//   'xff:-1'      last x-forwarded-for value (only if the diagnostic proves it)
// With IP_SOURCE set, a request without a trusted IP is refused (no shared "unknown" bucket).
// Without IP_SOURCE: previous behaviour (first x-forwarded-for value) until the diagnostic is done.
function validIp(v: string | null | undefined): string | null {
  const s = (v ?? '').trim();
  if (!s || s.length > 45 || /[\s/]/.test(s)) return null;
  if (/^(25[0-5]|2[0-4]\d|1?\d?\d)(\.(25[0-5]|2[0-4]\d|1?\d?\d)){3}$/.test(s)) return s;
  return /^[0-9a-f:.]+$/i.test(s) && s.includes(':') && (s.match(/::/g) ?? []).length <= 1 ? s.toLowerCase() : null;
}
function clientIp(req: Request): string | null {
  const src = Deno.env.get('IP_SOURCE') ?? '';
  const xff = (req.headers.get('x-forwarded-for') ?? '').split(',').map((s) => s.trim()).filter(Boolean);
  if (src === 'cloudflare') {
    const cf = validIp(req.headers.get('cf-connecting-ip'));
    return cf && (xff.length === 0 || xff.some((p) => validIp(p) === cf)) ? cf : null;
  }
  if (src === 'xff:-1') return validIp(xff[xff.length - 1]);
  return xff[0] || 'unknown';   // legacy, until IP_SOURCE is set
}

Deno.serve(async (req) => {
  const origin = req.headers.get('origin');
  const h = corsHeaders(origin);
  if (req.method === 'OPTIONS') return new Response('ok', { headers: h });
  if (req.method !== 'POST') return reply({ ok: false }, 405, h);
  if (!origin || !ALLOWED.includes(origin)) return reply({ ok: false, error: 'origin' }, 403, h);
  if (!SALT) { console.error('missing CONTACT_SALT / HASH_SALT'); return reply({ ok: false, error: 'config' }, 500, h); }

  let b: Record<string, unknown>;
  try { b = await req.json(); } catch { return reply({ ok: false, error: 'invalid' }, 400, h); }

  const year = Number(b.year), device = str(b.device, 64), country = str(b.country, 2), tz = str(b.tz, 64);
  const fanSince = b.fanSince === null || b.fanSince === undefined || b.fanSince === '' ? null : Number(b.fanSince);
  const nickname = str(b.nickname, 40), city = str(b.city, 60), message = text(b.message, 500);
  if (!Number.isInteger(year) || !/^[a-z0-9]{16,64}$/.test(device) || !/^[A-Z]{2}$/.test(country) || !/^[A-Za-z0-9_+\-/]{1,64}$/.test(tz)
      || !nickname || !city || message.length < 2 || (fanSince !== null && !Number.isInteger(fanSince))) {
    return reply({ ok: false, error: 'invalid' }, 400, h);
  }

  const ip = clientIp(req);
  if (!ip) return reply({ ok: false, error: 'ip' }, 400, h);
  if (env('TURNSTILE_SECRET')) {
    const form = new FormData();
    form.append('secret', env('TURNSTILE_SECRET'));
    form.append('response', str(b.turnstile, 2048));
    form.append('remoteip', ip);
    const v = await fetch('https://challenges.cloudflare.com/turnstile/v0/siteverify', { method: 'POST', body: form })
      .then((r) => r.json()).catch(() => ({ success: false }));
    if (!v.success) return reply({ ok: false, error: 'bot_check' }, 400, h);
  }

  const db = createClient(env('SUPABASE_URL'), env('SUPABASE_SERVICE_ROLE_KEY'), { auth: { persistSession: false } });
  const { data, error } = await db.rpc('submit_christmas_wish', {
    p_year: year, p_nickname: nickname, p_city: city, p_country: country, p_message: message, p_fan_since: fanSince,
    p_tz: tz, p_locale: str(b.locale, 35) || null,
    // the same anonymous browser id as lightsticks, hashed with a different prefix (never stored as is)
    p_client_hash: await sha256('wish:' + device + SALT), p_ip_hash: await sha256('ip:' + ip + SALT),
  });
  if (error) {
    const bad = /invalid/.test(error.message || '');
    if (!bad) console.error('submit_christmas_wish failed', error);
    return reply({ ok: false, error: bad ? 'invalid' : 'server' }, bad ? 400 : 500, h);
  }
  return reply({ ok: true, ...(data as Record<string, unknown>) }, 200, h);
});
