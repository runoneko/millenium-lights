import { lazy, Suspense, useState } from 'react';
import { dateText } from './domain';
import { showLink } from './navigation';
import { useLoad } from './useLoad';
import { Notice } from './Views';
import { tourStyle } from './tours';
import points from './venue-points.json';
import { safeSource } from './domain';
import { catalog, compareShows, countryName, nextPerformance, type Performance, type VenueIdentity } from './venue';

function ShowGroup({ title, shows, empty }: { title: string; shows: Performance[]; empty: string }) {
  const [limit, setLimit] = useState(12);
  return <section className="venue-page-group">
    <h2>{title} <span>{shows.length}</span></h2>
    {!shows.length ? <p className="venue-muted">{empty}</p> : <>
      <div className="venue-page-list">
        {shows.slice(0, limit).map(s => <a className="venue-page-row" href={showLink(s.publicId, 'venue')} key={s.publicId}>
          <time dateTime={s.localDate} className="venue-day">
            <b>{dateText(s.localDate, { day: '2-digit' })}</b>
            <span>{dateText(s.localDate, { month: 'short', year: 'numeric' })}</span>
          </time>
          <div className="venue-row-copy">
            <strong>{s.tour || 'Backstreet Boys'}</strong>
            {(s.localTime || s.label) && <small>{[s.label, s.localTime].filter(Boolean).join(' · ')}</small>}
            {s.status !== 'scheduled' && s.status !== 'completed' && <small className="venue-status">{s.status}</small>}
          </div>
          <svg viewBox="0 0 24 24" aria-hidden="true"><path d="m9 6 6 6-6 6"/></svg>
        </a>)}
      </div>
      {limit < shows.length && <button className="venue-more" onClick={() => setLimit(n => n + 12)}>Show more</button>}
    </>}
  </section>;
}

import { ReportLink } from '../report/ReportLink';
import { sessionToken } from './api';
const VenueMap = lazy(() => import('./VenueMap'));
const flag = (cc: string) => /^[A-Z]{2}$/.test(cc) ? String.fromCodePoint(...[...cc].map(c => 127397 + c.charCodeAt(0))) : '';
const yearsOf = (shows: Performance[]) => [...new Set(shows.map(s => s.localDate.slice(0, 4)))].sort();

// Where it is: only what the reviewed venue list really has (coordinates + a public source). Nothing is invented.
function Locator({ venue }: { venue: VenueIdentity }) {
  const p = (points as Record<string, { city: string; point: number[]; source: string }>)[venue.name];
  if (!p || p.city !== venue.city) return <p className="venue-pending">We are still adding verified coordinates for this venue. Its shows are listed below.</p>;
  const [lon, lat] = p.point, x = (lon + 180) / 360 * 100, y = (90 - lat) / 180 * 50;
  const osm = `https://www.openstreetmap.org/?mlat=${lat}&mlon=${lon}#map=16/${lat}/${lon}`;
  return <figure className="venue-locator">
    <svg viewBox="0 0 100 50" role="img" aria-label={`${venue.name} is at ${lat.toFixed(2)}°, ${lon.toFixed(2)}°`} preserveAspectRatio="xMidYMid slice">
      {[10,20,30,40].map(v => <path key={'h'+v} d={`M0 ${v}H100`}/>)}{[20,40,60,80].map(v => <path key={'v'+v} d={`M${v} 0V50`}/>)}
      <circle className="halo" cx={x} cy={y} r="5"/><circle cx={x} cy={y} r="1.2"/>
    </svg>
    <Suspense fallback={null}><VenueMap lon={lon} lat={lat} label={`Map of ${venue.name}`} /></Suspense>
    <figcaption>
      <span className="venue-address">{venue.name} · {venue.city}, {countryName(venue.country)}</span>
      <span className="venue-links"><a href={osm} target="_blank" rel="noopener noreferrer">Open map</a>{safeSource(p.source) && <a href={p.source} target="_blank" rel="noopener noreferrer">Source</a>}</span>
      <small className="venue-attrib">Map © <a href="https://openfreemap.org" target="_blank" rel="noopener noreferrer">OpenFreeMap</a> · <a href="https://www.openmaptiles.org/" target="_blank" rel="noopener noreferrer">OpenMapTiles</a> · <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener noreferrer">OpenStreetMap</a></small>
    </figcaption>
  </figure>;
}

export function VenuePage({ venue }: { venue: VenueIdentity }) {
  const result = useLoad('venue:' + JSON.stringify(venue), signal => catalog(signal, venue));
  const upcoming = (result.value || []).filter(s => s.status !== 'completed').sort(compareShows);
  const historical = (result.value || []).filter(s => s.status === 'completed').sort((a,b) => b.localDate.localeCompare(a.localDate) || compareShows(a,b));
  const next = nextPerformance(upcoming);
  const all = [...historical, ...upcoming].sort(compareShows), first = all[0], last = all[all.length - 1];
  const tourCount = new Map<string, number>();
  for (const s of all) if (s.tour) tourCount.set(s.tour, (tourCount.get(s.tour) || 0) + 1);
  const tours = [...tourCount.entries()].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]));
  const years = yearsOf(all);
  const span = first && last && first.localDate.slice(0, 4) !== last.localDate.slice(0, 4) ? `${first.localDate.slice(0, 4)}–${last.localDate.slice(0, 4)}` : first?.localDate.slice(0, 4);
  const total = all.length;
  return <div className="venue-page" style={tourStyle(next?.tour || last?.tour)}>
    <a className="venue-back" href="/i-was-there"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M19 12H5m6 6-6-6 6-6"/></svg> Back to map</a>
    <header className="venue-page-heading">
      <p className="venue-kicker"><span aria-hidden="true">{flag(venue.country)}</span> {venue.city} · {countryName(venue.country)}</p>
      <h1>{venue.name}</h1>
      <p className="venue-sub">{result.value?.length
        ? `${total === 1 ? 'One documented Backstreet Boys show' : `${total} documented Backstreet Boys shows`} here${span ? `, ${span}` : ''}.`
        : 'Backstreet Boys concert history'}</p>
      <Locator venue={venue}/>
    </header>
    <div className="venue-report"><ReportLink preset={{ entity: 'venue', id: `${venue.name} · ${venue.city} · ${venue.country}`, name: venue.name }} label="Suggest a correction or report a problem" getToken={sessionToken} /></div>
    {!result.value ? <Notice error={result.error} retry={result.retry}/> : !result.value.length ? <p>No documented shows found for this venue.</p> : <>
      <dl className="venue-page-stats">
        <div><dd>{historical.length}</dd><dt>Past {historical.length === 1 ? 'show' : 'shows'}</dt></div>
        <div><dd>{upcoming.length}</dd><dt>Coming up</dt></div>
        <div><dd>{years.length}</dd><dt>{years.length === 1 ? 'Year' : 'Years'}</dt></div>
        <div><dd>{tours.length}</dd><dt>{tours.length === 1 ? 'Tour' : 'Tours'}</dt></div>
      </dl>
      {!!tours.length && <section className="venue-tours-box" aria-label="Tours that played here">
        <h2>Tours at this venue</h2>
        <ul className="venue-tours">{tours.map(([t, n]) => <li key={t} style={tourStyle(t)}><a href={'/i-was-there?' + new URLSearchParams({ tab: upcoming.some(s => s.tour === t) ? 'upcoming' : 'browse', tour: t })}><i aria-hidden="true"/>{t}<small>{n} {n === 1 ? 'show' : 'shows'}</small></a></li>)}</ul>
      </section>}
      {next && <a className="venue-page-next" href={showLink(next.publicId, 'venue')}>
        <div><p className="venue-kicker">Next show</p><strong>{dateText(next.localDate)}</strong>{next.tour && <span>{next.tour}</span>}</div>
        <svg viewBox="0 0 24 24" aria-hidden="true"><path d="m9 6 6 6-6 6"/></svg>
      </a>}
      <ShowGroup title="Upcoming shows" shows={upcoming} empty="No upcoming shows listed."/>
      <ShowGroup title="Past shows" shows={historical} empty="No past shows documented here yet."/>
      <p className="venue-muted venue-catalog-note">This catalogue is a work in progress. Only documented performances are shown.</p>
    </>}
  </div>;
}
