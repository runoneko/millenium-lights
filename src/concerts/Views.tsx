import { fanId, fanPath } from '../lib/fanPublic';
import { useEffect, useState } from 'react';
import { dateText, type Show, type Own, type Intent, type PublicEntry } from './domain';
import { search, years, entries } from './api';
import { useLoad } from './useLoad';
import { ReportLink } from '../report/ReportLink';
import { sessionToken } from './api';
import { Share } from './Share';
import { track } from '../lib/analytics';
import { sectionPath, showLink, readNavigationState, writeNavigationState, restoreCursors, type Origin, type Section } from './navigation';
import { FAN_IDENTITY } from '../config';
import { COUNTRIES } from '../lib/countries';
import { CatalogTicket, CatalogIcon, catalogGroup, catalogGroupTitle } from './CatalogTicket';
import type { Change } from './api';
export type Mutate = (input: Change) => Promise<boolean>;
export function Notice({ error, retry }: { error?: string; retry?: () => void }) {
  return error ? (
    <div role="alert">
      <p>{error}</p>
      {retry && <button onClick={retry}>Retry</button>}
    </div>
  ) : (
    <div className="diary-loading" role="status"><span className="sr-only">Loading shows…</span><i aria-hidden="true"/><i aria-hidden="true"/><i aria-hidden="true"/></div>
  );
}
export function BackLink({ href, label }: { href: string; label: string }) {
  return <a className="concert-back" href={href}><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M19 12H5m6 6-6-6 6-6"/></svg><span>{label}</span></a>;
}
export function ShowCard({ show, children, origin }: { show: Show; children?: React.ReactNode; origin?: Origin | null }) {
  return (
    <article className="diary-row">
      <time dateTime={show.localDate}>
        <b>{dateText(show.localDate, { day: '2-digit' })}</b>
        {dateText(show.localDate, { month: 'short', year: 'numeric' })}
      </time>
      <div>
        <h3>
          {show.available ? (
            <a href={showLink(show.publicId, origin)}>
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
    [country, setCountry] = useState(() => {const c=saved('country'); return COUNTRIES.some(x=>x.c===c)?c:'';}),
    [cursors, setCursors] = useState<unknown[]>(() => {
      const state = readNavigationState<{query:string; year:string; country?:string; cursors:unknown} | null>('browse:' + mode, null);
      return state?.query === query && state?.year === year && (state?.country || '')===country ? restoreCursors(state.cursors) : [null];
    });
  useEffect(() => {
    try {
      sessionStorage.setItem('ml_atlas_' + mode + '_query', query);
      sessionStorage.setItem('ml_atlas_' + mode + '_year', year);
      sessionStorage.setItem('ml_atlas_' + mode + '_country', country);
    } catch {}
    writeNavigationState('browse:' + mode, { query, year, country, cursors });
  }, [mode, query, year, country, cursors]);
  const cursor = cursors[cursors.length - 1];
  const page = useLoad(
    JSON.stringify([mode, query, year, country, cursor]),
    (s) => search(mode, query, year ? +year : null, cursor, s, country || null),
    220,
  );
  const options = useLoad(mode, (s) => years(mode, s));
  const filtered = !!(query || year || country);
  const clearFilters = () => { setQuery(''); setYear(''); setCountry(''); setCursors([null]); };
  return (
    <section className="concert-catalog">
      <header className="catalog-heading">
        <h1>Concerts</h1>
        <p>Find the nights to remember.</p>
        <nav className="catalog-mode" aria-label="Show period">
          <a href={sectionPath('browse')} aria-current={!upcoming ? 'page' : undefined}>Past shows</a>
          <a href={sectionPath('upcoming')} aria-current={upcoming ? 'page' : undefined}>Upcoming shows</a>
        </nav>
      </header>
      <div className="catalog-filters" role="group" aria-label="Filter shows">
        <label className="catalog-search-label">
          <span>Search shows</span>
          <span className="catalog-search-field">
            <CatalogIcon name="search"/>
            <input
              type="search"
              maxLength={120}
              value={query}
              placeholder="City, venue or tour"
              onChange={(e) => { setQuery(e.target.value); setCursors([null]); }}
              onBlur={() => { if (query) track('concert-search'); }}
            />
            {query && <button className="catalog-clear-search" type="button" aria-label="Clear search" onClick={() => { setQuery(''); setCursors([null]); }}><CatalogIcon name="close"/></button>}
          </span>
        </label>
        <label className="catalog-year">
          <span>Year</span>
          <select value={year} onChange={(e) => { setYear(e.target.value); setCursors([null]); track('concert-year-filter'); }}>
            <option value="">All years</option>
            {year && !options.value?.includes(+year) && <option value={year}>{year}</option>}
            {options.value?.map(y => <option key={y}>{y}</option>)}
          </select>
        </label>
        <label className="catalog-country"><span>Country</span><select value={country} onChange={e=>{setCountry(e.target.value);setCursors([null]);}}><option value="">All countries</option>{COUNTRIES.map(c=><option key={c.c} value={c.c}>{c.n}</option>)}</select></label>
        {!!options.value?.length && <div className="catalog-years" role="group" aria-label="Jump to year">
          <button type="button" aria-pressed={!year} onClick={() => { setYear(''); setCursors([null]); }}>All</button>
          {options.value.map(y => <button type="button" key={y} aria-pressed={year === String(y)} onClick={() => { setYear(String(y)); setCursors([null]); track('concert-year-filter'); }}>{y}</button>)}
        </div>}
        {filtered && <button type="button" className="catalog-reset" onClick={clearFilters}>Clear filters</button>}
        {options.error && <div className="catalog-filter-error" role="status">Years unavailable. <button onClick={options.retry}>Retry</button></div>}
      </div>
      {!page.value ? (
        <div className="catalog-feedback">
          <Notice error={page.error} retry={page.retry} />
          {page.error && cursors.length > 1 && <button onClick={() => setCursors([null])}>Back to first page</button>}
        </div>
      ) : !page.value.items.length ? (
        <div className="catalog-empty" role="status">
          <CatalogIcon name="calendar"/>
          <h2>{filtered ? 'No matching shows' : upcoming ? 'No upcoming shows listed' : 'No past shows listed yet'}</h2>
          <p>{filtered ? 'Try another city, venue, tour or year.' : 'We’re adding documented performances as they become available.'}</p>
          {filtered && <button onClick={clearFilters}>Clear filters</button>}
          {cursors.length > 1 && <button onClick={() => setCursors([null])}>Back to first page</button>}
        </div>
      ) : (
        <>
          <p className="catalog-results" role="status">{page.value.items.length} {page.value.items.length === 1 ? 'show' : 'shows'} on this page{year ? <> · {year}</> : null}</p>
          <div className="catalog-list">
            {page.value.items.map((show, i) => <div className="catalog-item" key={show.publicId}>
              {(!i || catalogGroup(page.value.items[i - 1].localDate, upcoming) !== catalogGroup(show.localDate, upcoming)) && <h2 className="catalog-period">{catalogGroupTitle(show.localDate, upcoming)}</h2>}
              <CatalogTicket show={show} origin={mode}/>
            </div>)}
          </div>
          {(cursors.length > 1 || page.value.next) && <nav className="catalog-pagination" aria-label="Results pages">
            <button disabled={cursors.length === 1} onClick={() => { setCursors(c => c.slice(0, -1)); window.scrollTo({ top: 0, behavior: 'auto' }); }}><CatalogIcon name="left"/> Previous</button>
            <span>Page {cursors.length}</span>
            <button disabled={!page.value.next} onClick={() => { if (page.value.next) { setCursors(c => [...c, page.value.next]); window.scrollTo({ top: 0, behavior: 'auto' }); } }}>Next <CatalogIcon name="arrow"/></button>
          </nav>}
        </>
      )}
      <aside className="catalog-suggestion">
        <div><h2>{upcoming ? 'Missing an upcoming show?' : 'Can’t find your night?'}</h2><p>Help us make the concert archive more complete.</p></div>
        <ReportLink preset={{ entity: 'catalogue' }} label="Report a missing concert" getToken={sessionToken} />
      </aside>
    </section>
  );
}

export function PublicList({
  show,
  kind,
  refresh,
  report,
  reporting = false,
}: {
  show: Show;
  kind: 'names' | 'memories';
  refresh: number;
  reporting?: boolean;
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
              <div className="entry">
                <div className="entry-head">
                  {item.profile && fanId.test(item.profile) ? <a className="entry-name" href={fanPath(item.profile)}><strong>{item.name}</strong></a> : <strong>{item.name}</strong>}
                  {reporting && <button type="button" className="report-flag" onClick={() => report(item)} aria-label={`Report ${item.name}'s ${names ? 'name' : 'memory'}`} title={names ? 'Report name' : 'Report memory'}><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 21V4m0 0h11l-2 4 2 4H5"/></svg></button>}
                </div>
                {item.body && <p>{item.body}</p>}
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
  origin,
}: {
  item: Own;
  name: string;
  approved: boolean;
  mutate: Mutate;
  busy: boolean;
  origin?: Origin | null;
}) {
  const { show, intent, memory } = item;
  const [body, setBody] = useState(memory?.body || ''),
    [share, setShare] = useState(false);
  const id = show.publicId;
  return (
    <section className="diary-box">
      <fieldset disabled={busy}>
        {intent && (
          <>
            <h3>
              {name} {intent === 'going' ? 'is going' : 'was there'}
            </h3>
            <p role="status">Added to My Shows</p>
            {show.replacementId && <a href={showLink(show.replacementId, origin === 'venue' ? 'map' : origin)}>View replacement show</a>}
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
            <div className="diary-actions">
            {show.eligible === 'attended' && intent === 'attended' && (
              <button type="button" className="diary-chip" onClick={() => mutate({ p_op: 'favorite', p_id: item.favorite ? undefined : id })}>
                {item.favorite ? 'Clear Favorite Show' : 'Set as Favorite Show'}
              </button>
            )}
            {show.eligible === intent && (
              <button
                type="button"
                className="diary-chip"
                onClick={() => {
                  setShare(!share);
                  if (!share) track('concert-share-preview');
                }}
              >
                {share ? 'Close preview' : 'Share this show'}
              </button>
            )}
            <button
              type="button"
              className="diary-chip danger"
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
            </div>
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
                  Memory (up to 1000 characters)
                  <textarea
                    value={body}
                    required
                    maxLength={1000}
                    onChange={(e) => setBody(e.target.value)}
                  />
                </label>
                <p>
                  Your text and approved display name can appear publicly after review, including when your
                  attendance is private.
                </p>
                <button className="memory-submit">Submit for review</button>
                {memory?.status==='draft' && <button type="button" onClick={()=>mutate({p_op:'draft',p_id:id,p_text:body,p_revision:memory.revision})}>Save existing private draft</button>}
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
                    maxLength={1000}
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
                  type="button"
                  className="memory-delete"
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
export function SectionIcon({ section }: { section: string }) {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true" focusable="false">
      {section === 'map' ? <><circle cx="12" cy="12" r="9"/><ellipse cx="12" cy="12" rx="4" ry="9"/><path d="M3 12h18"/></> :
        section === 'browse' ? <path d="M4 5h16v5a2 2 0 0 0 0 4v5H4v-5a2 2 0 0 0 0-4V5ZM15 5v2m0 4v2m0 4v2"/> :
        section === 'upcoming' ? <><rect x="3" y="5" width="18" height="16" rx="2"/><path d="M7 3v4m10-4v4M3 10h18m-13 4h2m4 0h2m-8 3h2"/></> :
        <path d="M20.8 8.6c0 4.3-8.8 9.5-8.8 9.5S3.2 12.9 3.2 8.6a4.8 4.8 0 0 1 8.8-2.7 4.8 4.8 0 0 1 8.8 2.7Z"/>}
    </svg>
  );
}
/** I Was There sections, shown as small icons in the top toolbar next to the calendar. Plain links: direct URLs and back/forward keep working. */
export function SectionLinks({ tab, isDetail = false }: { tab: string; isDetail?: boolean }) {
  return <>{([['map', 'Explore', 'Explore the concert map'], ['browse', 'Concerts', 'Concerts'], ['my-shows', 'My Shows', 'My Shows']] as const).map(([key, title, label]) => {
    const on = tab === key || (key === 'browse' && tab === 'upcoming');
    return <a key={key} className={'rankbtn section-link concert-section-' + key} aria-label={label} title={title}
      aria-current={on ? (isDetail ? 'location' : 'page') : undefined} href={sectionPath(key)}>
      <SectionIcon section={key}/><span>{title}</span>
    </a>;
  })}</>;
}
