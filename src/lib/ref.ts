// Top Sharers: remembers which fan's shared link brought this visitor here, so that if they light their own
// lightstick within 7 days, the fan who shared it gets the credit ("Because of you, N more lights are shining").
//
// Rules (the server checks the rest: that the light exists and is published, and that it isn't the same device):
//   • only a visit that STARTS on /light/<id> from outside the site counts — a link opened from WhatsApp
//     (no referrer), Instagram, Facebook… Moving around the map (which also changes the address) never does.
//   • a reload or a back/forward doesn't count again. A new arrival from an external link always does, even in
//     a tab that was already open (no per-tab flag that could swallow a legitimate referral).
//   • first link wins for 7 days; after that a new shared link can take its place.
//   • nothing is captured on a device that already lit a lightstick (it can't light another one anyway).
// Stored only on this device; sent once, with the lightstick, and then forgotten.
import { LS } from './util';

const KEY = 'ml_ref', DAYS = 7;
type Ref = { id: string; at: number };

function external(): boolean {
  const r = document.referrer;
  if (!r) return true;   // WhatsApp, Telegram, typed or pasted links, many in-app browsers
  try { return new URL(r).hostname.replace(/^www\./, '') !== location.hostname.replace(/^www\./, ''); } catch { return true; }
}
function navType(): string {
  try { return (performance.getEntriesByType('navigation')[0] as PerformanceNavigationTiming)?.type || 'navigate'; } catch { return 'navigate'; }
}

/** Call once at start-up, before the address bar changes, with the light id from the URL (or null). */
export function captureRef(id: string | null, alreadyLit: boolean) {
  // 'navigate' = a real arrival (link, typed or pasted address); 'reload' / 'back_forward' are not.
  // Moving around the map never reaches here: it changes the address without loading the page.
  if (!id || alreadyLit || !external() || navType() !== 'navigate') return;
  if (current()) return;   // first link wins while it's still valid
  LS.set(KEY, { id, at: Date.now() } as Ref);
}

/** The referral to send with a new lightstick, if any (and still within 7 days). */
export function current(): string {
  const r = LS.get<Ref | null>(KEY, null);
  if (!r || !/^[a-z0-9]{6,16}$/.test(String(r.id)) || !(Date.now() - +r.at < DAYS * 86400e3)) return '';
  return r.id;
}

export function clearRef() { try { localStorage.removeItem(KEY); } catch { /* ignore */ } }
