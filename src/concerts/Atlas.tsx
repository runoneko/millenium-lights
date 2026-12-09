import { useEffect, useRef, useState } from 'react';
import { configured, search } from './api';
import { dateText, showPath } from './domain';
import { useLoad } from './useLoad';
import { Notice } from './Views';
import { MPAL, type ModeName } from '../lib/palette';
import points from './venue-points.json';
import { SPHERE, HOMECOMING } from '../../scripts/tour';
import ids from '../../scripts/catalog/schedule-ids.json';
import history from '../../scripts/catalog/reviewed-history.json';
import 'maplibre-gl/dist/maplibre-gl.css';

type Performance = {
  venue: string;
  city: string;
  country: string;
  publicId: string;
  localDate: string;
  status: string;
  tour?: string;
};
type Venue = { name: string; city: string; country: string; point: number[]; shows: Performance[] };
const storage = 'ml_concert_atlas';
function restore() {
  try {
    return JSON.parse(sessionStorage.getItem(storage) || '{}') || {};
  } catch {
    return {};
  }
}
function remember(value: object) {
  try {
    sessionStorage.setItem(storage, JSON.stringify({ ...restore(), ...value }));
  } catch {}
}
async function catalog(signal: AbortSignal) {
  if (!configured())
    return [
      ...history.records,
      ...[SPHERE, ...HOMECOMING].flatMap((stop) =>
        stop.dates.map((localDate) => ({
          venue: stop.venue,
          city: stop.city,
          country: stop.country,
          publicId: ids[stop.id][localDate],
          localDate,
          status: 'scheduled',
          tour: stop.show,
        })),
      ),
    ];
  const pages = await Promise.all(
    ['browse', 'upcoming'].map(async (mode) => {
      const rows: Performance[] = [];
      let cursor: unknown = null;
      do {
        const page = await search(mode, '', null, cursor, signal);
        rows.push(...page.items);
        cursor = page.next;
      } while (cursor && !signal.aborted);
      return rows;
    }),
  );
  return pages.flat();
}
const hasUpcoming = (v: Venue) => v.shows.some((s) => s.status === 'scheduled');
export function Atlas({ lighting }: { lighting: ModeName }) {
  const loaded = useLoad('atlas', catalog);
  const [q, setQ] = useState<string>(() => restore().q || ''),
    [filter, setFilter] = useState<string>(() => restore().filter || 'All'),
    [selected, select] = useState<string>(() => restore().selected || '');
  const [expanded, expand] = useState(false);
  const groups = new Map<string, Venue>();
  for (const s of loaded.value || []) {
    const pos = points[s.venue];
    if (!pos || pos.city !== s.city) continue;
    const key = s.venue + ' · ' + s.city;
    if (!groups.has(key))
      groups.set(key, { name: s.venue, city: s.city, country: s.country, point: pos.point, shows: [] });
    groups.get(key).shows.push(s);
  }
  const venues = [...groups.values()].filter(
    (v) =>
      (filter === 'All' ||
        (filter === 'Upcoming' ? hasUpcoming(v) : v.shows.some((s) => s.status === 'completed'))) &&
      [v.city, v.name, v.country, ...v.shows.map((s) => s.tour)]
        .join(' ')
        .toLowerCase()
        .includes(q.trim().toLowerCase()),
  );
  const active = venues.find((v) => v.name === selected);
  function pick(name: string) {
    select(name);
    expand(false);
  }
  useEffect(() => remember({ q, filter, selected }), [q, filter, selected]);
  return (
    <>
      <Globe venues={venues} pick={pick} selected={active} lighting={lighting} />
      <section className="atlas-heading">
        <p className="overline">
          <i /> Backstreet Boys · Concert atlas
        </p>
        <h1>
          I Was There
        </h1>
        <p>Explore the venues. Find your night.</p>
      </section>
      <section className={'atlas-console ' + (expanded ? 'expanded' : '')}>
        <label className="atlas-search">
          <span aria-hidden="true">⌕</span>
          <input
            aria-label="Search concert venues"
            placeholder="Search a venue or city"
            value={q}
            onFocus={() => expand(true)}
            onChange={(e) => {
              setQ(e.target.value);
              expand(true);
            }}
          />
        </label>
        <div className="filters">
          {['All', 'Upcoming', 'Historical'].map((t) => (
            <button
              key={t}
              aria-pressed={filter === t}
              onClick={() => {
                setFilter(t);
                expand(true);
              }}
            >
              {t}
            </button>
          ))}
        </div>
        <button className="venue-toggle" aria-expanded={expanded} onClick={() => expand(!expanded)}>
          {venues.length} mapped venues <span>{expanded ? '−' : '+'}</span>
        </button>
        {expanded && (
          <div className="venue-list">
            {venues.map((v) => (
              <button key={v.name} onClick={() => pick(v.name)}>
                {v.city}
                <small>{v.name}</small>
              </button>
            ))}
            {!venues.length && <p>No matching venues.</p>}
          </div>
        )}
        {!loaded.value && <Notice error={loaded.error} retry={loaded.retry} />}
      </section>
      {active && (
        <section className="venue-sheet">
          <button className="close" aria-label="Close venue" onClick={() => pick('')}>
            ×
          </button>
          <p className="overline">
            {active.city} · {active.country}
          </p>
          <h2>{active.name}</h2>
          <div className="venue-shows">
            {[...active.shows]
              .sort((a, b) => a.localDate.localeCompare(b.localDate))
              .map((s) => (
                <a href={showPath(s.publicId)} key={s.publicId}>
                  <time>{dateText(s.localDate, { month: 'short', day: 'numeric', year: 'numeric' })}</time>
                  <small>{s.status === 'completed' ? 'Historical show' : s.status}</small> ↗
                </a>
              ))}
          </div>
        </section>
      )}
      <div className="legend">
        <i /> Upcoming <i /> Historical
      </div>
    </>
  );
}
function Globe({
  venues,
  pick,
  selected,
  lighting,
}: {
  venues: Venue[];
  pick: (s: string) => void;
  selected?: Venue;
  lighting: ModeName;
}) {
  const box = useRef<HTMLDivElement>(null),
    map = useRef<import('maplibre-gl').Map>(null),
    [ready, setReady] = useState(false),
    [error, setError] = useState(false);
  const initialLighting = useRef(lighting);
  const lastSelection = useRef<string>(restore().cameraLayout === 'centered-v2' && restore().cameraDesktop === (innerWidth > 700) ? restore().selected || '' : '');
  const current = useRef({ venues, pick });
  current.current = { venues, pick };
  const redraw = useRef<() => void>(null);
  useEffect(() => {
    let dead = false;
    const abort = new AbortController();
    (async () => {
      const [gl, topo] = await Promise.all([
        import('maplibre-gl'),
        fetch('/concert-atlas/countries.json', { signal: abort.signal }).then((r) => r.json()),
      ]);
      if (dead) return;
      const pal = MPAL[initialLighting.current],
        state = restore();
      const desktop = innerWidth > 700;
      // A centered desktop composition, with separate room for the title and actions.
      // Preserve the saved camera after the first visit to this layout.
      const sameCamera = state.cameraLayout === 'centered-v2' && state.cameraDesktop === desktop;
      const defaultZoom = desktop
        ? Math.max(.8, Math.min(2.1, 1.75 + Math.log2(Math.max(270, innerHeight - 285) / 615)))
        : 1.18;
      const m = (map.current = new gl.Map({
        container: box.current,
        center: sameCamera && state.center ? state.center : [-36, 39],
        zoom: sameCamera && typeof state.zoom === 'number' ? state.zoom : defaultZoom,
        minZoom: 0,
        maxZoom: 12,
        renderWorldCopies: false,
        attributionControl: false,
        style: {
          version: 8,
          projection: { type: 'globe' },
          sources: { land: { type: 'geojson', data: topo } },
          layers: [
            { id: 'ocean', type: 'background', paint: { 'background-color': pal.water } },
            { id: 'land', type: 'fill', source: 'land', paint: { 'fill-color': pal.land } },
            {
              id: 'borders',
              type: 'line',
              source: 'land',
              paint: { 'line-color': pal.admin0, 'line-opacity': 0.55, 'line-width': 0.7 },
            },
          ],
        },
      }));
      const padding = () => innerWidth <= 700
        ? { top: 0, bottom: 80, left: 0, right: 0 }
        : { top: 104, bottom: 156, left: 0, right: 0 };
      m.setPadding(padding());
      m.dragRotate.disable();
      m.touchZoomRotate.disableRotation();
      let markers: import('maplibre-gl').Marker[] = [];
      function draw() {
        markers.forEach((x) => x.remove());
        markers = [];
        const clusters: Venue[][] = [];
        for (const v of current.current.venues) {
          const pt = m.project(v.point as [number, number]);
          const near = clusters.find((g) => m.project(g[0].point as [number, number]).dist(pt) < 36);
          if (near) near.push(v);
          else clusters.push([v]);
        }
        for (const group of clusters) {
          const v = group[0],
            multi = group.length > 1,
            btn = document.createElement('button');
          btn.className = 'atlas-pin ' + (group.some(hasUpcoming) ? 'future' : 'past');
          if (group.some(hasUpcoming) && group.some((v) => v.shows.some((s) => s.status === 'completed')))
            btn.classList.add('mixed');
          btn.textContent = multi ? String(group.length) : '';
          btn.setAttribute('aria-label', multi ? 'Zoom into ' + group.length + ' venues' : v.name);
          const label = document.createElement('span');
          label.textContent = multi ? group.length + ' venues' : v.city;
          btn.appendChild(label);
          btn.onclick = () =>
            multi
              ? m.easeTo({
                  center: v.point as [number, number],
                  zoom: Math.min(12, m.getZoom() + 2),
                  duration: 300,
                })
              : current.current.pick(v.name);
          markers.push(new gl.Marker({ element: btn }).setLngLat(v.point as [number, number]).addTo(m));
        }
      }
      m.once('load', () => { if (!dead) setReady(true); });
      m.once('idle', () => box.current?.setAttribute('data-loaded', 'true'));
      redraw.current = draw;
      m.on('moveend', () => {
        remember({ center: m.getCenter().toArray(), zoom: m.getZoom(), cameraLayout: 'centered-v2', cameraDesktop: innerWidth > 700 });
        draw();
      });
      let wasDesktop = desktop;
      m.on('resize', () => {
        const isDesktop = innerWidth > 700;
        if (isDesktop !== wasDesktop) {
          wasDesktop = isDesktop;
          m.setPadding(padding());
        }
        draw();
      });
      draw();
    })().catch(() => {
      if (!dead) setError(true);
    });
    return () => {
      dead = true;
      abort.abort();
      map.current?.remove();
      redraw.current = undefined;
    };
  }, []);
  useEffect(() => {
    const m = map.current;
    if (!ready || !m) return;
    const pal = MPAL[lighting];
    const paint = () => {
      m.setPaintProperty('ocean', 'background-color', pal.water);
      m.setPaintProperty('land', 'fill-color', pal.land);
      m.setPaintProperty('borders', 'line-color', pal.admin0);
      // Same atmospheric palette as WorldMap, without loading its external tile style.
      try { m.setSky({ 'sky-color': pal.high, 'horizon-color': pal.fog, 'fog-color': pal.fog, 'sky-horizon-blend': .6, 'horizon-fog-blend': .6, 'fog-ground-blend': .7, 'atmosphere-blend': ['interpolate', ['linear'], ['zoom'], 0, .8, 6, .6, 10, 0] }); } catch { /* Older map engines can still recolor the land and water. */ }
      if (box.current) box.current.style.backgroundColor = pal.space;
    };
    paint();
  }, [ready, lighting]);
  useEffect(() => {
    redraw.current?.();
  }, [venues]);
  useEffect(() => {
    if (!ready) return;
    const moved = lastSelection.current !== selected?.name;
    lastSelection.current = selected?.name || '';
    if (moved && selected)
      map.current?.easeTo({
        center: selected.point as [number, number],
        duration: matchMedia('(prefers-reduced-motion: reduce)').matches ? 0 : 450,
      });
  }, [ready, selected?.name]);
  return (
    <>
      <div className="atlas-map" ref={box} aria-label="World map of concert venues" />
      <div className="map-tools">
        <button aria-label="Zoom in" onClick={() => map.current?.zoomIn()}>
          +
        </button>
        <button aria-label="Zoom out" onClick={() => map.current?.zoomOut()}>
          −
        </button>
      </div>
      {error && <p className="map-error">Map unavailable. Select a venue from the list.</p>}
    </>
  );
}
