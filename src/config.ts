// Public settings. Set them as environment variables in Vercel (or a local .env file):
//   VITE_SANTA (off = no Christmas sleigh), VITE_PIANO (off = no hidden piano), VITE_MAP_PROVIDER (mapbox | maplibre), VITE_MAPBOX_TOKEN (Mapbox only), VITE_SUPABASE_URL, VITE_SUPABASE_ANON_KEY, VITE_TURNSTILE_SITE_KEY (optional), VITE_UMAMI_WEBSITE_ID (optional)
// In the browser Vite provides import.meta.env. The prerender script runs under Node (tsx), where it is missing:
// read the same VITE_* variables from process.env there, so the prerendered HTML matches what the browser hydrates.
const nodeEnv: Record<string, string | undefined> = (globalThis as any).process?.env || {};
const env: Record<string, string | undefined> = ((import.meta as any).env
  || Object.fromEntries(Object.entries(nodeEnv).filter(([k]) => k.startsWith('VITE_')))) as any;   // public VITE_* only

export const DIARY = env.VITE_CONCERTS_DIARY === 'on';
export const FAN_IDENTITY = DIARY && env.VITE_FAN_IDENTITY === 'on';
// Sign-in methods (each needs its own Supabase setting, see docs/AUTH-METHODS.md). Google and password are opt-in;
// the email link stays on unless VITE_AUTH_MAGIC_LINK=off (turn it off while the email provider is not ready).
export const AUTH_GOOGLE = FAN_IDENTITY && env.VITE_AUTH_GOOGLE === 'on';
export const AUTH_PASSWORD = FAN_IDENTITY && env.VITE_AUTH_PASSWORD === 'on';
export const AUTH_MAGIC_LINK = !FAN_IDENTITY || env.VITE_AUTH_MAGIC_LINK !== 'off';
export const CONFIG = {
  MAPBOX_TOKEN: env.VITE_MAPBOX_TOKEN || '',            // public token (pk.…), restricted to your domains in Mapbox
  SUPABASE_URL: env.VITE_SUPABASE_URL || '',            // empty = this-device preview mode
  SUPABASE_ANON_KEY: env.VITE_SUPABASE_ANON_KEY || '',
  TURNSTILE_SITE_KEY: env.VITE_TURNSTILE_SITE_KEY || '', // optional, pairs with TURNSTILE_SECRET on the server
  UMAMI_WEBSITE_ID: env.VITE_UMAMI_WEBSITE_ID || '',     // optional visit stats (Umami Cloud); empty = off
  UMAMI_SRC: env.VITE_UMAMI_SRC || 'https://cloud.umami.is/script.js',
  // Map engine: 'mapbox' (default) or 'maplibre' (free OpenFreeMap tiles, no token needed)
  MAP_PROVIDER: (env.VITE_MAP_PROVIDER || 'mapbox').toLowerCase(),
  MAP_STYLE_URL: env.VITE_MAP_STYLE_URL || 'https://tiles.openfreemap.org/styles/dark',
  SITE: 'https://bsbarmy.com/',                          // canonical address used in share links
};
// Official Millennium Lights social accounts (shown in About and after lighting; also listed for search engines).
export const SOCIAL = [
  { name: 'Facebook', url: 'https://www.facebook.com/bsbmillenniumlights' },
  { name: 'Instagram', url: 'https://www.instagram.com/millenniumlights' },
  { name: 'TikTok', url: 'https://www.tiktok.com/@millenniumlights' },
] as const;
export const AUTO_APPROVE = true;   // preview mode only; with Supabase the server decides
export const GOAL = 1_000_000;
export const BLUE = '#62BCFF', WHITE = '#F5FAFF';
export const HOME_TITLE = 'Millennium Lights | Backstreet Boys & BSB Army';
export const ABOUT_TITLE = 'About Millennium Lights | A Backstreet Boys Fan Project';

/**
 * Christmas Easter egg: a small silver sleigh crossing the globe now and then (src/components/Santa.tsx).
 * A separate drawing layer only: never stored, never counted, never touches the lights or their clicks.
 * Kill switch: set VITE_SANTA=off in Vercel and redeploy (or set enabled: false here).
 * Test any day of the year: open bsbarmy.com/?santa=now (appears after ~2 s, at the Christmas Eve rhythm).
 */
// Kevin's white grand piano (permanent Easter egg): a different city every day, visible only zoomed in.
export const PIANO = { enabled: env.VITE_PIANO !== 'off', minZoom: 9.5, size: 1, opacity: .95 };

// "What's new" button (top left). A small blue dot shows until this device opens the latest news.
// Change the id when there's a new batch to announce, so the dot comes back for everyone.
export const NEWS = { enabled: env.VITE_NEWS !== 'off', id: '2026-12-beta' };

export const SANTA = {
  enabled: env.VITE_SANTA !== 'off',
  month: 12, firstDay: 1, lastDay: 25,      // the visitor's own date: Dec 1-25, gone automatically from Dec 26
  peakDays: [24, 25],
  normal: { firstAfter: [25, 70], every: [180, 360], crossings: [1, 2] },   // seconds; crossings per appearance
  peak:   { firstAfter: [6, 15],  every: [50, 110],  crossings: [2, 3] },
  speed: 9,          // degrees of the globe per second (a crossing takes ~20 s)
  size: 1,           // 1 = about 84 px wide on computers, 64 px on phones
  opacity: .92,
  maxZoom: 5,        // only appears while the map shows a big part of the world
};

/**
 * A Very Backstreet Christmas (src/lib/christmas.ts). Every date is a calendar day in the visitor's own
 * time zone; the database checks them again with its own clock, so nothing can be opened early from the browser.
 *   mailroomOpens     Christmas Mail button + Santa's Backstreet Mailroom (send a wish)
 *   mailbagOpens      the Backstreet Christmas Mailbag can be read (bsbarmy.com/christmas/2026)
 *   submissionsClose  last day to send a wish (inclusive)
 *   festive           Christmas touches: welcome card, Santa jokes, piano garland, wrapped lightsticks (from mailroomOpens until Jan 6)
 *   snowy             snow + Santa's North Pole village (from mailroomOpens until Jan 6)
 * Kill switches (Vercel environment variables, then redeploy):
 *   VITE_XMAS=off           whole event off in the site (the archive page stays readable)
 *   VITE_XMAS_MAILROOM=off  hides the Christmas Mail button and the form (or, without redeploying, run in Supabase:
 *                           update christmas_events set enabled = false where year = 2026;)
 *   VITE_XMAS_FX=off        Christmas Day decorations/animations only
 * Preview (dates and the sealed/open Mailbag on any day): only in builds with VITE_XMAS_PREVIEW=on — set it in
 * Vercel for the *Preview* environment only, never Production. Then add ?xmas=2026-12-25 (any date) to the URL.
 * In preview, wishes are not sent anywhere and the Mailbag shows sample postcards marked as samples.
 */
export const XMAS = {
  enabled: env.VITE_XMAS !== 'off',
  mailroom: env.VITE_XMAS_MAILROOM !== 'off',
  fx: env.VITE_XMAS_FX !== 'off',
  preview: env.VITE_XMAS_PREVIEW === 'on',
  year: 2026,
  name: 'A Very Backstreet Christmas',
  mailroomOpens: '2026-12-05',
  mailbagOpens: '2026-12-25',
  submissionsClose: '2026-12-25',
  maxMessage: 500,
  /** Santa's North Pole HQ (Christmas Day only): where it hides on the Arctic ice, and how far in you must zoom to see it. */
  northPole: { at: [-17.73, 81.65] as [number, number], minZoom: 4 },
};
