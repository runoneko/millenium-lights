// A Very Backstreet Christmas: schedule (visitor's own calendar day), sending wishes and local memory.
// The browser only decides what to *show*; the database re-checks every date with its own clock.
import { CONFIG, XMAS } from '../config';
import { deviceId } from './device';
import { isBrowser, LS } from './util';

/** The visitor's IANA time zone (sent with a wish; the server falls back to the latest zone if it's unknown). */
export function visitorTz(): string {
  try { return Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC'; } catch { return 'UTC'; }
}
/** YYYY-MM-DD in a time zone. */
export function dayIn(tz: string, at = Date.now()): string {
  try { return new Intl.DateTimeFormat('en-CA', { timeZone: tz, year: 'numeric', month: '2-digit', day: '2-digit' }).format(at); }
  catch { return new Date(at).toISOString().slice(0, 10); }
}
/** Preview only (builds with VITE_XMAS_PREVIEW=on): ?xmas=2026-12-25 pretends it's that day. */
export function previewDay(): string | null {
  if (!XMAS.preview || !isBrowser) return null;
  const v = new URLSearchParams(location.search).get('xmas') || '';
  return /^\d{4}-\d{2}-\d{2}$/.test(v) ? v : null;
}
/** Wishes go nowhere and the Mailbag shows samples: preview builds, or a local copy without Supabase. */
export const xmasDemo = () => XMAS.preview || !CONFIG.SUPABASE_URL;

export type XPhase = { day: string; mailroom: boolean; sealed: boolean; festive: boolean; snowy: boolean; after: boolean };
/** What is open right now for this visitor. Before Dec 5 everything is off (and nothing shows). */
export function xmasPhase(at = Date.now()): XPhase {
  const day = previewDay() || dayIn(visitorTz(), at);
  const on = XMAS.enabled;
  const mailroom = on && XMAS.mailroom && day >= XMAS.mailroomOpens && day <= XMAS.submissionsClose;
  return {
    day,
    mailroom,
    sealed: day < XMAS.mailbagOpens,
    festive: on && XMAS.fx && day >= XMAS.mailroomOpens && day <= `${XMAS.year + 1}-01-06`,
    // snow and Santa's North Pole village: from the day the Mailroom opens until Jan 6 (the Mailbag itself still opens on the 25th)
    snowy: on && XMAS.fx && day >= XMAS.mailroomOpens && day <= `${XMAS.year + 1}-01-06`,
    after: day > XMAS.submissionsClose,
  };
}

// ---------- local memory: the draft (never lost on a failed send) and "already sent" ----------
export type WishDraft = { message: string; nickname: string; city: string; country: string; fanSince: string };
const DRAFT = `ml_wish_draft_${XMAS.year}`, SENT = `ml_wish_${XMAS.year}`;
export const loadDraft = (): Partial<WishDraft> => LS.get<Partial<WishDraft>>(DRAFT, {}) || {};
export const saveDraft = (d: WishDraft) => LS.set(DRAFT, d);
export const clearDraft = () => { try { localStorage.removeItem(DRAFT); } catch { /* ignore */ } };
export type Sent = { at: number; moderation: 'approved' | 'pending' };
export const sentWish = (): Sent | null => LS.get<Sent | null>(SENT, null);
const markSent = (moderation: Sent['moderation']) => LS.set(SENT, { at: Date.now(), moderation });

export type SendResult =
  | { ok: true; status: 'received' | 'already_sent'; moderation: 'approved' | 'pending' }
  | { ok: false; error: 'duplicate' | 'rate_limited' | 'not_open' | 'closed' | 'invalid' | 'bot_check' | 'network' };

/** Sends one wish through the "wish" Edge Function. Only a confirmed answer from the server counts as sent. */
export async function sendWish(d: WishDraft, turnstile = ''): Promise<SendResult> {
  const body = {
    year: XMAS.year, device: deviceId(), tz: visitorTz(), locale: isBrowser ? navigator.language || '' : '',
    nickname: d.nickname.trim(), city: d.city.trim(), country: d.country, message: d.message.trim(),
    fanSince: d.fanSince ? Number(d.fanSince) : null, turnstile,
  };
  if (xmasDemo()) {   // preview: nothing leaves this device
    await new Promise((r) => setTimeout(r, 700));
    markSent('approved'); clearDraft();
    return { ok: true, status: 'received', moderation: 'approved' };
  }
  try {
    const r = await fetch(CONFIG.SUPABASE_URL.replace(/\/$/, '') + '/functions/v1/wish', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', apikey: CONFIG.SUPABASE_ANON_KEY, Authorization: 'Bearer ' + CONFIG.SUPABASE_ANON_KEY },
      body: JSON.stringify(body),
    });
    const out = await r.json().catch(() => ({} as any));
    if (r.ok && out.ok && (out.status === 'received' || out.status === 'already_sent')) {
      const moderation = out.moderation === 'approved' ? 'approved' : 'pending';
      markSent(moderation); clearDraft();
      return { ok: true, status: out.status, moderation };
    }
    const e = out.status || out.error;
    if (['duplicate', 'rate_limited', 'not_open', 'closed', 'invalid', 'bot_check'].includes(e)) return { ok: false, error: e };
    return { ok: false, error: 'network' };
  } catch { return { ok: false, error: 'network' }; }
}
