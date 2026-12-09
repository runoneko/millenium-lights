import { useEffect, useState } from 'react';
import { dateText, showPath, HUB, type Show, type Own, type Intent, type PublicEntry } from './domain';
import { search, years, entries } from './api';
import { showNavigationPath, type ShowOrigin } from './navigation';
import { useLoad } from './useLoad';
import { Suggestion } from './Suggestion';
import { Share } from './Share';
import { track } from '../lib/analytics';
import { FAN_IDENTITY } from '../config';
import type { Change } from './api';
export type Mutate = (input: Change) => Promise<boolean>;
export function Notice({ error, retry }: { error?: string; retry?: () => void }) {
  return error ? (
    <div role="alert">
      <p>{error}</p>
      {retry && <button onClick={retry}>Retry</button>}
    </div>
  ) : (
    <p className="diary-loading" role="status">
      Loading shows…
    </p>
  );
}
export function ShowCard({ show, children, origin }: { show: Show; children?: React.ReactNode; origin?: ShowOrigin }) {
  return (
    <article className="diary-row">
      <time dateTime={show.localDate}>
        <b>{dateText(show.localDate, { day: '2-digit' })}</b>
        {dateText(show.localDate, { month: 'short', year: 'numeric' })}
      </time>
      <div>
        <h3>
          {show.available ? (
            <a href={showNavigationPath(show.publicId, origin)}>
              {show.city} · {show.country}
            </a>
          ) : (
            show.city + ' · ' + show.country
          )}
        </h3>
        <p>
          {show.venue}{' '}
          {show.label || show.localTime
            ? '· ' + [show.label, show.localTime].filter(Boolean).join(' · ')
            : ''}
        </p>
        <small>
          {dateText(show.localDate, { weekday: 'long' })} · {show.tour || show.artist}
        </small>
        <p>
          {show.status}
          {!show.available ? ' · No longer listed' : ''}
        </p>
        {children}
      </div>
    </article>
  );
}
export function Browse({ upcoming }: { upcoming: boolean }) {
  const mode = upcoming ? 'upcoming' : 'browse';
  function saved(key: string) {
    try {
      return sessionStorage.getItem('ml_atlas_' + mode + '_' + key) || '';
    } catch {
      return '';
    }
  }
  const [query, setQuery] = useState(() => saved('query')),
    [year, setYear] = useState(() => saved('year')),
    [cursors, setCursors] = useState<unknown[]>([null]);
  useEffect(() => {
    try {
      sessionStorage.setItem('ml_atlas_' + mode + '_query', query);
      sessionStorage.setItem('ml_atlas_' + mode + '_year', year);
    } catch {}
  }, [mode, query, year]);
  const cursor = cursors[cursors.length - 1];
  const page = useLoad(
    JSON.stringify([mode, query, year, cursor]),
    (s) => search(mode, query, year ? +year : null, cursor, s),
    220,
  );
  const options = useLoad(mode, (s) => years(mode, s));
  return (
    <>
      <h1 className="view-title">{upcoming ? 'Upcoming Shows' : 'Browse Shows'}</h1>
      {upcoming && <p>Make a note of the shows you plan to attend.</p>}
      <div className="diary-filters">
        <label>
          Search shows
          <input
            type="search"
            maxLength={120}
            value={query}
            placeholder="Search by city, venue or tour"
            onChange={(e) => {
              setQuery(e.target.value);
              setCursors([null]);
            }}
            onBlur={() => {
              if (query) track('concert-search');
            }}
          />
        </label>
        <label>
          Year
          <select
            value={year}
            onChange={(e) => {
              setYear(e.target.value);
              setCursors([null]);
              track('concert-year-filter');
            }}
          >
            <option value="">All years</option>
            {options.value?.map((y) => (
              <option key={y}>{y}</option>
            ))}
          </select>
        </label>
      </div>
      {!page.value ? (
        <Notice error={page.error} retry={page.retry} />
      ) : (
        <>
          <p className="diary-meta" role="status">
            {page.value.items.length
              ? 'Page ' + cursors.length + ' · ' + page.value.items.length + ' performances'
              : query || year
                ? 'No shows match these filters.'
                : 'No verified performances are listed here yet.'}
          </p>
          {page.value.items.map((show, i) => (
            <div key={show.publicId}>
              {upcoming &&
                (!i || page.value.items[i - 1].localDate.slice(0, 7) !== show.localDate.slice(0, 7)) && (
                  <h3 className="calendar-month">
                    {dateText(show.localDate, { month: 'long', year: 'numeric' })}
                  </h3>
                )}
              <ShowCard key={show.publicId} show={show} origin={mode}>
                {upcoming && (
                  <p>
                    <a href={show.sourceUrl} rel="noreferrer">
                      Official source
                    </a>
                    {show.eligible === 'going' && (
                      <>
                        {' '}
                        · <a href={showNavigationPath(show.publicId, mode)}>I'm going</a>
                      </>
                    )}
                  </p>
                )}
              </ShowCard>
            </div>
          ))}
          <div>
            {cursors.length > 1 && (
              <button onClick={() => setCursors((c) => c.slice(0, -1))}>Previous page</button>
            )}
            {page.value.next && (
              <button onClick={() => setCursors((c) => [...c, page.value.next])}>Next page</button>
            )}
          </div>
        </>
      )}
      <Suggestion />
    </>
  );
}
export function PublicList({
  show,
  kind,
  refresh,
  report,
}: {
  show: Show;
  kind: 'names' | 'memories';
  refresh: number;
  report: (entry: PublicEntry) => void;
}) {
  const [pages, setPages] = useState<unknown[]>([null]),
    cursor = pages[pages.length - 1];
  const result = useLoad(JSON.stringify([show.publicId, kind, cursor, refresh]), (s) =>
    entries(show.publicId, kind, cursor, s),
  );
  const names = kind === 'names';
  return (
    <section>
      <h2>
        {names
          ? show.status === 'completed'
            ? 'Fans who were there'
            : 'Fans who are going'
          : 'Memories from this night'}
      </h2>
      {!result.value ? (
        <Notice error={result.error} retry={result.retry} />
      ) : (
        <>
          {names && (
            <p>
              {result.value.count} {result.value.count === 1 ? 'fan has' : 'fans have'} chosen to appear
              publicly. {show.status === 'completed' ? 'Self-reported attendance.' : 'Self-reported plans.'}
            </p>
          )}
          {!result.value.items.length && (
            <p>{names ? 'No public names on this page.' : 'No approved memories on this page yet.'}</p>
          )}
          {result.value.items.map((item) => (
            <div className="diary-row" key={item.entry}>
              <div>
                <strong>{item.name}</strong>
                {item.body && <p>{item.body}</p>}
                <button onClick={() => report(item)}>Report {names ? 'name' : 'memory'}</button>
              </div>
            </div>
          ))}
          {pages.length > 1 && <button onClick={() => setPages((p) => p.slice(0, -1))}>Previous</button>}
          {result.value.next && (
            <button onClick={() => setPages((p) => [...p, result.value.next])}>More {kind}</button>
          )}
        </>
      )}
    </section>
  );
}
export function Manage({
  item,
  name,
  approved,
  mutate,
  busy,
  compact = false,
}: {
  item: Own;
  name: string;
  approved: boolean;
  mutate: Mutate;
  busy: boolean;
  compact?: boolean;
}) {
  const { show, intent, memory } = item;
  const [body, setBody] = useState(memory?.body || ''),
    [share, setShare] = useState(false);
  const id = show.publicId;
  return (
    <section className={compact ? "diary-box diary-management-compact" : "diary-box"}>
      <fieldset disabled={busy}>
        {intent && (
          <>
            {!compact && <><h3>
              {name} {intent === 'going' ? 'is going' : 'was there'} 🩵
            </h3>
            <p role="status">Added to My Shows</p></>}
            {show.replacementId && <a href={showPath(show.replacementId)}>View replacement show</a>}
            {show.eligible !== intent && (
              <p>
                Saved {intent === 'going' ? 'plan' : 'attendance'} · {show.status}. Review this record in My
                Shows.
              </p>
            )}
            <label>
              <input
                type="checkbox"
                checked={item.visible}
                disabled={!item.visible && show.eligible !== intent}
                onChange={(e) =>
                  mutate({ p_op: 'visibility', p_id: id, p_intent: intent, p_visible: e.target.checked })
                }
              />{' '}
              {FAN_IDENTITY && intent==='attended' ? 'Share this attendance on the concert page and on my fan profile (if public)' : 'Show my name on this concert page'}
            </label>
            <p className="diary-meta">
              Optional for each show.{' '}
              {approved
                ? 'Only public entries count toward the list.'
                : 'Your name needs review before it can appear publicly.'}
            </p>
            {show.eligible === 'attended' && intent === 'attended' && (
              <button onClick={() => mutate({ p_op: 'favorite', p_id: item.favorite ? undefined : id })}>
                {item.favorite ? 'Clear Favorite Show' : 'Set as Favorite Show'}
              </button>
            )}
            {show.eligible === intent && (
              <button
                onClick={() => {
                  setShare(!share);
                  if (!share) track('concert-share-preview');
                }}
              >
                {share ? 'Close preview' : 'Share this show'}
              </button>
            )}
            <button
              onClick={() => {
                if (
                  confirm(
                    'Remove this show? Its favorite is cleared and any memory becomes a private draft.',
                  )
                )
                  mutate({ p_op: 'remove', p_id: id, p_intent: intent });
              }}
            >
              Remove from My Shows
            </button>
            {share && show.eligible === intent && <Share record={item} name={name} />}
          </>
        )}
        {((intent === 'attended' && show.eligible === 'attended') || memory) && (
          <section>
            <h3>Your memory</h3>
            {memory && <p role="status">Memory status · {memory.status}</p>}
            {intent === 'attended' && show.eligible === 'attended' && (
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  mutate({ p_op: 'memory', p_id: id, p_text: body, p_revision: memory?.revision || 0 });
                }}
              >
                <label>
                  Memory (up to 500 characters)
                  <textarea
                    value={body}
                    required
                    maxLength={500}
                    onChange={(e) => setBody(e.target.value)}
                  />
                </label>
                <p>
                  Your text and approved display name can appear publicly after review, including when your
                  attendance is private.
                </p>
                <button>Submit memory for review</button>
              </form>
            )}
            {memory?.status === 'draft' && (!intent || show.eligible !== 'attended') && (
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  mutate({ p_op: 'draft', p_id: id, p_text: body, p_revision: memory.revision });
                }}
              >
                <label>
                  Private draft
                  <textarea
                    required
                    maxLength={500}
                    value={body}
                    onChange={(e) => setBody(e.target.value)}
                  />
                </label>
                <button>Save private draft</button>
              </form>
            )}
            {memory && (
              <>
                {memory.status !== 'draft' && (!intent || show.eligible !== 'attended') && (
                  <p>{memory.body}</p>
                )}
                <button
                  onClick={() => {
                    if (confirm('Delete this memory?'))
                      mutate({ p_op: 'delete-memory', p_id: id, p_revision: memory.revision });
                  }}
                >
                  Delete memory
                </button>
              </>
            )}
          </section>
        )}
      </fieldset>
    </section>
  );
}
function SectionIcon({ section }: { section: string }) {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true" focusable="false">
      {section === 'map' ? <><circle cx="12" cy="12" r="9"/><ellipse cx="12" cy="12" rx="4" ry="9"/><path d="M3 12h18"/></> :
        section === 'browse' ? <><path d="M5 6h14M5 12h14M5 18h14"/><path d="M2 6h.01M2 12h.01M2 18h.01"/></> :
        section === 'upcoming' ? <><rect x="3" y="5" width="18" height="16" rx="2"/><path d="M7 3v4m10-4v4M3 10h18m-13 4h2m4 0h2m-8 3h2"/></> :
        <path d="M20.8 8.6c0 4.3-8.8 9.5-8.8 9.5S3.2 12.9 3.2 8.6a4.8 4.8 0 0 1 8.8-2.7 4.8 4.8 0 0 1 8.8 2.7Z"/>}
    </svg>
  );
}
export function Tabs({ tab }: { tab: string }) {
  return (
    <nav className="diary-tabs" aria-label="Concert sections">
      {[
        ['map', 'Map'],
        ['browse', 'Browse Shows'],
        ['upcoming', 'Upcoming Shows'],
        ['my-shows', 'My Shows'],
      ].map(([key, title]) => (
        <a
          key={key}
          className={'concert-section-' + key}
          aria-label={title}
          title={title}
          aria-current={tab === key ? 'page' : undefined}
          href={'/i-was-there' + (key === 'map' ? '' : '?tab=' + key)}
        >
          <SectionIcon section={key}/><span>{title}</span>
        </a>
      ))}
    </nav>
  );
}
