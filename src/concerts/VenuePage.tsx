import { useState } from 'react';
import { dateText } from './domain';
import { showNavigationPath } from './navigation';
import { useLoad } from './useLoad';
import { Notice } from './Views';
import { catalog, compareShows, countryName, nextPerformance, type Performance, type VenueIdentity } from './venue';

function ShowGroup({ title, shows, empty }: { title: string; shows: Performance[]; empty: string }) {
  const [limit, setLimit] = useState(12);
  return <section className="venue-page-group">
    <h2>{title} <span>{shows.length}</span></h2>
    {!shows.length ? <p className="venue-muted">{empty}</p> : <>
      <div className="venue-page-list">
        {shows.slice(0, limit).map(s => <a className="venue-page-row" href={showNavigationPath(s.publicId, 'venue')} key={s.publicId}>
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

export function VenuePage({ venue }: { venue: VenueIdentity }) {
  const result = useLoad('venue:' + JSON.stringify(venue), signal => catalog(signal, venue));
  const upcoming = (result.value || []).filter(s => s.status !== 'completed').sort(compareShows);
  const historical = (result.value || []).filter(s => s.status === 'completed').sort((a,b) => b.localDate.localeCompare(a.localDate) || compareShows(a,b));
  const next = nextPerformance(upcoming);
  return <div className="venue-page">
    <a className="venue-back" href="/i-was-there"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M19 12H5m6 6-6-6 6-6"/></svg> Back to map</a>
    <header className="venue-page-heading">
      <p className="venue-kicker">{venue.city} · {countryName(venue.country)}</p>
      <h1>{venue.name}</h1>
      <p>Backstreet Boys concert history</p>
    </header>
    {!result.value ? <Notice error={result.error} retry={result.retry}/> : !result.value.length ? <p>No documented shows found for this venue.</p> : <>
      <div className="venue-page-stats"><span><b>{historical.length}</b> Historical</span><span><b>{upcoming.length}</b> Upcoming listings</span></div>
      {next && <a className="venue-page-next" href={showNavigationPath(next.publicId, 'venue')}>
        <div><p className="venue-kicker">Next show</p><strong>{dateText(next.localDate)}</strong>{next.tour && <span>{next.tour}</span>}</div>
        <svg viewBox="0 0 24 24" aria-hidden="true"><path d="m9 6 6 6-6 6"/></svg>
      </a>}
      <ShowGroup title="Upcoming shows" shows={upcoming} empty="No upcoming shows listed."/>
      <ShowGroup title="Historical shows" shows={historical} empty="No historical shows documented here yet."/>
      <p className="venue-muted venue-catalog-note">This catalogue is a work in progress. Only documented performances are shown.</p>
    </>}
  </div>;
}
