import { useState } from 'react';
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

function Locator({ venue }: { venue: VenueIdentity }) {
  const p = (points as Record<string, { city: string; point: number[]; source: string }>)[venue.name];
  if (!p || p.city !== venue.city) return <p className="venue-pending">Verified coordinates and photos for this venue are still to come.</p>;
  const [lon, lat] = p.point, x = (lon + 180) / 360 * 100, y = (90 - lat) / 180 * 50;
  return <figure className="venue-locator">
    <svg viewBox="0 0 100 50" role="img" aria-label={`${venue.name} is at ${lat.toFixed(2)}°, ${lon.toFixed(2)}°`} preserveAspectRatio="xMidYMid slice">
      {[10,20,30,40].map(v => <path key={'h'+v} d={`M0 ${v}H100`}/>)}{[20,40,60,80].map(v => <path key={'v'+v} d={`M${v} 0V50`}/>)}
      <circle className="halo" cx={x} cy={y} r="5"/><circle cx={x} cy={y} r="1.2"/>
    </svg>
    <figcaption>{lat.toFixed(3)}°, {lon.toFixed(3)}°{safeSource(p.source) && <> · <a href={p.source} target="_blank" rel="noopener noreferrer">Source</a></>}</figcaption>
  </figure>;
}

export function VenuePage({ venue }: { venue: VenueIdentity }) {
  const result = useLoad('venue:' + JSON.stringify(venue), signal => catalog(signal, venue));
  const upcoming = (result.value || []).filter(s => s.status !== 'completed').sort(compareShows);
  const historical = (result.value || []).filter(s => s.status === 'completed').sort((a,b) => b.localDate.localeCompare(a.localDate) || compareShows(a,b));
  const next = nextPerformance(upcoming);
  const all = [...historical, ...upcoming].sort(compareShows), first = all[0], last = all[all.length - 1];
  const tours = [...new Set(all.map(s => s.tour).filter((t): t is string => !!t))];
  return <div className="venue-page" style={tourStyle(next?.tour || last?.tour)}>
    <a className="venue-back" href="/i-was-there"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M19 12H5m6 6-6-6 6-6"/></svg> Back to map</a>
    <header className="venue-page-heading">
      <p className="venue-kicker">{venue.city} · {countryName(venue.country)}</p>
      <h1>{venue.name}</h1>
      <p className="venue-sub">Backstreet Boys concert history</p>
      <Locator venue={venue}/>
    </header>
    {!result.value ? <Notice error={result.error} retry={result.retry}/> : !result.value.length ? <p>No documented shows found for this venue.</p> : <>
      <dl className="venue-page-stats">
        <div><dd>{historical.length + upcoming.length}</dd><dt>{historical.length + upcoming.length === 1 ? 'Performance' : 'Performances'}</dt></div>
        {first && <div><dd>{first.localDate.slice(0, 4)}</dd><dt>First listed</dt></div>}
        {last && last !== first && <div><dd>{last.localDate.slice(0, 4)}</dd><dt>Latest listed</dt></div>}
        {!!upcoming.length && <div><dd>{upcoming.length}</dd><dt>Coming up</dt></div>}
      </dl>
      {!!tours.length && <ul className="venue-tours" aria-label="Tours that played here">{tours.map(t => <li key={t} style={tourStyle(t)}><i aria-hidden="true"/>{t}</li>)}</ul>}
      {next && <a className="venue-page-next" href={showLink(next.publicId, 'venue')}>
        <div><p className="venue-kicker">Next show</p><strong>{dateText(next.localDate)}</strong>{next.tour && <span>{next.tour}</span>}</div>
        <svg viewBox="0 0 24 24" aria-hidden="true"><path d="m9 6 6 6-6 6"/></svg>
      </a>}
      <ShowGroup title="Upcoming shows" shows={upcoming} empty="No upcoming shows listed."/>
      <ShowGroup title="Historical shows" shows={historical} empty="No historical shows documented here yet."/>
      <p className="venue-muted venue-catalog-note">This catalogue is a work in progress. Only documented performances are shown.</p>
    </>}
  </div>;
}
