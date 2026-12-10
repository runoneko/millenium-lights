import { dateText, safeSource, type Show } from './domain';
import { showLink, type Origin } from './navigation';
import { countryName } from './venue';
import { tourStyle, whenText } from './tours';

const statusLabel: Record<Show['status'], string> = {
  scheduled: 'Upcoming', completed: 'Past show', cancelled: 'Cancelled',
  postponed: 'Postponed', unconfirmed: 'Unconfirmed',
};

export function CatalogIcon({ name }: { name: 'search' | 'arrow' | 'left' | 'close' | 'calendar' }) {
  const paths = { search: 'm21 21-4.4-4.4M19 11a8 8 0 1 1-16 0 8 8 0 0 1 16 0Z', arrow: 'm9 18 6-6-6-6', left: 'm15 18-6-6 6-6', close: 'm6 6 12 12M18 6 6 18', calendar: 'M8 3v4m8-4v4M3 10h18M5 5h14a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V7a2 2 0 0 1 2-2Z' };
  return <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d={paths[name]}/></svg>;
}

// Keep server ordering and pagination. A group is only a visual heading, not a catalog query.
export function catalogGroup(date: string, upcoming: boolean) {
  return upcoming ? date.slice(0, 7) : date.slice(0, 4);
}
export function catalogGroupTitle(date: string, upcoming: boolean) {
  return dateText(date, upcoming ? { month: 'long', year: 'numeric' } : { year: 'numeric' });
}

export function CatalogTicket({ show, origin }: { show: Show; origin: Origin }) {
  const special = show.status !== 'scheduled' && show.status !== 'completed';
  const content = <>
    <time className="catalog-ticket-date" dateTime={show.localDate} aria-label={dateText(show.localDate)}>
      <span>{dateText(show.localDate, { month: 'short' })}</span>
      <b>{dateText(show.localDate, { day: '2-digit' })}</b>
      <small>{dateText(show.localDate, { year: 'numeric' })}</small>
    </time>
    <div className="catalog-ticket-copy">
      <h3>{show.venue}</h3>
      <p className="catalog-location">{show.city}, {countryName(show.country)}</p>
      <p className="catalog-tour"><i aria-hidden="true"/>{show.tour || show.artist}</p>
      {(show.label || show.localTime) && <p className="catalog-time">{[show.label, show.localTime].filter(Boolean).join(' · ')}</p>}
      {origin === 'upcoming' && show.status === 'scheduled' && <span className="catalog-when">{whenText(show.localDate)}</span>}
      {(special || !show.available) && <span className="catalog-status">{!show.available ? 'No longer listed' : statusLabel[show.status]}</span>}
    </div>
    {show.available && <span className="catalog-ticket-arrow"><CatalogIcon name="arrow"/></span>}
  </>;
  return <article style={tourStyle(show.tour)} className={'catalog-ticket' + (special ? ' catalog-ticket-update' : '')}>
    {show.available ? <a className="catalog-ticket-main" href={showLink(show.publicId, origin)}>{content}</a> : <div className="catalog-ticket-main">{content}</div>}
    {origin === 'upcoming' && show.available && <div className="catalog-ticket-stub">
      {safeSource(show.sourceUrl) && <a className="catalog-source" href={show.sourceUrl} target="_blank" rel="noopener noreferrer">Source</a>}
      {show.status === 'scheduled' && show.eligible === 'going' && <a className="catalog-going" href={showLink(show.publicId, origin)}>I'm going <CatalogIcon name="arrow"/></a>}
    </div>}
  </article>;
}
