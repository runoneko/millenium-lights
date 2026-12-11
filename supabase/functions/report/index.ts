// Millennium Lights — Report an issue (Supabase Edge Function)
//
// Receives bug reports, catalogue corrections and suggestions as multipart form data, with an optional screenshot.
// Saves them through public.issue_report_create (service role only) and the private bucket "issue-reports".
// Never changes catalogue data. Notifications are best effort: a failed e-mail or Telegram message never fails a report.
//
// Secrets (reused from `contact`): ALLOWED_ORIGINS, CONTACT_SALT, TURNSTILE_SECRET (recommended), IP_SOURCE,
//   RESEND_API_KEY + CONTACT_FROM + CONTACT_TO   (optional: e-mail notice to the team)
// Optional, off until set: TELEGRAM_BOT_TOKEN + TELEGRAM_CHAT_ID, REPORTS_ADMIN_URL (link in notices).
// SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY are provided by Supabase.
import { createClient } from 'npm:@supabase/supabase-js@2';
import { imageType, LABEL, looksLikeSpam, MAX_FILE, parseReport } from './validate.ts';

const env = (k: string) => Deno.env.get(k) ?? '';
const ALLOWED = env('ALLOWED_ORIGINS').split(',').map((s) => s.trim()).filter(Boolean);
const cors = (origin: string | null): Record<string, string> => ({
  'Access-Control-Allow-Origin': origin && ALLOWED.includes(origin) ? origin : (ALLOWED[0] ?? ''),
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
  'Access-Control-Allow-Headers': 'authorization, apikey, content-type, x-client-info',
  'Vary': 'Origin',
});
const reply = (body: unknown, status: number, h: Record<string, string>) =>
  new Response(JSON.stringify(body), { status, headers: { ...h, 'Content-Type': 'application/json' } });

async function sha256(s: string) {
  const buf = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(s));
  return [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, '0')).join('');
}
// Same IP rules as `contact` (docs/DIAGNOSTICO-IP.md).
function validIp(v: string | null | undefined): string | null {
  const s = (v ?? '').trim();
  if (!s || s.length > 45 || /[\s/]/.test(s)) return null;
  if (/^(25[0-5]|2[0-4]\d|1?\d?\d)(\.(25[0-5]|2[0-4]\d|1?\d?\d)){3}$/.test(s)) return s;
  return /^[0-9a-f:.]+$/i.test(s) && s.includes(':') && (s.match(/::/g) ?? []).length <= 1 ? s.toLowerCase() : null;
}
function clientIp(req: Request): string | null {
  const src = env('IP_SOURCE');
  const xff = (req.headers.get('x-forwarded-for') ?? '').split(',').map((s) => s.trim()).filter(Boolean);
  if (src === 'cloudflare') {
    const cf = validIp(req.headers.get('cf-connecting-ip'));
    return cf && (xff.length === 0 || xff.some((p) => validIp(p) === cf)) ? cf : null;
  }
  if (src === 'xff:-1') return validIp(xff[xff.length - 1]);
  return validIp(xff[0]);
}
// A signed-in (or guest) diary session, if the browser sent one. Anything else is simply anonymous.
async function reporter(db: any, req: Request): Promise<string | null> {
  const token = (req.headers.get('authorization') ?? '').replace(/^Bearer\s+/i, '');
  try { if (!JSON.parse(atob(token.split('.')[1].replace(/-/g, '+').replace(/_/g, '/'))).sub) return null; } catch { return null; }
  const { data } = await db.auth.getUser(token).catch(() => ({ data: { user: null } }));
  return data?.user?.id ?? null;
}
const later = (p: Promise<unknown>) => {
  const w = (globalThis as any).EdgeRuntime?.waitUntil;
  if (w) w.call((globalThis as any).EdgeRuntime, p.catch((e) => console.error('background', e))); else p.catch((e) => console.error('background', e));
};

async function notify(ref: string, r: { category: string; section: string | null; source_route: string; description: string; diagnostic_context: Record<string, unknown>; entity_type: string | null; entity_id: string | null }) {
  // No reporter e-mail, screenshot or full diagnostics here: only what the team needs to open the report.
  const d = r.diagnostic_context;
  const lines = [`🐛 NEW MILLENNIUM LIGHTS REPORT`, ``, `Reference: ${ref}`, `Category: ${LABEL[r.category] ?? r.category}`,
    `Section: ${r.section ?? '-'}`, `Page: ${r.source_route || '-'}`, `Device: ${[d.os, d.browser].filter(Boolean).join(' / ') || '-'}`,
    ...(r.entity_type ? [`About: ${r.entity_type} ${r.entity_id ?? ''}`] : []), ``, `Description:`, r.description.slice(0, 500),
    ...(env('REPORTS_ADMIN_URL') ? [``, `Open: ${env('REPORTS_ADMIN_URL')}`] : [])];
  const text = lines.join('\n');
  const jobs: Promise<unknown>[] = [];
  if (env('TELEGRAM_BOT_TOKEN') && env('TELEGRAM_CHAT_ID'))
    jobs.push(fetch(`https://api.telegram.org/bot${env('TELEGRAM_BOT_TOKEN')}/sendMessage`, { method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ chat_id: env('TELEGRAM_CHAT_ID'), text, disable_web_page_preview: true }), signal: AbortSignal.timeout(5000) }));
  if (env('RESEND_API_KEY') && env('CONTACT_FROM') && env('CONTACT_TO'))
    jobs.push(fetch('https://api.resend.com/emails', { method: 'POST', headers: { Authorization: `Bearer ${env('RESEND_API_KEY')}`, 'Content-Type': 'application/json', 'Idempotency-Key': 'report/' + ref },
      body: JSON.stringify({ from: env('CONTACT_FROM'), to: [env('CONTACT_TO')], subject: `Millennium Lights report ${ref}: ${LABEL[r.category] ?? r.category}`, text }), signal: AbortSignal.timeout(5000) }));
  await Promise.allSettled(jobs);
}

async function purge(db: any) {
  const { data, error } = await db.rpc('issue_report_purge');
  if (error) throw error;
  const paths = (data as string[] | null)?.filter(Boolean) ?? [];
  if (paths.length) await db.storage.from('issue-reports').remove(paths);
}

// One line per request, JSON, no personal data: request id, outcome, HTTP status and the stage that decided it.
const log = (rid: string, stage: string, status: number, extra: Record<string, unknown> = {}) =>
  console.log(JSON.stringify({ fn: 'report', rid, stage, status, ...extra }));

Deno.serve(async (req) => {
  const origin = req.headers.get('origin');
  const h = cors(origin);
  const rid = crypto.randomUUID().slice(0, 8);
  // Any unexpected crash still answers with CORS headers, so browsers show our message instead of "Load failed".
  try { return await handle(req, origin, h, rid); }
  catch (e) { log(rid, 'crash', 500, { error: String((e as Error)?.message ?? e).slice(0, 120) }); return reply({ ok: false, error: 'server' }, 500, h); }
});

async function handle(req: Request, origin: string | null, h: Record<string, string>, rid: string): Promise<Response> {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: h });
  if (req.method !== 'POST') return reply({ ok: false }, 405, h);
  if (!origin || !ALLOWED.includes(origin)) { log(rid, 'origin', 403); return reply({ ok: false, error: 'origin' }, 403, h); }
  if (!env('CONTACT_SALT')) { console.error('missing secret CONTACT_SALT'); return reply({ ok: false, error: 'config' }, 500, h); }
  if (Number(req.headers.get('content-length') ?? 0) > MAX_FILE + 64 * 1024) return reply({ ok: false, error: 'size' }, 413, h);

  let form: FormData;
  try { form = await req.formData(); } catch { return reply({ ok: false, error: 'invalid' }, 400, h); }
  const fields: Record<string, unknown> = {};
  for (const [k, v] of form) if (typeof v === 'string') fields[k] = v;
  const r = parseReport(fields);
  if (typeof r === 'string') { log(rid, 'validate', 400, { reason: r }); return reply({ ok: false, error: r }, 400, h); }
  if (looksLikeSpam(fields, r.description)) { log(rid, 'spam', 400); return reply({ ok: false, error: 'spam' }, 400, h); }

  const ip = clientIp(req);
  if (!ip) { log(rid, 'ip', 400); return reply({ ok: false, error: 'ip' }, 400, h); }
  if (env('TURNSTILE_SECRET')) {
    const v = new FormData();
    v.append('secret', env('TURNSTILE_SECRET')); v.append('response', String(fields.turnstile ?? '').slice(0, 2048)); v.append('remoteip', ip);
    const ok = await fetch('https://challenges.cloudflare.com/turnstile/v0/siteverify', { method: 'POST', body: v, signal: AbortSignal.timeout(8000) })
      .then((x) => x.json()).then((x) => !!x.success).catch(() => false);
    if (!ok) { log(rid, 'turnstile', 400); return reply({ ok: false, error: 'spam' }, 400, h); }
  }

  // Screenshot: size and real type checked before anything is stored.
  const file = form.get('screenshot');
  let bytes: Uint8Array | null = null, ext = '';
  if (file instanceof File && file.size > 0) {
    if (file.size > MAX_FILE) { log(rid, 'file', 413); return reply({ ok: false, error: 'size' }, 413, h); }
    bytes = new Uint8Array(await file.arrayBuffer());
    const t = imageType(bytes);
    if (!t) { log(rid, 'file', 400, { reason: 'type' }); return reply({ ok: false, error: 'filetype' }, 400, h); }
    ext = t;
  }

  const db = createClient(env('SUPABASE_URL'), env('SUPABASE_SERVICE_ROLE_KEY'), { auth: { persistSession: false } });
  const path = bytes ? `${new Date().toISOString().slice(0, 7).replace('-', '/')}/${crypto.randomUUID()}.${ext}` : '';
  const { data, error } = await db.rpc('issue_report_create', { p: {
    ...r, ip_hash: await sha256(ip + env('CONTACT_SALT')), attachment_path: path, reporter_user_id: await reporter(db, req) } });
  if (error) {
    if (/RATE_LIMITED|ATTACHMENT_LIMIT/.test(error.message)) { log(rid, 'rate', 429); return reply({ ok: false, error: 'rate' }, 429, h); }
    log(rid, 'insert', 500, { error: error.message.slice(0, 120) });
    return reply({ ok: false, error: 'server' }, 500, h);
  }
  const saved = data as { id: string; reference: string; repeat: boolean; notify: boolean };

  let attached = !!bytes;
  if (bytes && !saved.repeat) {
    const types = { png: 'image/png', jpg: 'image/jpeg', webp: 'image/webp' } as const;
    const up = await db.storage.from('issue-reports').upload(path, bytes, { contentType: types[ext as keyof typeof types], upsert: false });
    if (up.error) { attached = false; log(rid, 'upload', 200, { error: up.error.message.slice(0, 120) }); await db.rpc('issue_report_drop_attachment', { p_id: saved.id }); }
  }
  if (saved.notify) later(notify(saved.reference, r));
  if (Math.random() < 0.02) later(purge(db));
  log(rid, 'saved', 200, { ref: saved.reference, category: r.category, repeat: saved.repeat, attached });
  return reply({ ok: true, reference: saved.reference, attached }, 200, h);
}
