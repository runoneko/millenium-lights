import type { ReactNode } from 'react';
import { dateText, safeSource, type Show, type Intent } from './domain';
import { countryName, venuePath } from './venue';
import { showLink, type Origin } from './navigation';
import { tourStyle, whenText } from './tours';

const statusLabels: Record<Show['status'], string> = {
  scheduled: 'Upcoming show', completed: 'Historical show', postponed: 'Postponed',
  cancelled: 'Cancelled', unconfirmed: 'Unconfirmed',
};

function TicketIcon({ name }: { name: 'pin' | 'arrow' | 'check' | 'heart' }) {
  const paths = {
    pin: 'M20 10c0 5-8 11-8 11S4 15 4 10a8 8 0 1 1 16 0ZM15 10a3 3 0 1 0-6 0 3 3 0 0 0 6 0Z',
    arrow: 'M5 12h14m-6-6 6 6-6 6', check: 'm5 12 4 4L19 6',
    heart: 'M20.8 4.6a5.5 5.5 0 0 0-7.8 0l-1 1-1-1a5.5 5.5 0 0 0-7.8 7.8l1 1L12 21l7.8-7.6 1-1a5.5 5.5 0 0 0 0-7.8Z',
  };
  return <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d={paths[name]}/></svg>;
}

// A diary keepsake, not a valid admission ticket. All date/status data comes from the existing show RPC.
export function ShowTicket({ show, origin, savedIntent, favorite, children }: {
  show: Show; origin: Origin | null; savedIntent?: Intent | null; favorite?: boolean; children?: ReactNode;
}) {
  const saved = !!savedIntent && savedIntent === show.eligible;
  const venueHref = venuePath({ name: show.venue, city: show.city, country: show.country });
  return <article style={tourStyle(show.tour)} className={'diary-show concert-ticket ' + (show.status === 'scheduled' ? 'is-upcoming' : 'is-past') + (saved && savedIntent === 'attended' ? ' is-stamped' : '')} aria-labelledby="concert-ticket-title">
    <header className="ticket-topline">
      <span className="ticket-brand">I WAS THERE</span>
      <span className={'ticket-status ticket-status-' + show.status}><i aria-hidden="true"/>{statusLabels[show.status]}</span>
    </header>
    <div className="ticket-main">
      <time className="ticket-date" dateTime={show.localDate} aria-label={dateText(show.localDate)}>
        <span className="ticket-weekday">{dateText(show.localDate, { weekday: 'long' })}</span>
        <b>{dateText(show.localDate, { day: '2-digit' })}</b>
        <span className="ticket-month">{dateText(show.localDate, { month: 'long' })}</span>
        <span className="ticket-year">{dateText(show.localDate, { year: 'numeric' })}</span>
        {(show.status === 'scheduled' || show.status === 'completed') && <span className="ticket-when">{whenText(show.localDate)}</span>}
      </time>
      <div className="ticket-copy">
        {show.tour && show.tour !== show.artist && <p className="ticket-artist">{show.artist}</p>}
        <h1 id="concert-ticket-title">{show.tour || show.artist}</h1>
        <a className="ticket-venue" href={venueHref}>
          <TicketIcon name="pin"/><span><strong>{show.venue}</strong><small>{show.city}, {countryName(show.country)}</small></span><TicketIcon name="arrow"/>
        </a>
        {(show.label || show.localTime) && <p className="ticket-time">{[show.label, show.localTime ? 'Local time: ' + show.localTime : null].filter(Boolean).join(' · ')}</p>}
      </div>
    </div>
    {(show.previousDate || show.replacementId || show.status === 'cancelled' || show.status === 'postponed' || show.status === 'unconfirmed') && <div className="ticket-update">
      {show.previousDate && <p>Rescheduled from {dateText(show.previousDate)}.</p>}
      {show.status === 'cancelled' && <p>This performance is listed as cancelled.</p>}
      {show.status === 'postponed' && <p>This performance is listed as postponed.</p>}
      {show.status === 'unconfirmed' && <p>Performance details are not yet confirmed.</p>}
      {show.replacementId && <a href={showLink(show.replacementId, origin === 'venue' ? 'map' : origin)}>View the replacement performance <TicketIcon name="arrow"/></a>}
    </div>}
    <div className="ticket-stub">
      {saved && savedIntent === 'attended' && <div className="ticket-stamp" aria-hidden="true"><b>I was there</b><span>This is part of my story</span></div>}
      <div className="ticket-stub-copy">
        <span className="ticket-stub-label">Your concert diary</span>
        {saved ? <span className="ticket-saved"><TicketIcon name="check"/>{savedIntent === 'going' ? 'Saved to your plans' : 'Saved to your concert history'}</span> : <span className="ticket-stub-note">{show.eligible === 'going' ? 'Make a note of your next show.' : show.eligible === 'attended' ? 'Keep a memory of the night.' : 'Explore this performance.'}</span>}
        {favorite && savedIntent === 'attended' && <span className="ticket-favorite"><TicketIcon name="heart"/>Favorite show</span>}
      </div>
      {children && <div className="ticket-action">{children}</div>}
    </div>
    <div className="ticket-bars" aria-hidden="true"/>
    <p className="ticket-disclaimer">Millennium Lights · Fan diary · Not valid for admission</p>
  </article>;
}

export function ShowDetails({ show }: { show: Show }) {
  return <details className="ticket-details">
    <summary>Show information &amp; sources</summary>
    <dl>
      <div><dt>Performance date</dt><dd>{dateText(show.localDate)}</dd></div>
      <div><dt>Local time</dt><dd>{show.localTime || 'Not listed'}</dd></div>
      <div><dt>Venue time zone</dt><dd>{show.timezone || 'Unconfirmed'}</dd></div>
      <div><dt>Catalog status</dt><dd>{statusLabels[show.status]}</dd></div>
      {show.checkedAt && <div><dt>Last checked</dt><dd>{show.checkedAt}</dd></div>}
    </dl>
    {safeSource(show.sourceUrl) && <a href={show.sourceUrl} target="_blank" rel="noopener noreferrer">View source <TicketIcon name="arrow"/></a>}
  </details>;
}
