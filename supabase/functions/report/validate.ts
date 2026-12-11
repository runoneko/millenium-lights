// Pure checks for the `report` Edge Function (no imports, so they can be tested outside Deno).
export const CATEGORIES = ['broken', 'visual', 'concert_info', 'missing_concert', 'venue_info', 'performance', 'suggestion', 'other',
  'correction', 'wrong_date', 'wrong_venue', 'duplicate_concert', 'wrong_status', 'wrong_location', 'duplicate_venue'] as const;
const ENTITY = ['concert', 'venue', 'catalogue', 'light', 'profile'];
const SECTION = ['map', 'i-was-there', 'guide', 'other'];
const EMAIL_RE = /^[^\s@<>()",;:\\]+@[^\s@<>()",;:\\]+\.[^\s@<>()",;:\\]{2,}$/;
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
export const MAX_FILE = 2 * 1024 * 1024;

export const clean = (v: unknown, max: number) =>
  String(v ?? '').replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, '').trim().slice(0, max);
const one = (v: unknown, max: number) => clean(v, max).replace(/[\r\n]+/g, ' ');

// Query parameters that may carry identity or secrets are removed from any route we store.
const KEEP = new Set(['tab', 'venue', 'city', 'country', 'from', 'tour', 'id']);
export function safeRoute(v: unknown): string {
  const s = one(v, 600);
  if (!s.startsWith('/')) return '';
  try {
    const u = new URL(s, 'https://x.invalid');
    const q = new URLSearchParams();
    for (const [k, val] of u.searchParams) if (KEEP.has(k)) q.set(k, val.slice(0, 120));
    return (u.pathname + (q.toString() ? '?' + q : '')).slice(0, 300);
  } catch { return ''; }
}

// Only known, short, flat fields from the browser's diagnostics. Anything else is dropped.
const DIAG: Record<string, number> = { version: 40, browser: 60, os: 60, device: 20, viewport: 20, language: 20, timezone: 60, time: 40, section: 20, page: 60, theme: 20 };
export function safeDiagnostics(v: unknown): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  if (!v || typeof v !== 'object') return out;
  const o = v as Record<string, unknown>;
  for (const [k, max] of Object.entries(DIAG)) if (typeof o[k] === 'string' && o[k]) out[k] = one(o[k], max);
  if (Array.isArray(o.errors)) out.errors = o.errors.slice(-5).map((e) => scrub(one(e, 200))).filter(Boolean);
  return out;
}
// Error messages may contain addresses or tokens: blank out emails, long hex/base64 runs and URL queries.
export function scrub(s: string): string {
  return s.replace(/[^\s@]+@[^\s@]+\.[a-z]{2,}/gi, '[email]')
    .replace(/(https?:\/\/[^\s?#]+)[?#][^\s]*/gi, '$1')
    .replace(/\b(eyJ[\w-]{10,}\.[\w-]+\.[\w-]+|[A-Za-z0-9+/_-]{32,})\b/g, '[redacted]');
}

// A calendar date typed as YYYY-MM-DD (the value of <input type=date>, the same in every locale). Empty = unknown.
export function isoDate(v: unknown): string | null | false {
  const s = String(v ?? '').trim();
  if (!s) return null;
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(s);
  if (!m) return false;
  const d = new Date(Date.UTC(+m[1], +m[2] - 1, +m[3]));
  return d.getUTCFullYear() === +m[1] && d.getUTCMonth() === +m[2] - 1 && d.getUTCDate() === +m[3] && +m[1] >= 1990 && +m[1] <= 2100 ? s : false;
}
export type Report = {
  request_id: string; category: string; description: string; reporter_email: string | null; source_route: string; section: string | null;
  entity_type: string | null; entity_id: string | null; suggested_correction: string | null; source_url: string | null; diagnostic_context: Record<string, unknown>;
};
export function parseReport(f: Record<string, unknown>): Report | string {
  const request_id = one(f.requestId, 40);
  if (!UUID_RE.test(request_id)) return 'invalid';
  const category = one(f.category, 40);
  if (!(CATEGORIES as readonly string[]).includes(category)) return 'invalid';
  const description = clean(f.description, 2000);
  if (description.length < 5) return 'invalid';
  const email = one(f.email, 254);
  if (email && !EMAIL_RE.test(email)) return 'email';
  // Missing concert: structured fields. "Date unknown" sends no date at all; a date is never invented.
  let correction = clean(f.correction, 1000);
  if (category === 'missing_concert' && (f.date !== undefined || f.city !== undefined)) {
    const date = f.dateUnknown === 'on' ? null : isoDate(f.date);
    if (date === false) return 'date';
    if (date === null && f.dateUnknown !== 'on') return 'date';
    const parts = [`Date: ${date ?? 'unknown'}`, ...(['city', 'country', 'venue', 'tour'] as const).map((k) => [k, one(f[k], 120)]).filter(([, v]) => v).map(([k, v]) => `${k[0].toUpperCase()}${k.slice(1)}: ${v}`)];
    if (!one(f.city, 120) && !one(f.venue, 120)) return 'place';
    correction = parts.join(' · ').slice(0, 1000);
  }
  const url = one(f.sourceUrl, 500);
  if (url && !/^https?:\/\/[^\s]+$/i.test(url)) return 'url';
  const entityType = one(f.entityType, 20);
  if (entityType && !ENTITY.includes(entityType)) return 'invalid';
  const section = one(f.section, 20);
  let diag: unknown = {};
  try { diag = typeof f.diagnostics === 'string' ? JSON.parse(f.diagnostics.slice(0, 6000)) : f.diagnostics; } catch { diag = {}; }
  return {
    request_id: request_id.toLowerCase(), category, description, reporter_email: email || null,
    source_route: safeRoute(f.route), section: SECTION.includes(section) ? section : null,
    entity_type: entityType || null, entity_id: entityType ? one(f.entityId, 200) || null : null,
    suggested_correction: correction || null, source_url: url || null, diagnostic_context: safeDiagnostics(diag),
  };
}
// Spam: honeypot filled, sent too fast, or too many links in the text.
export function looksLikeSpam(f: Record<string, unknown>, description: string): boolean {
  const elapsed = Number(f.elapsed);
  return !!clean(f.website, 200) || !(elapsed >= 2500) || (description.match(/https?:\/\/|www\./gi) ?? []).length > 3;
}
// The real file type, from its first bytes (the browser's declared type is not trusted).
export function imageType(b: Uint8Array): 'png' | 'jpg' | 'webp' | null {
  if (b.length >= 8 && b[0] === 0x89 && b[1] === 0x50 && b[2] === 0x4e && b[3] === 0x47 && b[4] === 0x0d && b[5] === 0x0a && b[6] === 0x1a && b[7] === 0x0a) return 'png';
  if (b.length >= 3 && b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff) return 'jpg';
  if (b.length >= 12 && String.fromCharCode(...b.slice(0, 4)) === 'RIFF' && String.fromCharCode(...b.slice(8, 12)) === 'WEBP') return 'webp';
  return null;
}
export const LABEL: Record<string, string> = {
  broken: "Something isn't working", visual: 'Visual or display issue', concert_info: 'Incorrect concert information', missing_concert: 'Missing concert',
  venue_info: 'Incorrect venue information', performance: 'Performance issue', suggestion: 'Feature suggestion', other: 'Other',
  correction: 'Suggested correction', wrong_date: 'Incorrect date', wrong_venue: 'Incorrect venue', duplicate_concert: 'Duplicate concert',
  wrong_status: 'Incorrect concert status', wrong_location: 'Incorrect location', duplicate_venue: 'Duplicate venue',
};
