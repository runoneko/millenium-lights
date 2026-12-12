import { useEffect, useMemo, useRef, useState } from 'react';
import { dateText } from './domain';
import { showLink } from './navigation';
import { useLoad } from './useLoad';
import { Notice } from './Views';
import { LocateIcon } from '../components/Icons';
import { MPAL, hex, mixPal, type Pal, type ModeName } from '../lib/palette';
import { BLUE, CONFIG } from '../config';
import { LightClusters, pickLevel } from '../lib/cluster';
import { isMobileWidth, reducedMotion } from '../lib/util';
import { CENT, guessCountry } from '../lib/countries';
import points from './venue-points.json';
import { venuePoints } from './api';
import { XmasSnow, useFestive } from '../components/XmasDay';
import { catalog, catalogProgress, countryName, nextPerformance, onCatalogProgress, staleCatalog, venuePath, type Performance } from './venue';
import 'maplibre-gl/dist/maplibre-gl.css';

type Venue = { name: string; city: string; country: string; point: number[]; shows: Performance[] };
const FILTERS = ['All', 'Upcoming', 'Historical'] as const;
type VenueFilter = (typeof FILTERS)[number];
const storage = 'ml_concert_atlas';
// Invalidate only the old overview camera; keep the filter and selected venue.
const CAMERA_LAYOUT = 'homepage-v4';
// Open like the homepage globe. Keep the person's last view (camera and open venue) only when they come back to the
// atlas: browser Back, or from a venue or show page opened from here. Otherwise every visit starts the same way.
const RETURNING = (() => {
  try {
    const nav = performance.getEntriesByType('navigation')[0] as PerformanceNavigationTiming | undefined;
    const back = nav?.type === 'back_forward' || sessionStorage.getItem('ml_atlas_return') === '1';
    sessionStorage.removeItem('ml_atlas_return');
    return back;
  } catch { return false; }
})();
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
const hasUpcoming = (v: Venue) => v.shows.some((s) => s.status === 'scheduled');
// Concert-only adapter of the original WorldMap renderer. Same OpenFreeMap basemap,
// palette, geographic clustering and four light layers; no DOM venue markers.
// Keep the original homepage module unchanged.
const LOOK = {
  clusterRadius: 22,   // px: lights closer than this on screen merge into one cluster
  halo: .8,            // outer glow and its dark shade: -20 %
  core: .88,           // bright centre and inner glow: -12 %
  clusterMax: 2.4,     // a big cluster is at most 2.4x the size of a single light (was 2.8x)
  clusterGrowth: .25,  // how fast clusters grow with their number of lights (log scale)
};
/** Clusters up to this level; above it every light is shown on its own. */
const CLUSTER_MAX = 10;
/**
 * The zoom used to pick the clustering level. On MapLibre's globe the map zoom changes when the centre moves
 * north or south (the globe keeps its size), which used to regroup every cluster during a simple drag.
 * Undoing that correction gives a number that only changes when the visitor really zooms. It's referred to
 * 35° (between Mexico, Europe and South America) so clusters keep roughly the size they had.
 * Mapbox's globe doesn't do this, so there the map zoom is used as is.
 */
const REF_LAT = 35;
const latFactor = (lat: number) => Math.log2(Math.cos((REF_LAT * Math.PI) / 180) / Math.max(.05, Math.cos((lat * Math.PI) / 180)));
const levelZoom = (zoom: number, lat: number) => (zoom + latFactor(lat));
const mapZoomFor = (lvlZoom: number, lat: number) => (lvlZoom - latFactor(lat));
const rgba = (h: string, a: number) => { const [r, g, b] = hex(h); return `rgba(${r},${g},${b},${a})`; };

function createAtlasRenderer(m: any) {
  const paint = { current: [] as [string, string, string][] };
  const clusters = new LightClusters(LOOK.clusterRadius, CLUSTER_MAX);
  let level = -1;
  let count = 0;
  let whiteExpr: any = null, colorExpr: any = null;
  function update(venues: Venue[]) {
    count = venues.length;
    clusters.load(venues.map(v => ({ id: v.name, lon: v.point[0], lat: v.point[1], color: hasUpcoming(v) ? 'blue' : 'white' })));
    showLevel(true);
  }
  function showLevel(force = false) {
    const next = pickLevel(level, levelZoom(m.getZoom(), m.getCenter().lat));
    if (next === level && !force) return;
    level = next;
    m.getSource('ml-lights')?.setData(clusters.features(level));
  }
  function paintMap(P: Pal) {
    const boost = Math.min(1, Math.log10(count + 1) / 6);
    const val: Pal = { ...P, glowLine: rgba(P.glow, P.glowA * (1 + boost)), waterLabel: rgba(P.label, .7) };
    for (const [id, prop, key] of paint.current) { try { m.setPaintProperty(id, prop, val[key]); } catch { /* layer unavailable */ } }
    try { m.setSky({ 'sky-color': P.high, 'horizon-color': P.fog, 'fog-color': P.fog, 'sky-horizon-blend': .6, 'horizon-fog-blend': .6, 'fog-ground-blend': .7, 'atmosphere-blend': ['interpolate', ['linear'], ['zoom'], 0, .8, 6, .6, 10, 0] }); } catch { /* older engines */ }
    m.getContainer().style.background = P.space;
    m.setPaintProperty('ml-glow', 'circle-opacity', Math.min(1, .5 * P.gain * (1 + boost * .3)));
    m.setPaintProperty('ml-mid', 'circle-opacity', Math.min(1, .8 * P.gain));
    m.setPaintProperty('ml-shade', 'circle-opacity', P.ring);
  }
  function classifyStyle() {
    paint.current = [];
    // Mapbox Streets and OpenMapTiles (OpenFreeMap) layer names are both recognized.
    const hide = /poi|transit|airport|aerodrome|ferry|aerialway|natural-point|road-exit|road-number-shield|road_shield|highway-shield|shield|oneway|golf|ski|path-pedestrian-label|building-number|block-number|housenumber|landuse-label|mountain_peak|railway|rail/;
    for (const l of m.getStyle().layers) {
      if (l.id.startsWith('ml-')) continue;
      const sl = l['source-layer'] || '', id = l.id;
      if (hide.test(id)) { m.setLayoutProperty(id, 'visibility', 'none'); continue; }
      // MapLibre/OpenFreeMap: a clean map like before — no roads, railways, airports or land-use patches
      if ((/^(transportation|transportation_name|aeroway|landuse|landcover|park)$/.test(sl) || /highway|road|bridge|tunnel|aeroway|landuse|landcover|park|wood|grass|ice|sand/.test(id))) {
        m.setLayoutProperty(id, 'visibility', 'none'); continue;
      }
      if (l.type === 'line' && (sl === 'boundary' || /boundary/.test(id))) dropMaritime(m, id);
      if ((sl === 'waterway' || /waterway|river/.test(id))) { try { m.setLayerZoomRange(id, Math.max(8, l.minzoom || 0), l.maxzoom ?? 24); } catch { /* ignore */ } }
      if (l.type === 'background') paint.current.push([id, 'background-color', 'land']);
      else if (l.type === 'fill') {
        if (sl === 'water' || /water/.test(id)) paint.current.push([id, 'fill-color', 'water']);
        else if (sl === 'building' || /building/.test(id)) paint.current.push([id, 'fill-color', 'building']);
        else if (/landuse|landcover|park|national/.test(sl + id)) paint.current.push([id, 'fill-color', 'park']);
        else paint.current.push([id, 'fill-color', 'land']);
        try { m.setPaintProperty(id, 'fill-outline-color', 'rgba(0,0,0,0)'); } catch { /* ignore */ }
      } else if (l.type === 'fill-extrusion') paint.current.push([id, 'fill-extrusion-color', 'building']);
      else if (l.type === 'line') {
        if (sl === 'admin' || sl === 'boundary' || /admin|boundary/.test(id)) paint.current.push([id, 'line-color', /-bg/.test(id) ? 'glowLine' : /admin-0|country|_2\b|level.?2|disputed/.test(id) ? 'admin0' : 'admin1']);
        else if (sl === 'waterway' || /waterway|water/.test(id)) paint.current.push([id, 'line-color', 'water']);
        else if (/motorway|trunk|primary|major/.test(id)) paint.current.push([id, 'line-color', 'roadMajor']);
        else paint.current.push([id, 'line-color', 'road']);
      } else if (l.type === 'symbol') {
        try { m.setPaintProperty(id, 'icon-opacity', 0); } catch { /* ignore */ }
        tameLabel(m, l, sl);
        const major = /country|continent|state|settlement-major|settlement-label|place-city|place_city|city/.test(id);
        paint.current.push([id, 'text-color', /water|marine/.test(id) ? 'waterLabel' : major ? 'labelMajor' : 'label']);
        paint.current.push([id, 'text-halo-color', 'halo']);
      } else if (l.type === 'hillshade') m.setLayoutProperty(id, 'visibility', 'none');
    }
  }

  /** OpenFreeMap: hide borders drawn at sea (territorial waters around coasts and islands) and keep
   *  state/province borders for when you zoom in; country borders on land stay as they are. */
  function dropMaritime(m: any, id: string) {
    const LEG = ['==', '!=', '<', '<=', '>', '>=', 'in', '!in'];
    // style filters come in two syntaxes (old "legacy" and newer expressions) that can't be mixed
    const legacy = (f: any): boolean => Array.isArray(f) && (
      ['all', 'any', 'none'].includes(f[0]) ? f.slice(1).some(legacy) : f[0] === '!has' || (LEG.includes(f[0]) && typeof f[1] === 'string'));
    try {
      const f = m.getFilter(id);
      const notSea = legacy(f) ? ['!=', 'maritime', 1] : ['!=', ['get', 'maritime'], 1];
      m.setFilter(id, f ? ['all', f, notSea] : notSea);
    } catch { /* keep the layer as it is */ }
    // state/province borders (admin level 3 and up) fade in only from zoom 5–6.5; country borders always show
    try {
      m.setPaintProperty(id, 'line-opacity', ['interpolate', ['linear'], ['zoom'],
        5, ['case', ['<=', ['to-number', ['get', 'admin_level'], 2], 2], 1, 0],
        6.5, 1]);
    } catch { /* ignore */ }
  }

  /**
   * OpenFreeMap labels: English names only, and fewer of them when zoomed out — like the Mapbox look:
   * continents on the globe, countries from zoom 3, cities from 4.5, states/provinces and small places only up close.
   */
  function tameLabel(m: any, l: any, sl: string) {
    const id = l.id;
    const raw = ['coalesce', ['get', 'name:en'], ['get', 'name_en'], ['get', 'name:latin'], ['get', 'name']];
    // "Valladolid City" → "Valladolid", "Murcia City" → "Murcia"; names where "City" belongs stay whole
    const KEEP = ['Mexico City', 'Guatemala City', 'Panama City', 'Kuwait City', 'Vatican City', 'Ho Chi Minh City', 'Quezon City',
      'Salt Lake City', 'Oklahoma City', 'Kansas City', 'New York City', 'Atlantic City', 'Carson City', 'Jersey City', 'Quebec City', 'Cebu City', 'Davao City'];
    const len = ['length', ['to-string', raw]];
    const en = ['case',
      ['all', ['>', len, 5], ['==', ['slice', ['to-string', raw], ['-', len, 5]], ' City'], ['!', ['in', ['to-string', raw], ['literal', KEEP]]]],
      ['slice', ['to-string', raw], 0, ['-', len, 5]],
      raw];
    try { if (m.getLayoutProperty(id, 'text-field') !== undefined) m.setLayoutProperty(id, 'text-field', en); } catch { /* not a text layer */ }
    // only ever raise the zoom at which a label appears; keep the style's own upper limit
    const from = (z: number) => { try { m.setLayerZoomRange(id, Math.max(z, l.minzoom || 0), l.maxzoom ?? 24); } catch { /* ignore */ } };
    if (sl === 'place' || /place/.test(id)) {
      if (/continent/.test(id)) m.setLayoutProperty(id, 'visibility', 'none');          // drawn by us instead
      else if (/country/.test(id)) from(3);
      else if (/state|province/.test(id)) from(6);
      else if (/capital|city/.test(id)) from(4.5);
      else from(8);                                                                        // towns, villages, suburbs…
    } else if (sl === 'transportation_name' || /road|highway|street/.test(id)) from(11);
  }

  /** Continent names on the globe (OpenFreeMap has none at this zoom). Same spaced capitals as before. */
  function addContinentLabels() {
    const C: [string, number, number][] = [['North America', -100, 46], ['South America', -60, -14], ['Europe', 16, 53], ['Africa', 19, 6], ['Asia', 92, 46], ['Oceania', 135, -24]];
    m.addSource('ml-continents', { type: 'geojson', data: { type: 'FeatureCollection', features: C.map(([n, x, y]) => ({ type: 'Feature', properties: { n }, geometry: { type: 'Point', coordinates: [x, y] } })) } });
    m.addLayer({
      id: 'ml-continent', type: 'symbol', source: 'ml-continents', maxzoom: 3,
      layout: { 'text-field': ['get', 'n'], 'text-font': ['Noto Sans Bold'], 'text-size': 13, 'text-transform': 'uppercase', 'text-letter-spacing': .12, 'text-max-width': 8 },
      paint: { 'text-color': '#D5E3F8', 'text-halo-color': '#0B0E1C', 'text-halo-width': 1.2, 'text-opacity': .85 },
    });
    paint.current.push(['ml-continent', 'text-color', 'labelMajor'], ['ml-continent', 'text-halo-color', 'halo']);
  }

  function addLightLayers() {
    m.addSource('ml-lights', { type: 'geojson', data: clusters.features(0) });
    const F = ['case', ['has', 'point_count'], ['min', LOOK.clusterMax, ['+', 1, ['*', LOOK.clusterGrowth, ['ln', ['get', 'point_count']]]]], 1];
    const white = ['case', ['has', 'point_count'], ['>', ['*', 2, ['get', 'w']], ['get', 'point_count']], ['==', ['get', 'c'], 'w']];
    const colr = ['case', white, '#e9f3ff', BLUE];
    whiteExpr = white; colorExpr = colr;
    const size = (k: number, a: number, b: number, c: number, d: number) => ['interpolate', ['linear'], ['zoom'], 0, ['*', a * k, F], 5, ['*', b * k, F], 10, ['*', c * k, F], 16, ['*', d * k, F]];
    const base = { source: 'ml-lights', type: 'circle' };
    m.addLayer({ ...base, id: 'ml-shade', paint: { 'circle-radius': size(LOOK.halo, 7, 9, 12, 15), 'circle-color': '#08101f', 'circle-blur': 1, 'circle-opacity': 0 } });
    m.addLayer({ ...base, id: 'ml-glow', paint: { 'circle-radius': size(LOOK.halo, 13, 17, 24, 30), 'circle-color': colr, 'circle-blur': 1, 'circle-opacity': .5 } });
    m.addLayer({ ...base, id: 'ml-mid', paint: { 'circle-radius': size(LOOK.core, 4.2, 5.4, 7.5, 9.5), 'circle-color': colr, 'circle-blur': .7, 'circle-opacity': .8 } });
    m.addLayer({ ...base, id: 'ml-core', paint: { 'circle-radius': size(LOOK.core, 1.7, 2.1, 2.8, 3.4), 'circle-color': '#ffffff', 'circle-blur': .2 } });
    m.on('mouseenter', 'ml-glow', () => { m.getCanvas().style.cursor = 'pointer'; });
    m.on('mouseleave', 'ml-glow', () => { m.getCanvas().style.cursor = ''; });
  }
  function initialize() {
    classifyStyle();
    addContinentLabels();
    addLightLayers();
    m.on('move', () => showLevel());
  }
  function tapAt(pt: { x: number; y: number }, pick: (name: string) => void) {
    const r = isMobileWidth() ? 20 : 14;
    const fs = m.queryRenderedFeatures([[pt.x-r, pt.y-r], [pt.x+r, pt.y+r]], { layers: ['ml-glow'] });
    if (!fs.length) { pick(''); return; }
    const near = fs.map((f: any) => { const p = m.project(f.geometry.coordinates); return [Math.hypot(p.x-pt.x,p.y-pt.y), f] as [number,any]; }).sort((a: any,b: any) => a[0]-b[0]);
    const f = near[0][1];
    if (f.properties.cluster) {
      pick('');
      const ll = f.geometry.coordinates;
      const z = mapZoomFor(clusters.expansionZoom(f.properties.cluster_id) + .5, ll[1]);
      m.easeTo({ center: ll, zoom: Math.min(16, Math.max(z, m.getZoom()+.5)), duration: reducedMotion() ? 0 : 400 });
    } else {
      pick(f.properties.id);
    }
  }
  // Christmas: upcoming shows glow red, past ones green (the same split as blue and white).
  function setFestive(on: boolean) {
    if (!whiteExpr) return;
    const c = on ? ['case', whiteExpr, '#7be39a', '#ff5a64'] : colorExpr;
    for (const id of ['ml-glow', 'ml-mid']) { try { m.setPaintProperty(id, 'circle-color', c); } catch { /* layer not ready */ } }
  }
  return { initialize, update, paintMap, tapAt, setFestive };
}

export function Atlas({ lighting }: { lighting: ModeName }) {
  const loaded = useLoad('atlas', catalog);
  // Until the full catalogue arrives: draw a recent saved copy at once, then each page as it comes in.
  const [early, setEarly] = useState(() => { const s = staleCatalog(); return s.length ? s : catalogProgress(); });
  useEffect(() => onCatalogProgress(() => setEarly(e => { const p = catalogProgress(); return p.length > e.length ? p : e; })), []);
  const [filter, setFilter] = useState<VenueFilter>(() => {
    const saved = restore().filter;
    return FILTERS.includes(saved) ? saved : 'All';
  }),
    [selected, select] = useState<string>(() => (RETURNING && restore().selected) || '');
  const dbPoints = useLoad('atlas-points', venuePoints);   // a failure here only means fewer venues on the map
  const pointMap = useMemo(() => new Map((dbPoints.value || []).map((v) => [v.venue + '\u0000' + v.city, v.point] as [string, [number, number]])), [dbPoints.value]);
  const venues = useMemo(() => {
    const groups = new Map<string, Venue>();
    for (const s of (loaded.value || early) as Performance[]) {
      const curated = points[s.venue];
      const point = curated && curated.city === s.city ? curated.point : pointMap.get(s.venue + '\u0000' + s.city);   // curated file first, then approved Wikidata points from the database
      if (!point) continue;
      const key = s.venue + ' · ' + s.city;
      if (!groups.has(key))
        groups.set(key, { name: s.venue, city: s.city, country: s.country, point, shows: [] });
      groups.get(key).shows.push(s);
    }
    return [...groups.values()].filter(
      (v) =>
        (filter === 'All' ||
          (filter === 'Upcoming' ? hasUpcoming(v) : v.shows.some((s) => s.status === 'completed'))),
    );
  }, [loaded.value, early, filter, pointMap]);
  const active = venues.find((v) => v.name === selected);
  const next = active ? nextPerformance(active.shows) : undefined;
  const sheet = useRef<HTMLElement>(null);
  useEffect(() => {
    if (!active) return;
    const outside = (event: MouseEvent) => {
      const target = event.target;
      if (!(target instanceof Element) || sheet.current?.contains(target)) return;
      // MapLibre resolves map clicks itself: a venue replaces the current one,
      // a cluster expands, and empty space dismisses. Never dismiss first.
      if (target.closest('.atlas-map')) return;
      select('');
    };
    const escape = (event: KeyboardEvent) => {
      if (event.key === 'Escape' && !event.defaultPrevented && !document.querySelector('dialog[open]')) select('');
    };
    document.addEventListener('click', outside, true);
    window.addEventListener('keydown', escape);
    return () => {
      document.removeEventListener('click', outside, true);
      window.removeEventListener('keydown', escape);
    };
  }, [active]);
  function pick(name: string) {
    select(name);
  }
  useEffect(() => remember({ q: '', filter, selected }), [filter, selected]);
  return (
    <>
      <Globe venues={venues} pick={pick} selected={active} lighting={lighting} filter={filter}
        onFilter={(next) => { setFilter(next); select(''); }} />
      {!loaded.value && loaded.error && <div className="atlas-catalog-status"><Notice error={loaded.error} retry={loaded.retry} /></div>}
      {active && (
        <section ref={sheet} className="venue-sheet venue-summary" aria-label={active.name}>
          <button type="button" className="close" aria-label="Close venue" onClick={() => pick('')}>
            <svg viewBox="0 0 24 24" aria-hidden="true"><path d="m6 6 12 12M18 6 6 18"/></svg>
          </button>
          <p className="overline">{active.city} · {countryName(active.country)}</p>
          <h2>{active.name}</h2>
          {next ? (
            <div className="venue-next">
              <p className="venue-kicker">Next show</p>
              <a className="venue-next-date" href={showLink(next.publicId, 'map')}>
                <time dateTime={next.localDate}>{dateText(next.localDate)}</time>
                <svg viewBox="0 0 24 24" aria-hidden="true"><path d="m9 6 6 6-6 6"/></svg>
              </a>
              {next.tour && <p className="venue-next-tour">{next.tour}</p>}
            </div>
          ) : <p className="venue-no-next">No upcoming shows listed.</p>}
          <a className="venue-link" href={venuePath(active)}>
            View venue <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 12h14m-6-6 6 6-6 6"/></svg>
          </a>
        </section>
      )}
    </>
  );
}
function Globe({
  venues,
  pick,
  selected,
  lighting,
  filter,
  onFilter,
}: {
  venues: Venue[];
  pick: (s: string) => void;
  selected?: Venue;
  lighting: ModeName;
  filter: VenueFilter;
  onFilter: (filter: VenueFilter) => void;
}) {
  const box = useRef<HTMLDivElement>(null),
    map = useRef<import('maplibre-gl').Map>(null),
    [ready, setReady] = useState(false),
    [error, setError] = useState(false);
  const currentLighting = useRef(lighting);
  currentLighting.current = lighting;
  const renderer = useRef<ReturnType<typeof createAtlasRenderer> | null>(null);
  const lastPalette = useRef<Pal | null>(null);
  const lastSelection = useRef<string>(RETURNING && restore().cameraLayout === CAMERA_LAYOUT && restore().cameraDesktop === (innerWidth >= 760) ? restore().selected || '' : '');
  const current = useRef({ venues, pick });
  current.current = { venues, pick };
  const redraw = useRef<() => void>(null);
  const festive = useFestive();
  useEffect(() => {
    let dead = false;
    (async () => {
      const gl = await import('maplibre-gl');
      if (dead || !box.current) return;
      const state = restore();
      const desktop = innerWidth >= 760;
      // A centered desktop composition, with separate room for the title and actions.
      // Preserve the saved camera after the first visit to this layout.
      const sameCamera = RETURNING && state.cameraLayout === CAMERA_LAYOUT && state.cameraDesktop === desktop;
      // Match WorldMap's country-centred opening view and its .95 / 1.55
      // overview zoom. Fit only on unusually narrow or short viewports.
      const c = CENT[guessCountry()] || [10, 25];
      const homeCenter: [number, number] = [c[0], Math.max(-15, Math.min(35, c[1]))];
      const overviewZoom = () => {
        const w = box.current?.clientWidth || innerWidth;
        const h = box.current?.clientHeight || innerHeight;
        const mobile = isMobileWidth();
        const fit = Math.min(1, w / (mobile ? 360 : 760), h / (mobile ? 530 : 650));
        return Math.max(.6, (mobile ? .95 : 1.55) + Math.log2(fit));
      };
      const defaultZoom = overviewZoom();
      const m = (map.current = new gl.Map({
        container: box.current,
        center: sameCamera && state.center ? state.center : homeCenter,
        zoom: sameCamera && typeof state.zoom === 'number' ? state.zoom : defaultZoom,
        minZoom: .6,
        maxZoom: 18,
        renderWorldCopies: false,
        attributionControl: false,
        dragRotate: false,
        pitchWithRotate: false,
        touchPitch: false,
        style: CONFIG.MAP_STYLE_URL,
      }));
      // As on the homepage, render attribution once in our own accessible
      // footer instead of MapLibre's native overlapping compact controls.
      const padding = () => {
        const frame = box.current?.getBoundingClientRect();
        const title = document.querySelector('.concert-atlas-brand')?.getBoundingClientRect();
        const height = frame?.height || innerHeight;
        const top = Math.max(0, Math.round((title?.bottom ?? 105) - (frame?.top ?? 0) + 4));
        const nav = 4;   // the section tabs now live in the top toolbar; nothing covers the lower edge
        // Reserve the same lower visual region as the lights homepage, rather
        // than centring the globe in the oversized area above a single nav row.
        const reserve = isMobileWidth()
          ? Math.min(270, Math.max(150, Math.round(height * .34)))
          : Math.min(215, Math.max(112, Math.round(height * .23)));
        const bottom = Math.max(nav, Math.min(reserve, Math.max(nav, height - top - 120)));
        return { top, bottom, left: 0, right: 0 };
      };
      m.dragRotate.disable();
      m.touchZoomRotate.disableRotation();
      m.on('style.load', () => {
        if (dead) return;
        try {
          m.setProjection({ type: 'globe' });
          m.setPadding(padding());
          const r = createAtlasRenderer(m);
          renderer.current = r;
          r.initialize();
          r.update(current.current.venues);
          lastPalette.current = MPAL[currentLighting.current];
          r.paintMap(lastPalette.current);
          redraw.current = () => {
            r.update(current.current.venues);
            r.paintMap(lastPalette.current || MPAL[currentLighting.current]);
          };
          setReady(true);
          setError(false);
        } catch (e) {
          console.error('Concert map style initialization failed', e);
          setError(true);
        }
      });
      m.on('error', () => { if (!renderer.current && !dead) setError(true); });
      m.on('click', e => {
        if (redraw.current) renderer.current?.tapAt(e.point, name => {
          if (!name || current.current.venues.some(v => v.name === name)) current.current.pick(name);
        });
      });
      m.once('idle', () => box.current?.setAttribute('data-loaded', 'true'));
      m.on('moveend', () => {
        remember({ center: m.getCenter().toArray(), zoom: m.getZoom(), cameraLayout: CAMERA_LAYOUT, cameraDesktop: innerWidth >= 760 });
      });
      let wasDesktop = desktop;
      m.on('resize', () => {
        const isDesktop = innerWidth >= 760;
        m.setPadding(padding());
        if (isDesktop !== wasDesktop) {
          wasDesktop = isDesktop;
          m.setZoom(overviewZoom());
        }
      });
    })().catch(() => {
      if (!dead) setError(true);
    });
    return () => {
      dead = true;
      map.current?.remove();
      map.current = null;
      renderer.current = null;
      redraw.current = undefined;
    };
  }, []);
  useEffect(() => { if (ready) renderer.current?.setFestive(festive); }, [ready, festive]);
  useEffect(() => {
    const r = renderer.current;
    if (!ready || !r) return;
    const to = MPAL[lighting], from = lastPalette.current;
    if (!from || from === to || reducedMotion()) {
      lastPalette.current = to;
      r.paintMap(to);
      return;
    }
    let i = 0;
    const timer = window.setInterval(() => {
      const x = ++i / 12;
      lastPalette.current = mixPal(from, to, x*x*(3-2*x));
      r.paintMap(lastPalette.current);
      if (i >= 12) { window.clearInterval(timer); lastPalette.current = to; }
    }, 60);
    return () => window.clearInterval(timer);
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
      <XmasSnow />
      <MapControls ready={ready} map={map} filter={filter} onFilter={onFilter} />
      <AtlasCredits />
      {error && <p className="map-error">Map unavailable. <a href="/i-was-there?tab=browse">Browse shows</a> instead.</p>}
    </>
  );
}


// Same credit copy and destinations as the Millennium Lights homepage.
function AtlasCredits() {
  const links = <>Map <a href="https://openfreemap.org" target="_blank" rel="noopener noreferrer">OpenFreeMap</a> · <a href="https://www.openmaptiles.org/" target="_blank" rel="noopener noreferrer">© OpenMapTiles</a> · Data <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener noreferrer">© OpenStreetMap contributors</a></>;
  return <>
    <p className="atlas-credits">{links}</p>
    <details className="atlas-credits-mobile">
      <summary aria-label="Map credits" title="Map credits">i</summary>
      <p>{links}</p>
    </details>
  </>;
}

// Keep the atlas controls visually consistent with the homepage's .zoom stack.
function MapControls({ ready, map, filter, onFilter }: {
  ready: boolean;
  map: { current: import('maplibre-gl').Map | null };
  filter: VenueFilter;
  onFilter: (filter: VenueFilter) => void;
}) {
  const festive = useFestive();
  const [open, setOpen] = useState(false);
  const [locating, setLocating] = useState(false);
  const [message, setMessage] = useState('');
  const filterBox = useRef<HTMLDivElement>(null);
  const filterButton = useRef<HTMLButtonElement>(null);
  const menu = useRef<HTMLDivElement>(null);
  const mounted = useRef(true);
  useEffect(() => {
    mounted.current = true;
    return () => { mounted.current = false; };
  }, []);
  useEffect(() => {
    if (!open) return;
    menu.current?.querySelector<HTMLButtonElement>('button[aria-pressed="true"]')?.focus();
    const outside = (e: PointerEvent) => {
      if (!filterBox.current?.contains(e.target as Node)) setOpen(false);
    };
    const escape = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        setOpen(false);
        filterButton.current?.focus();
      }
    };
    document.addEventListener('pointerdown', outside);
    document.addEventListener('keydown', escape);
    return () => {
      document.removeEventListener('pointerdown', outside);
      document.removeEventListener('keydown', escape);
    };
  }, [open]);
  useEffect(() => {
    if (!message) return;
    const timer = window.setTimeout(() => setMessage(''), 6500);
    return () => window.clearTimeout(timer);
  }, [message]);
  const duration = () => matchMedia('(prefers-reduced-motion: reduce)').matches ? 0 : 400;
  function locate() {
    if (!ready || !map.current || locating) return;
    setOpen(false);
    setMessage('');
    if (!navigator.geolocation) {
      setMessage('Location is unavailable. You can move the map manually.');
      return;
    }
    setLocating(true);
    navigator.geolocation.getCurrentPosition(
      ({ coords }) => {
        if (!mounted.current) return;
        setLocating(false);
        // A concert atlas only needs the surrounding area. Do not retain or
        // send exact GPS coordinates; the existing camera remembers this coarse view.
        const center: [number, number] = [Math.round(coords.longitude * 10) / 10, Math.round(coords.latitude * 10) / 10];
        map.current?.flyTo({ center, zoom: 5.6, duration: duration() === 0 ? 0 : 1400 });
      },
      () => {
        if (!mounted.current) return;
        setLocating(false);
        setMessage('Location is unavailable. You can move the map manually.');
      },
      { timeout: 10000, maximumAge: 600000, enableHighAccuracy: false },
    );
  }
  return (
    <div className="map-tools atlas-map-tools" role="group" aria-label="Map controls">
      <button type="button" className="atlas-map-control" aria-label={locating ? 'Finding your area' : 'Go to your area'} title="Go to your area" disabled={!ready || locating} aria-busy={locating} onClick={locate}><LocateIcon /></button>
      <button type="button" className="atlas-map-control" aria-label="Zoom in" title="Zoom in" disabled={!ready} onClick={() => map.current?.zoomIn({ duration: duration() })}>+</button>
      <button type="button" className="atlas-map-control" aria-label="Zoom out" title="Zoom out" disabled={!ready} onClick={() => map.current?.zoomOut({ duration: duration() })}>−</button>
      <div className={'atlas-filter-wrap' + (festive ? ' xmas' : '')} ref={filterBox}>
        <button type="button" className="atlas-map-control atlas-filter-control" ref={filterButton}
          aria-label={`Filter concert venues (${filter})`} title={`Filter concert venues (${filter})`}
          aria-expanded={open} aria-controls={open ? 'atlas-filter-options' : undefined}
          data-filtered={filter !== 'All'} onClick={() => { setMessage(''); setOpen(value => !value); }}>
          <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M4 5h16l-6.5 7.5v5L10.5 19v-6.5L4 5Z" /></svg>
        </button>
        {open && <div ref={menu} className="atlas-filter-menu" id="atlas-filter-options" role="group" aria-label="Filter concert venues">
          {FILTERS.map(option => <button key={option} type="button" aria-pressed={filter === option} onClick={() => { onFilter(option); setOpen(false); filterButton.current?.focus(); }}>
            <span className="atlas-filter-label">{option !== 'All' && <i className={option === 'Upcoming' ? 'future' : 'past'} aria-hidden="true" />}{option}</span>
            {filter === option && <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="m5 12 4 4L19 6" /></svg>}
          </button>)}
        </div>}
      </div>
      {message && <div className="atlas-location-note" role="status">{message}</div>}
    </div>
  );
}
