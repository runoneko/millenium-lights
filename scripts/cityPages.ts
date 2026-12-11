// One static page per tour city (/concerts-and-events/<id>), written at build time from scripts/tour.ts.
// Same facts as the hub guide (dates, venue, official ticket timeline), nothing invented, no JavaScript.
import { CHECKED, HOMECOMING, OFFICIAL, SPHERE, type Stop } from './tour';
import { concertsPage, dateList, esc, nice, shows, stop } from './concerts';

const SITE = 'https://bsbarmy.com';
const all = [SPHERE, ...HOMECOMING];
const years = (s: Stop) => [...new Set(s.dates.map((d) => d.slice(0, 4)))].join('–');
const span = (s: Stop) => (s.dates.length === 1 ? nice(s.dates[0]) : `${nice(s.dates[0]).replace(/, \d{4}$/, '')} to ${nice(s.dates[s.dates.length - 1])}`);

export function cityPages(): { id: string; html: string }[] {
  const base = concertsPage();
  const head = base.slice(0, base.indexOf('<body>'));
  return all.map((s) => {
    const url = `${SITE}/concerts-and-events/${s.id}`;
    const yr = years(s);
    const title = `Backstreet Boys ${s.city} ${yr}: Dates & Tickets`;
    const desc = `Backstreet Boys at ${s.venue}, ${s.city}: ${shows(s.dates.length)}, ${span(s)}. Official ticket links, presale timeline and fan guide from Millennium Lights.`;
    const events = s.dates.filter((d) => d >= CHECKED).map((d) => ({
      '@type': 'MusicEvent', name: `${s.show}: Backstreet Boys at ${s.venue}, ${s.city}`, startDate: d,
      eventStatus: 'https://schema.org/EventScheduled', eventAttendanceMode: 'https://schema.org/OfflineEventAttendanceMode',
      location: { '@type': 'Place', name: s.venue, address: { '@type': 'PostalAddress', addressLocality: s.city, addressCountry: s.country } },
      performer: { '@type': 'MusicGroup', name: 'Backstreet Boys' }, image: `${SITE}/og-image.jpg`, url,
    }));
    const ld = { '@context': 'https://schema.org', '@graph': [
      ...events,
      { '@type': 'WebPage', '@id': `${url}#webpage`, url, name: title, description: desc, inLanguage: 'en', dateModified: CHECKED, isPartOf: { '@id': `${SITE}/#website` } },
      { '@type': 'BreadcrumbList', itemListElement: [
        { '@type': 'ListItem', position: 1, name: 'Millennium Lights', item: `${SITE}/` },
        { '@type': 'ListItem', position: 2, name: 'Backstreet Boys concerts 2026–2027', item: `${SITE}/concerts-and-events` },
        { '@type': 'ListItem', position: 3, name: `${s.city} ${yr}`, item: url }] },
    ] };
    const h = head
      .replace(/<title>.*?<\/title>/s, `<title>${esc(title)} | Millennium Lights</title>`)
      .replace(/(<meta name="description" content=")[^"]*"/, `$1${esc(desc)}"`)
      .replace(/(<link rel="canonical" href=")[^"]*"/, `$1${url}"`)
      .replace(/(<meta property="og:url" content=")[^"]*"/, `$1${url}"`)
      .replace(/(<meta property="og:title" content=")[^"]*"/, `$1${esc(title)}"`)
      .replace(/(<meta property="og:description" content=")[^"]*"/, `$1${esc(desc)}"`)
      .replace(/(<meta name="twitter:title" content=")[^"]*"/, `$1${esc(title)}"`)
      .replace(/(<meta name="twitter:description" content=")[^"]*"/, `$1${esc(desc)}"`)
      .replace(/<script type="application\/ld\+json">.*?<\/script>/s, `<script type="application/ld+json">${JSON.stringify(ld)}</script>`);
    const others = all.filter((o) => o.id !== s.id);
    const name = s.local ? `${s.city} (${s.local})` : s.city;
    const html = `${h}<body>
<main>
  <nav class="legal" aria-label="Breadcrumb" style="font-size:14px"><a href="/">Millennium Lights</a> · <a href="/concerts-and-events">Backstreet Boys concerts 2026–2027</a></nav>
  <h1>Backstreet Boys in ${esc(name)} ${esc(yr)}</h1>
  <p class="lead">${esc(s.show)} comes to ${esc(s.venue)} in ${esc(s.city)} with ${shows(s.dates.length)}. Here are the dates and the official ticket information in one place.</p>
  ${stop(s, 'Backstreet Boys at ' + s.venue + ', {city}', false)}
  <section aria-labelledby="tickets">
    <h2 id="tickets">Tickets &amp; presales</h2>
    <div class="box"><p>For tickets, presales and VIP packages, head to the <a href="${OFFICIAL}" rel="noopener">official Backstreet Boys website</a>. Always double-check dates before making travel plans.</p></div>
  </section>
  <section aria-labelledby="light">
    <h2 id="light">Going to ${esc(s.city)}?</h2>
    <p>Light your lightstick on the map and share it with the fans going with you.</p>
    <a class="cta" href="/">Light your lightstick</a>
  </section>
  <section aria-labelledby="more">
    <h2 id="more">Other Backstreet Boys tour dates</h2>
    <ul class="jump">${others.map((o) => `<li><a href="/concerts-and-events/${o.id}">${esc(o.local || o.city)}</a></li>`).join('')}</ul>
    <p><a href="/concerts-and-events">See the full tour guide →</a></p>
  </section>
  <footer>
    <p>Dates last updated on ${nice(CHECKED)}.</p>
    <p>Independent, unofficial fan project. Not affiliated with the Backstreet Boys or their management.</p>
    <p><a href="/">Millennium Lights</a> · <a href="/about">About</a> · <a href="/privacy">Privacy</a> · <a href="/terms">Terms</a></p>
  </footer>
</main>
</body>
</html>
`;
    return { id: s.id, html };
  });
}
