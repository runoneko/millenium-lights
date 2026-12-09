// Privacy-friendly visit stats with Umami (no cookies, no personal data).
// Turned on only when VITE_UMAMI_WEBSITE_ID is set (Vercel → Settings → Environment Variables).
// Nothing personal is ever sent: no names, messages, cities or lightstick IDs.
import { CONFIG } from '../config';

declare global { interface Window { umami?: { track: (...a: any[]) => void } } }

const queue: [string, Record<string, string | number> | undefined][] = [];
let started = false;
const concertEvents = new Set(['concerts-opened','concert-search','concert-year-filter','concert-show-viewed','concert-auth-started','concert-attendance-saved','concert-going-saved','concert-attendance-removed','concert-visibility-changed','concert-my-shows-opened','concert-favorite-set','concert-memory-submitted','concert-memory-deleted','concert-share-preview','concert-share-completed','concert-suggestion-sent']);

export function sanitizeAnalytics(payload: any, page: Pick<Location,'origin'|'pathname'>) {
  if (!payload) return payload;
  const concert = (page.pathname.startsWith('/concerts-and-events') || page.pathname === '/i-was-there');
  for (const field of ['url', 'referrer']) {
    if (typeof payload[field] !== 'string' || !payload[field]) continue;
    try {
      const url = new URL(payload[field], page.origin);
      if (concert || url.pathname === '/i-was-there' || url.pathname.startsWith('/concerts-and-events')) {
        payload[field] = field === 'referrer' ? '' : url.pathname.replace(/^\/concerts-and-events\/show\/.*$/, '/concerts-and-events/show');
      } else if (/(?:access_token|refresh_token|token_hash|code|otp|email|error_description)=/i.test(url.search + url.hash)) {
        payload[field] = field === 'referrer' ? '' : url.pathname;
      }
      if (field === 'url') payload.url = payload.url.replace(/^\/light\/[^/?#]+/i, '/light');
    } catch { payload[field] = ''; }
  }
  if (concert) {
    payload.title = 'Millennium Lights | Concerts';
    if (payload.name && !concertEvents.has(payload.name)) return null;
    delete payload.data;
  }
  return payload;
}

/** Adds the Umami script once, only on the live site. */
export function startAnalytics() {
  if (started || typeof document === 'undefined' || location.hostname !== 'bsbarmy.com' || !CONFIG.UMAMI_WEBSITE_ID) return;
  started = true;
  const s = document.createElement('script');
  s.defer = true;
  s.src = CONFIG.UMAMI_SRC;
  s.dataset.websiteId = CONFIG.UMAMI_WEBSITE_ID;
  s.dataset.domains = 'bsbarmy.com';          // previews and localhost are never counted
  s.dataset.beforeSend = 'mlBeforeSend';      // groups /light/<id> into one page
  (window as any).mlBeforeSend = (_type: string, payload: any) => sanitizeAnalytics(payload, location);
  s.onload = () => { while (queue.length) { const [n, d] = queue.shift()!; try { window.umami?.track(n, d); } catch { /* ignore */ } } };
  document.head.appendChild(s);
}

/** Records an event such as "lightstick-lit". Safe to call before the script loads, or with analytics off. */
export function track(name: string, data?: Record<string, string | number>) {
  if (!CONFIG.UMAMI_WEBSITE_ID || typeof window === 'undefined') return;
  try { if (window.umami) window.umami.track(name, data); else if (queue.length < 30) queue.push([name, data]); } catch { /* ignore */ }
}
