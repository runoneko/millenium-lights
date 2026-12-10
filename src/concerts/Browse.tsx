import { useEffect, useMemo, useState } from 'react';
import type { Show } from './domain';
import { useLoad } from './useLoad';
import { Suggestion } from './Suggestion';
import { track } from '../lib/analytics';
import { sectionPath } from './navigation';
import { CatalogTicket, CatalogIcon, catalogGroup, catalogGroupTitle } from './CatalogTicket';
import { Browse as BrowseServer, Notice } from './Views';
import { countryName, loadMode } from './venue';
import { tourStyle } from './tours';
import { PAGE, byMode, count, matches, type Filters } from './facets';

// Past and upcoming shows. The whole (small) catalogue of the mode is read once and filtered here, so the country,
// tour and year choices are built from the shows themselves: only places, tours and years that really have a show.
// If it cannot be read completely, the original server-paged list is used instead (never a partial answer).
export function Browse({ upcoming }: { upcoming: boolean }) {
  const mode = upcoming ? 'upcoming' : 'browse';
  const all = useLoad('all:' + mode, s => loadMode(mode, s));
  if (all.value?.complete) return <BrowseLocal upcoming={upcoming} rows={all.value.rows} />;
  if (all.error || all.value) return <BrowseServer upcoming={upcoming} />;
  return <section className="concert-catalog"><Heading upcoming={upcoming} /><Notice /></section>;
}

function Heading({ upcoming }: { upcoming: boolean }) {
  return <header className="catalog-heading">
    <h1>Shows</h1>
    <p>Find the nights you remember. Discover the ones to come.</p>
    <nav className="catalog-mode" aria-label="Show period">
      <a href={sectionPath('browse')} aria-current={!upcoming ? 'page' : undefined}>Past shows</a>
      <a href={sectionPath('upcoming')} aria-current={upcoming ? 'page' : undefined}>Upcoming shows</a>
    </nav>
  </header>;
}

function BrowseLocal({ upcoming, rows }: { upcoming: boolean; rows: Show[] }) {
  const mode = upcoming ? 'upcoming' : 'browse';
  const saved = (k: string) => { try { return sessionStorage.getItem('ml_atlas_' + mode + '_' + k) || ''; } catch { return ''; } };
  const sorted = useMemo(() => [...rows].sort(byMode(upcoming)), [rows, upcoming]);
  // Saved choices only count if the shows still contain them.
  const [f, setF] = useState<Filters>(() => {
    const q = saved('query'), y = saved('year'), c = saved('country'), t = saved('tour');
    return {
      query: q,
      year: rows.some(s => s.localDate.slice(0, 4) === y) ? y : '',
      country: rows.some(s => s.country === c) ? c : '',
      tour: rows.some(s => (s.tour || '') === t) ? t : '',
    };
  });
  const [shown, setShown] = useState(PAGE);
  useEffect(() => { try { for (const k of ['query', 'year', 'country', 'tour'] as const) sessionStorage.setItem('ml_atlas_' + mode + '_' + k, f[k]); } catch {} }, [mode, f]);
  const set = (patch: Partial<Filters>) => { setF(p => ({ ...p, ...patch })); setShown(PAGE); };

  const list = useMemo(() => sorted.filter(s => matches(s, f)), [sorted, f]);
  const years = useMemo(() => count(sorted, f, 'year', s => s.localDate.slice(0, 4)), [sorted, f]);
  const countries = useMemo(() => count(sorted, f, 'country', s => s.country), [sorted, f]);
  const tours = useMemo(() => count(sorted, f, 'tour', s => s.tour || null), [sorted, f]);
  const yearList = [...new Set([...years.keys(), ...(f.year ? [f.year] : [])])].sort((a, b) => upcoming ? a.localeCompare(b) : b.localeCompare(a));
  const countryList = [...new Set([...countries.keys(), ...(f.country ? [f.country] : [])])].sort((a, b) => countryName(a).localeCompare(countryName(b)));
  const tourList = [...new Set([...tours.keys(), ...(f.tour ? [f.tour] : [])])].sort((a, b) => (tours.get(b) || 0) - (tours.get(a) || 0) || a.localeCompare(b));
  const filtered = !!(f.query || f.year || f.country || f.tour);
  const clear = () => { setF({ query: '', year: '', country: '', tour: '' }); setShown(PAGE); };
  const visible = list.slice(0, shown);

  return (
    <section className="concert-catalog">
      <Heading upcoming={upcoming} />
      <div className="catalog-filters" role="group" aria-label="Filter shows">
        <label className="catalog-search-label">
          <span>Search shows</span>
          <span className="catalog-search-field">
            <CatalogIcon name="search" />
            <input type="search" maxLength={120} value={f.query} placeholder="City, venue or tour"
              onChange={e => set({ query: e.target.value })} onBlur={() => { if (f.query) track('concert-search'); }} />
            {f.query && <button className="catalog-clear-search" type="button" aria-label="Clear search" onClick={() => set({ query: '' })}><CatalogIcon name="close" /></button>}
          </span>
        </label>
        <label className="catalog-country">
          <span>Country</span>
          <select value={f.country} onChange={e => set({ country: e.target.value })}>
            <option value="">All countries ({countryList.length})</option>
            {countryList.map(c => <option key={c} value={c}>{countryName(c)} ({countries.get(c) || 0})</option>)}
          </select>
        </label>
        {tourList.length > 6 && <label className="catalog-country catalog-tour-select">
          <span>Tour</span>
          <select value={f.tour} onChange={e => { set({ tour: e.target.value }); track('concert-tour-filter'); }}>
            <option value="">All tours ({tourList.length})</option>
            {tourList.map(t => <option key={t} value={t}>{t} ({tours.get(t) || 0})</option>)}
          </select>
        </label>}
        {tourList.length > 1 && tourList.length <= 6 && <div className="catalog-facet catalog-tours" role="group" aria-label="Filter by tour">
          <span className="catalog-facet-title">Tour</span>
          <div>
            <button type="button" aria-pressed={!f.tour} onClick={() => set({ tour: '' })}>All tours</button>
            {tourList.map(t => <button type="button" key={t} aria-pressed={f.tour === t} style={tourStyle(t)}
              onClick={() => { set({ tour: f.tour === t ? '' : t }); track('concert-tour-filter'); }}>
              <i aria-hidden="true" />{t}<small>{tours.get(t) || 0}</small>
            </button>)}
          </div>
        </div>}
        {yearList.length > 1 && <div className="catalog-facet catalog-yearset" role="group" aria-label="Filter by year">
          <span className="catalog-facet-title">Year</span>
          <div>
            <button type="button" aria-pressed={!f.year} onClick={() => set({ year: '' })}>All years</button>
            {yearList.map(y => <button type="button" key={y} aria-pressed={f.year === y}
              onClick={() => { set({ year: f.year === y ? '' : y }); track('concert-year-filter'); }}>
              {y}<small>{years.get(y) || 0}</small>
            </button>)}
          </div>
        </div>}
        {filtered && <button type="button" className="catalog-reset" onClick={clear}>Clear filters</button>}
      </div>
      {!list.length ? (
        <div className="catalog-empty" role="status">
          <CatalogIcon name="calendar" />
          <h2>{filtered ? 'No matching shows' : upcoming ? 'No upcoming shows listed' : 'No past shows listed yet'}</h2>
          <p>{filtered ? 'Try another city, venue, tour or year.' : 'We’re adding documented performances as they become available.'}</p>
          {filtered && <button onClick={clear}>Clear filters</button>}
        </div>
      ) : (
        <>
          <p className="catalog-results" role="status">{list.length} {list.length === 1 ? 'show' : 'shows'}{f.tour ? <> · {f.tour}</> : null}{f.country ? <> · {countryName(f.country)}</> : null}{f.year ? <> · {f.year}</> : null}</p>
          <div className="catalog-list">
            {visible.map((show, i) => <div className="catalog-item" key={show.publicId}>
              {(!i || catalogGroup(visible[i - 1].localDate, upcoming) !== catalogGroup(show.localDate, upcoming)) && <h2 className="catalog-period">{catalogGroupTitle(show.localDate, upcoming)}</h2>}
              <CatalogTicket show={show} origin={mode} />
            </div>)}
          </div>
          {list.length > shown && <nav className="catalog-pagination" aria-label="More results">
            <button type="button" onClick={() => setShown(n => n + PAGE)}>Show {Math.min(PAGE, list.length - shown)} more <small>({list.length - shown} left)</small></button>
          </nav>}
        </>
      )}
      <aside className="catalog-suggestion">
        <div><h2>{upcoming ? 'Missing an upcoming show?' : 'Can’t find your night?'}</h2><p>Help us make the concert archive more complete.</p></div>
        <Suggestion />
      </aside>
    </section>
  );
}
