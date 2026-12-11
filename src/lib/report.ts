// Issue reports: privacy-conscious diagnostics and the request to the `report` Edge Function.
import { CONFIG } from '../config';
import { recentErrors } from './errors';
declare const __APP_VERSION__: string;

const KEEP = ['tab', 'venue', 'city', 'country', 'from', 'tour', 'id'];
/** Current path with only harmless query parameters (never profile ids, codes or tokens). */
export function safeRoute(): string {
  const q = new URLSearchParams();
  for (const [k, v] of new URLSearchParams(location.search)) if (KEEP.includes(k)) q.set(k, v.slice(0, 120));
  return location.pathname + (q.toString() ? '?' + q : '');
}
function browserAndOs(ua: string) {
  const b = /Edg\/(\d+)/.exec(ua) ? 'Edge ' + RegExp.$1 : /SamsungBrowser\/(\d+)/.exec(ua) ? 'Samsung Internet ' + RegExp.$1
    : /Firefox\/(\d+)/.exec(ua) ? 'Firefox ' + RegExp.$1 : /CriOS\/(\d+)|Chrome\/(\d+)/.exec(ua) ? 'Chrome ' + (RegExp.$1 || RegExp.$2)
    : /Version\/(\d+).*Safari/.exec(ua) ? 'Safari ' + RegExp.$1 : 'Other';
  const o = /Android (\d+)/.exec(ua) ? 'Android ' + RegExp.$1 : /(iPhone|iPad).*OS (\d+)/.exec(ua) ? 'iOS ' + RegExp.$2
    : /Mac OS X/.test(ua) ? 'macOS' : /Windows/.test(ua) ? 'Windows' : /Linux/.test(ua) ? 'Linux' : 'Other';
  return { browser: b, os: o };
}
export const section = () => (document.getElementById('diary') ? 'i-was-there' : location.pathname.startsWith('/concerts-and-events') ? 'guide' : 'map');
export function diagnostics() {
  const w = innerWidth;
  return {
    version: typeof __APP_VERSION__ === 'string' ? __APP_VERSION__ : 'dev',
    ...browserAndOs(navigator.userAgent),
    device: matchMedia('(pointer: coarse)').matches ? (w < 760 ? 'phone' : 'tablet') : 'desktop',
    viewport: `${w}×${innerHeight}`,
    language: navigator.language || '',
    timezone: Intl.DateTimeFormat().resolvedOptions().timeZone || '',
    time: new Date().toISOString(),
    section: section(),
    page: safeRoute().slice(0, 60),
    errors: recentErrors(),
  };
}
export type ReportResult = { ok: true; reference: string; attached: boolean } | { ok: false; error: string };
export async function sendReport(body: FormData, token?: string | null): Promise<ReportResult> {
  const endpoint = import.meta.env.VITE_CONCERTS_URL || CONFIG.SUPABASE_URL;
  const key = import.meta.env.VITE_CONCERTS_ANON_KEY || CONFIG.SUPABASE_ANON_KEY;
  if (!endpoint || !key) return { ok: false, error: 'config' };
  try {
    const res = await fetch(endpoint.replace(/\/$/, '') + '/functions/v1/report', {
      method: 'POST', body, signal: AbortSignal.timeout(20000), referrerPolicy: 'no-referrer',
      headers: { apikey: key, Authorization: 'Bearer ' + (token || key) },
    });
    const out = await res.json().catch(() => ({}));
    return res.ok && out.ok ? out : { ok: false, error: out.error || (res.status === 429 ? 'rate' : 'server') };
  } catch { return { ok: false, error: 'network' }; }
}
