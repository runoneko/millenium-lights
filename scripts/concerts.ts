// Builds /concerts-and-events (formerly /concerts and /bsb-tour-schedule, which now redirect here): a plain, static fan guide to the Backstreet Boys' current concert dates.
// No JavaScript, no map, no database: one small HTML file written at build time from scripts/tour.ts,
// cached like any static page. It's separate from the map experience and linked from the About text.
import { CHECKED, HOMECOMING, OFFICIAL, SPHERE, Stop } from './tour';

const SITE = 'https://bsbarmy.com';
const URL_ = `${SITE}/concerts-and-events`;
export const esc = (s: string) => s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]!));
const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];

/** "June 8, 9 and 11, 2027" (grouped by month), with machine-readable <time> elements. */
export function dateList(dates: string[]) {
  const groups: { y: string; m: number; days: string[] }[] = [];
  for (const d of dates) {
    const [y, m] = [d.slice(0, 4), +d.slice(5, 7) - 1], day = String(+d.slice(8, 10));
    const g = groups[groups.length - 1];
    const t = `<time datetime="${d}">${day}</time>`;
    if (g && g.y === y && g.m === m) g.days.push(t); else groups.push({ y, m, days: [t] });
  }
  const and = (a: string[]) => (a.length > 1 ? a.slice(0, -1).join(', ') + ' and ' + a[a.length - 1] : a[0]);
  return groups.map((g, i) => {
    const sameYearNext = groups[i + 1] && groups[i + 1].y === g.y;
    return `${MONTHS[g.m]} ${and(g.days)}${sameYearNext ? '' : ', ' + g.y}`;
  }).join('; ');
}
export const shows = (n: number) => `${n} ${n === 1 ? 'show' : 'shows'}`;
export const nice = (iso: string) => `${MONTHS[+iso.slice(5, 7) - 1]} ${+iso.slice(8, 10)}, ${iso.slice(0, 4)}`;

export function stop(s: Stop, heading: string, more = true) {
  const name = s.local ? `${s.city} (${s.local})` : s.city;
  return `
    <article class="stop" id="${s.id}">
      <h3>${esc(heading.replace('{city}', name))}</h3>
      <p class="venue">${esc(s.venue)} · ${esc(s.country)} · <span>${esc(s.show)}</span></p>
      <p class="dates">${dateList(s.dates)} <span class="n">(${shows(s.dates.length)})</span></p>
      ${s.note ? `<p>${esc(s.note)}</p>` : ''}
      ${s.line ? `<p lang="${s.lang}">${esc(s.line)}</p>` : ''}
      ${sales(s)}
      ${more ? `<p><a href="/concerts-and-events/${s.id}">Dates, tickets and fan guide for ${esc(s.city)} →</a></p>` : ''}
      <p class="army">${esc(s.cheer).replace(/\[\[(.+?)\]\]/, '<a href="/">$1</a>')}</p>
    </article>`;
}

const TODAY = new Date().toISOString().slice(0, 10);   // build date: past sale dates aren't shown
const WEEKDAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
const day = (iso: string) => `${WEEKDAYS[new Date(iso + 'T12:00:00Z').getUTCDay()]}, ${MONTHS[+iso.slice(5, 7) - 1]} ${+iso.slice(8, 10)}`;
function sales(s: Stop) {
  const up = (s.sales || []).filter((x) => x.date >= TODAY);
  if (!up.length && !s.packages) return '';
  return `
      <div class="sales">
        <h4>${esc(s.city)}: Your ticket to the Millennium</h4>
        ${up.length ? `<ul>${up.map((x) => `<li><strong><time datetime="${x.date}">${day(x.date)}</time>, ${esc(x.time)} local time:</strong> ${esc(x.what.join('; '))}</li>`).join('')}</ul>` : ''}
        ${up.length && s.salesNote ? `<p>${esc(s.salesNote)}</p>` : ''}
        ${up.length && s.salesLine ? `<p lang="${s.lang}">${esc(s.salesLine)}</p>` : ''}
        ${s.packages ? `<p>VIP packages: ${s.packages.map((p) => `<strong>${esc(p.name)}</strong> (${esc(p.ticket)})`).join(', ')}. ${esc(s.packagesNote || '')}</p>` : ''}
        <p class="src">Prices and full package details: <a href="${OFFICIAL}" rel="noopener">backstreetboys.com/events</a></p>
      </div>`;
}

// Same outline glyphs and profile links as the site's About panel (src/components/Social.tsx, SOCIAL in src/config.ts).
const SOCIAL = [
  { name: 'Instagram', url: 'https://www.instagram.com/millenniumlights',
    svg: '<rect x="4.5" y="4.5" width="15" height="15" rx="4.2" fill="none" stroke="currentColor" stroke-width="1.6"/><circle cx="12" cy="12" r="3.6" fill="none" stroke="currentColor" stroke-width="1.6"/><circle cx="16.6" cy="7.4" r="1"/>' },
  { name: 'Facebook', url: 'https://www.facebook.com/bsbmillenniumlights',
    svg: '<path d="M14 8.5h2V5.2h-2.4C11.2 5.2 10 6.7 10 9v1.8H8V14h2v7h3.3v-7h2.4l.4-3.2h-2.8V9.3c0-.5.3-.8.7-.8Z"/>' },
  { name: 'TikTok', url: 'https://www.tiktok.com/@millenniumlights',
    svg: '<path d="M15.6 4.5c.3 1.9 1.5 3.2 3.4 3.4v3a6.6 6.6 0 0 1-3.4-1.1v5.3a5.2 5.2 0 1 1-5.2-5.2c.3 0 .5 0 .8.1v3.1a2.2 2.2 0 1 0 1.4 2V4.5h3Z"/>' },
];

export function concertsPage() {
  const title = 'Backstreet Boys 2027 Tour & Sphere Dates | Millennium Lights';
  const desc = 'Fan guide to Backstreet Boys concerts: Into the Millennium at Sphere Las Vegas and the 2027 Homecoming tour in Toronto, Mexico City, London and Europe.';
  const europe = HOMECOMING.filter((s) => !['toronto', 'mexico-city'].includes(s.id));
  // One MusicEvent per upcoming date (facts only: no prices, no availability), so search engines can show the tour dates.
  const events = [SPHERE, ...HOMECOMING].flatMap((st) => st.dates.filter((d) => d >= CHECKED).map((d) => ({
    '@type': 'MusicEvent', name: `${st.show}: Backstreet Boys at ${st.venue}, ${st.city}`, startDate: d,
    eventStatus: 'https://schema.org/EventScheduled', eventAttendanceMode: 'https://schema.org/OfflineEventAttendanceMode',
    location: { '@type': 'Place', name: st.venue, address: { '@type': 'PostalAddress', addressLocality: st.city, addressCountry: st.country } },
    performer: { '@type': 'MusicGroup', name: 'Backstreet Boys' }, image: `${SITE}/og-image.jpg`,
    description: `Backstreet Boys: ${st.show} at ${st.venue}, ${st.city}. Fan guide with dates and official ticket links.`,
    url: `${URL_}#${st.id}`,
  })));
  const jsonld = {
    '@context': 'https://schema.org',
    '@graph': [
      ...events,
      { '@type': 'WebPage', '@id': `${URL_}#webpage`, url: URL_, name: title, description: desc, inLanguage: 'en', dateModified: CHECKED,
        isPartOf: { '@id': `${SITE}/#website` },
        about: [{ '@type': 'MusicGroup', name: 'Backstreet Boys', sameAs: ['https://en.wikipedia.org/wiki/Backstreet_Boys'] },
                { '@type': 'Thing', name: 'BSB Army', description: 'The worldwide fandom of the Backstreet Boys.' }],
        breadcrumb: { '@type': 'BreadcrumbList', itemListElement: [
          { '@type': 'ListItem', position: 1, name: 'Millennium Lights', item: `${SITE}/` },
          { '@type': 'ListItem', position: 2, name: 'Backstreet Boys concerts 2026–2027', item: URL_ }] } },
    ],
  };
  return `<!DOCTYPE html>
<html lang="en" dir="ltr">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>${esc(title)}</title>
<meta name="description" content="${esc(desc)}">
<link rel="canonical" href="${URL_}">
<meta name="robots" content="index, follow, max-image-preview:large">
<meta property="og:type" content="article">
<meta property="og:site_name" content="Millennium Lights">
<meta property="og:locale" content="en_US">
<meta property="og:url" content="${URL_}">
<meta property="og:title" content="Backstreet Boys concerts 2026–2027: Sphere, Homecoming tour, Europe">
<meta property="og:description" content="${esc(desc)}">
<meta property="og:image" content="${SITE}/og-image.jpg">
<meta property="og:image:width" content="1200">
<meta property="og:image:height" content="630">
<meta property="og:image:alt" content="Millennium Lights: glowing Millennium-blue and white lights on a midnight-blue globe. Larger than life. Brighter together. BSBarmy.com">
<meta name="twitter:card" content="summary_large_image">
<meta name="twitter:title" content="Backstreet Boys concerts 2026–2027: Sphere, Homecoming tour, Europe">
<meta name="twitter:description" content="${esc(desc)}">
<meta name="twitter:image" content="${SITE}/og-image.jpg">
<meta name="theme-color" content="#0B0E1C">
<meta name="color-scheme" content="dark">
<link rel="icon" href="/favicon.ico" sizes="48x48">
<link rel="icon" href="/favicon.svg" type="image/svg+xml">
<link rel="apple-touch-icon" href="/apple-touch-icon.png">
<script type="application/ld+json">${JSON.stringify(jsonld)}</script>
<style>
html{background:#0B0E1C}
body{margin:0;color:#F0F3FA;font:16px/1.6 Manrope,system-ui,-apple-system,"Segoe UI",sans-serif;background:radial-gradient(70% 40% at 50% 0,#16264a,#0B0E1C 70%) no-repeat}
main{max-width:760px;margin:0 auto;padding:40px 20px 56px}
a{color:#9FD3FF}a:focus-visible{outline:2px solid #62BCFF;outline-offset:3px;border-radius:4px}
.eb{margin:0;font-size:11px;letter-spacing:.42em;color:#92A9CF;text-transform:uppercase}
h1{font-weight:300;font-size:clamp(28px,6vw,42px);letter-spacing:.03em;line-height:1.15;margin:10px 0 14px}
h2{font-weight:400;font-size:24px;margin:44px 0 10px;letter-spacing:.02em}
h3{font-weight:500;font-size:18px;margin:0 0 4px}
p{margin:0 0 10px}.lead{color:#c9d5ea;font-size:17px}
.jump{display:flex;flex-wrap:wrap;gap:8px;margin:18px 0 0;padding:0;list-style:none}
.jump a{display:inline-block;padding:5px 12px;border-radius:999px;border:1px solid rgba(146,169,207,.35);color:#D5E3F8;text-decoration:none;font-size:14px}
.stop{margin:14px 0;padding:16px 18px;border-radius:16px;border:1px solid rgba(146,169,207,.22);background:rgba(22,38,74,.45)}
.venue{color:#92A9CF;font-size:14px}.venue span{color:#c9d5ea}
.dates{font-size:17px;color:#F0F3FA}.n{color:#92A9CF;font-size:14px}
.army{color:#c9d5ea;font-size:14.5px;margin:0}
.sales{margin:12px 0;padding:12px 14px;border-radius:12px;background:rgba(98,188,255,.07);border:1px solid rgba(98,188,255,.25);font-size:15px;color:#c9d5ea}
.sales h4{margin:0 0 6px;font-size:15px;font-weight:500;color:#F0F3FA}.sales ul{margin:0 0 8px;padding-left:18px}.sales li{margin:3px 0}
.sales strong{color:#F0F3FA;font-weight:500}.sales .src{font-size:13.5px;margin:0;color:#92A9CF}
.box{margin:16px 0;padding:16px 18px;border-radius:16px;background:rgba(98,188,255,.08);border:1px solid rgba(98,188,255,.3)}
.cta{display:inline-flex;align-items:center;justify-content:center;height:50px;padding:0 26px;border-radius:999px;background:#D5E3F8;color:#14223D;text-decoration:none;font-weight:500;margin-top:6px}
footer{margin-top:40px;color:#92A9CF;font-size:13.5px}
.social{display:flex;gap:6px;margin-top:14px}.social a{display:grid;place-items:center;width:40px;height:40px;border-radius:50%;color:#92A9CF;transition:color .2s,background .2s}.social a:hover{color:#F0F3FA;background:rgba(146,169,207,.12)}
</style>
</head>
<body>
<main>
  <h1>Backstreet Boys concerts 2026–2027</h1>
  <p class="lead">From Sphere in Las Vegas to Toronto, Mexico City, London and across Europe, the Boys are keeping us busy! Here’s where to catch them next, with concert dates, venues and official ticket information all in one place.</p>
  <ul class="jump" aria-label="Jump to a city">
    <li><a href="#${SPHERE.id}">Las Vegas · Sphere</a></li>
    ${HOMECOMING.map((s) => `<li><a href="#${s.id}">${esc(s.local || s.city)}</a></li>`).join('\n    ')}
  </ul>

  <section aria-labelledby="sphere">
    <h2 id="sphere">Into the Millennium at Sphere, Las Vegas</h2>
    <p><em>Millennium</em> at Sphere isn’t quite over yet! If you’re heading to Las Vegas, here are the remaining dates.</p>
    ${stop(SPHERE, 'Backstreet Boys at Sphere, {city}')}
  </section>

  <section aria-labelledby="homecoming">
    <h2 id="homecoming">Into the Millennium – Homecoming tour 2027</h2>
    <p>The Boys are taking <em>Millennium</em> on the road! From Toronto and Mexico City to London and across Europe, here’s where Homecoming is headed in 2027.</p>
    ${HOMECOMING.filter((s) => s.id === 'toronto' || s.id === 'mexico-city').map((s) => stop(s, 'Backstreet Boys in {city} 2027')).join('')}
    <h2 id="europe" style="font-size:20px;margin-top:30px">Backstreet Boys in London and Europe, summer 2027</h2>
    <p>Europe, it’s almost your turn! ${shows(europe.reduce((n, s) => n + s.dates.length, 0))}, from ${nice(europe[0].dates[0]).replace(/, \d{4}$/, '')} to ${nice(europe[europe.length - 1].dates.slice(-1)[0])}.</p>
    <p lang="de">Wien, Berlin, Zürich, Hamburg, München: Die Backstreet Boys kommen zurück, und hier sind alle Termine.</p>
    ${europe.map((s) => stop(s, 'Backstreet Boys in {city} 2027')).join('')}
  </section>

  <section aria-labelledby="tickets">
    <h2 id="tickets">Tickets &amp; presales</h2>
    <div class="box">
      <p>For tickets, presales and VIP packages, head to the <a href="${OFFICIAL}" rel="noopener">official Backstreet Boys website</a>. Always double-check dates before making travel plans.</p>
    </div>
  </section>

  <section aria-labelledby="light">
    <h2 id="light">Where will we see you?</h2>
    <p>Whether you’re heading to a concert or following along from home, there’s a place for your light on Millennium Lights.</p>
    <a class="cta" href="/">Light your lightstick</a>
  </section>

  <footer>
    <p>Dates last updated on ${nice(CHECKED)}.</p>
    <p>Independent, unofficial fan project. Not affiliated with the Backstreet Boys or their management.</p>
    <p><a href="/">Millennium Lights</a> · <a href="/about">About</a> · <a href="/privacy">Privacy</a> · <a href="/terms">Terms</a></p>
    <nav class="social" aria-label="Millennium Lights on social media">
      ${SOCIAL.map((s) => `<a href="${s.url}" target="_blank" rel="noopener noreferrer me" aria-label="Millennium Lights on ${s.name}"><svg viewBox="0 0 24 24" width="20" height="20" fill="currentColor" aria-hidden="true">${s.svg}</svg></a>`).join('\n      ')}
    </nav>
  </footer>
</main>
</body>
</html>
`;
}
