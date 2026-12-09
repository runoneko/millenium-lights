import { readFile } from 'node:fs/promises';
const hub = '/concerts-and-events',
  site = 'https://bsbarmy.com';
const escape = (s) =>
  String(s).replace(
    /[&<>"']/g,
    (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]
  );
export async function lookup(id, env, request = fetch) {
  if (
    (env.VERCEL_ENV === 'production' && typeof id === 'string' && id.startsWith('fixture-')) ||
    env.VITE_CONCERTS_DIARY !== 'on' ||
    typeof id !== 'string' ||
    !/^[a-z0-9][a-z0-9-]{2,63}$/.test(id)
  )
    return { status: 404 };
  const base = env.VITE_CONCERTS_URL || env.VITE_SUPABASE_URL,
    key = env.VITE_CONCERTS_ANON_KEY || env.VITE_SUPABASE_ANON_KEY;
  if (!base || !key) return { status: 503 };
  try {
    const res = await request(base.replace(/\/$/, '') + '/rest/v1/rpc/concert_show', {
      method: 'POST',
      headers: { apikey: key, Authorization: 'Bearer ' + key, 'Content-Type': 'application/json' },
      body: JSON.stringify({ p_id: id }),
      signal: AbortSignal.timeout(4500),
    });
    if (!res.ok) return { status: 503 };
    const show = await res.json();
    return show?.publicId === id ? { status: 200, show } : { status: 404 };
  } catch {
    return { status: 503 };
  }
}
export function detailHTML(template, show, indexable = false) {
  const url = site + hub + '/show/' + show.publicId,
    title = show.artist + ' · ' + show.city + ' · ' + show.localDate + ' | Millennium Lights';
  const desc = [show.venue, show.city, show.localDate, show.label, show.tour].filter(Boolean).join(' · ');
  const data = {
    '@context': 'https://schema.org',
    '@type': 'MusicEvent',
    name: show.tour || show.artist,
    startDate: show.localDate,
    location: {
      '@type': 'Place',
      name: show.venue,
      address: { '@type': 'PostalAddress', addressLocality: show.city, addressCountry: show.country },
    },
    performer: { '@type': 'MusicGroup', name: show.artist },
    url,
    ...(['cancelled', 'postponed'].includes(show.status)
      ? {
          eventStatus: 'https://schema.org/Event' + (show.status === 'cancelled' ? 'Cancelled' : 'Postponed'),
        }
      : {}),
  };
  return template
    .replace(/(<meta name="robots" content=")[^"]*/, (_, start) => start + (indexable ? 'index,follow' : 'noindex,follow'))
    .replace(/<title>.*?<\/title>/, () => '<title>' + escape(title) + '</title>')
    .replace(/(<link rel="canonical" href=")[^"]+/, () => '<link rel="canonical" href="' + url)
    .replace(
      /(<meta (?:name|property)="(description|og:url|og:title|og:description|twitter:title|twitter:description)" content=")[^"]*/g,
      (_, prefix, field) => prefix + escape(field === 'og:url' ? url : field.includes('title') ? title : desc)
    )
    .replace(
      /<script type="application\/ld\+json">[\s\S]*?<\/script>/,
      () =>
        '<script type="application/ld+json">' + JSON.stringify(data).replace(/</g, '\\u003c') + '</script>'
    )
    .replace(
      /<div id="diary">[\s\S]*?<\/div>/,
      () => '<div id="diary"><h1>' + escape(title) + '</h1><p>' + escape(desc) + '</p></div>'
    )
    .replace(/<!--guide-start-->[\s\S]*?<!--guide-end-->/, '');
}
export const errorHTML = (status) =>
  '<!doctype html><html lang="en"><meta name="robots" content="noindex"><title>Concerts | Millennium Lights</title><h1>' +
  (status === 404 ? 'Show unavailable' : 'The concert database is temporarily unavailable') +
  '</h1><a href="' +
  hub +
  '">Back to Concerts</a></html>';
export default async function handler(req, res) {
  res.setHeader('Content-Type', 'text/html; charset=utf-8');
  res.setHeader('Cache-Control', 'no-store');
  res.setHeader('Referrer-Policy', 'no-referrer');
  if (!['GET', 'HEAD'].includes(req.method)) {
    res.setHeader('Allow', 'GET, HEAD');
    return res.status(405).end();
  }
  const start = performance.now();
  const { status, show } = await lookup(req.query.id, process.env);
  const ms = performance.now() - start;
  const indexable = status === 200 && process.env.CONCERTS_INDEX === 'on' && /^ml-show-[0-9]+$/.test(show.publicId);
  if (!indexable)
    res.setHeader('X-Robots-Tag', 'noindex, follow');
  if (process.env.CONCERTS_METRICS === 'on')
    console.info('concert-show', status, ms < 100 ? 'under-100ms' : ms < 1000 ? 'under-1s' : 'over-1s');
  const html =
    status === 200
      ? detailHTML(await readFile('dist/i-was-there.html', 'utf8'), show, indexable)
      : errorHTML(status);
  return res.status(status).end(req.method === 'HEAD' ? undefined : html);
}
