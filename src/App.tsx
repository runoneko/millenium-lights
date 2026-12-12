import { DIARY, FAN_IDENTITY } from './config';
import { rememberAccountReturn } from './lib/accountReturn';
import { CONFIG, NEWS, XMAS } from './config';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AppCtx, Ctx, NewDoc, Panel } from './AppContext';
import { AboutContent } from './components/AboutContent';
import { Ceremony, CeremonyDoc } from './components/Ceremony';
import { InfoIcon, LocateIcon, MailIcon, ShareIcon, RankIcon, SparkleIcon, UsersIcon, TicketIcon, AccountIcon } from './components/Icons';
import { previewDay, xmasPhase } from './lib/christmas';
import { LightingMenu } from './components/LightingMenu';
import { Sheet } from './components/Sheet';
import { Toast } from './components/Toast';
import { MapApi, WorldMap } from './components/WorldMap';
import { MilestoneWave } from './components/MilestoneWave';
import { Santa } from './components/Santa';
import { Piano } from './components/Piano';
import { NorthPole } from './components/NorthPole';
import { XmasSnow, XmasWelcome } from './components/XmasDay';
import { NewsBaseline, newsGrowth, validNewsCounts } from './lib/news';
import { ConcertsNudge } from './components/ConcertsNudge';
import { achieved, dueCelebration, Due, markSeen, milestoneFor, milestoneFromUrl, refreshMilestones, seen } from './lib/milestones';
import { fmt, LS, reducedMotion, shownAt } from './lib/util';
import { Mode, resolveMode } from './lib/palette';
import { lightIdFromUrl, syncRoute } from './lib/route';
import { captureRef } from './lib/ref';
import { DET, LightPoint, mine, pruneDetails, store } from './lib/store';
import { toast } from './lib/toast';
import { startAnalytics, track } from './lib/analytics';
import { PanelView, panelMeta } from './panels';

// Which sheets count as an event in the visit stats (opening a lightstick counts too, as "light-viewed").
const TRACKED: Partial<Record<Panel['kind'], string>> = {
  form: 'form-opened', explore: 'explore-opened', find: 'find-opened', stats: 'stats-opened',
  share: 'share-opened', contact: 'contact-opened', countries: 'countries-opened', sharers: 'sharers-opened', news: 'news-opened', light: 'light-viewed', group: 'group-viewed',
};

export default function App({ initialPath = '/' }: { initialPath?: string }) {
  const startAbout = initialPath === '/about';
  const [panel, setPanel] = useState<Panel | null>(startAbout ? { kind: 'about' } : null);
  const [open, setOpen] = useState(startAbout);
  const [panelKey, setPanelKey] = useState(0);
  const [points, setPoints] = useState<Map<string, LightPoint>>(new Map());
  const [loaded, setLoaded] = useState(false);
  const [hidden, setHidden] = useState<Set<string>>(new Set());
  const [selected, setSelected] = useState<LightPoint | null>(null);
  const [mode, setMode] = useState<Mode>('now');
  const [nudge, setNudge] = useState(false);
  const endNudge = (go: boolean) => {
    LS.set('ml_nudge', '1'); setNudge(false);
    const saved = LS.get<string>('ml_mode', '');
    if (go && !saved) LS.set('ml_mode', 'dusk');   // concerts keep the dusk look unless the visitor chose another
    setMode((saved as Mode) || 'now');
  };
  const [, setClock] = useState(0);
  const [local, setLocal] = useState(false);
  const [note, setNote] = useState('');
  const [cer, setCer] = useState<{ doc: CeremonyDoc; shake: boolean } | null>(null);
  const map = useRef<MapApi | null>(null);
  const routed = useRef('');
  const synced = useRef(startAbout);

  // ---- milestone celebrations ----
  const [wave, setWave] = useState(0);
  const celebrating = useRef<Due>(null);           // the celebration currently playing
  const explicit = useRef<Due>(null);              // asked for directly: a /milestone/<n> link or the contributor's own moment
  const busy = useRef({ open: startAbout, cer: false, loaded: false });

  const lights = useMemo(() => [...points.values()].filter((l) => !hidden.has(l.id) && Number.isFinite(l.lon) && Number.isFinite(l.lat)), [points, hidden]);
  const countries = useMemo(() => new Set(lights.map((l) => l.country)).size, [lights]);
  // The counter under the buttons: never show "0 lightsticks lit" while the map is loading. Returning visitors see
  // the last numbers they saw straight away (updated as soon as the lights arrive); first-time visitors see the line
  // fade in once the real numbers are there. Read after mount so the prerendered HTML hydrates cleanly.
  const [lastSeen, setLastSeen] = useState<{ n: number; c: number } | null>(null);
  const [newsBase, setNewsBase] = useState<NewsBaseline | null | undefined>(undefined);
  useEffect(() => {
    const s = LS.get<unknown>('ml_counts', null);
    // Capture the previous visit's totals before the existing counter cache is refreshed.
    if (validNewsCounts(s) && s.n > 0) { setLastSeen(s); setNewsBase({ counts: s, since: 'visit' }); }
    else setNewsBase(null);
  }, []);
  useEffect(() => { if (loaded && lights.length) LS.set('ml_counts', { n: lights.length, c: countries }); }, [loaded, lights.length, countries]);
  const shown = loaded && lights.length ? { n: lights.length, c: countries } : lastSeen;

  const show = useCallback((p: Panel) => {
    if (TRACKED[p.kind]) track(TRACKED[p.kind]);
    setPanel(p); setOpen(true); setPanelKey((k) => k + 1);
  }, []);
  useEffect(() => { startAnalytics(); }, []);

  // ---- "What's new": a button, never a popup (the map is the welcome). A small dot until this device has seen the latest news ----
  const [newsUnseen, setNewsUnseen] = useState(false);   // decided in the browser only, so the pre-rendered HTML hydrates cleanly
  // the news dot comes back once more when the Mailbag opens (the visitor's own Dec 25)
  const newsId = () => NEWS.id + (xmasPhase().sealed ? '' : '-open');
  useEffect(() => { setNewsUnseen(NEWS.enabled && LS.get<string>('ml_news', '') !== newsId()); }, []);
  // Never compare the cached footer with itself during loading, nor an incomplete ceremony count.
  const newsCurrent = useMemo(() => loaded && hidden.size === 0 && (local || lights.length > 0)
    ? { n: lights.length, c: countries } : null, [loaded, hidden.size, local, lights.length, countries]);
  const growth = newsCurrent && newsBase ? newsGrowth(newsBase, newsCurrent) : null;
  const growthUnseen = !!growth && (growth.lights > 0 || growth.countries > 0);
  const newsDot = newsUnseen || growthUnseen;
  // First-time visitors have no historical comparison: start from the first valid map snapshot.
  useEffect(() => {
    if (newsBase === null && newsCurrent) setNewsBase({ counts: newsCurrent, since: 'arrival' });
  }, [newsBase, newsCurrent]);
  const openNews = useCallback(() => {
    LS.set('ml_news', newsId()); setNewsUnseen(false);
    const ready = newsCurrent && newsBase !== undefined;
    show({ kind: 'news', growth: ready ? (newsBase ? newsGrowth(newsBase, newsCurrent) : null) : undefined });
    // Freeze the displayed comparison; clear the growth dot until a new increase arrives.
    if (ready) setNewsBase({ counts: newsCurrent, since: 'check' });
  }, [show, newsBase, newsCurrent]);
  // If the visitor opens the panel while the map is still loading, fill it once real totals arrive.
  useEffect(() => {
    if (!open || panel?.kind !== 'news' || panel.growth !== undefined || !newsCurrent || newsBase === undefined) return;
    setPanel({ kind: 'news', growth: newsBase ? newsGrowth(newsBase, newsCurrent) : null });
    setNewsBase({ counts: newsCurrent, since: 'check' });
  }, [open, panel, newsCurrent, newsBase]);
  // ---- A Very Backstreet Christmas: the Christmas Mail button shows while the Mailroom is open (visitor's own Dec 5–25) ----
  // decided in the browser only (dates depend on the visitor's time zone), re-checked every few minutes so it
  // appears/disappears at local midnight without a reload. No network requests.
  const [mailOpen, setMailOpen] = useState(false);
  useEffect(() => {
    const check = () => setMailOpen(xmasPhase().mailroom);
    check(); const t = setInterval(check, 5 * 60_000); return () => clearInterval(t);
  }, []);
  useEffect(() => { if (/^#christmas-mail$/.test(location.hash) && xmasPhase().mailroom) show({ kind: 'mail' }); }, [show]);
  // preview builds only (VITE_XMAS_PREVIEW=on): ?xmas=2026-12-25&hq=open opens Santa's North Pole HQ directly
  // ?hq=pole flies to Santa's village (zoom 5) while the snow is on, in production too, so nobody has to hunt for it
  useEffect(() => {
    if (!xmasPhase().snowy || new URLSearchParams(location.search).get('hq') !== 'pole') return;
    let tries = 0; const t = setInterval(() => {
      if (map.current || ++tries > 20) { clearInterval(t); map.current?.flyTo(XMAS.northPole.at[0], XMAS.northPole.at[1], 5); }
    }, 500);
    return () => clearInterval(t);
  }, []);
  useEffect(() => { if (previewDay() && xmasPhase().snowy && new URLSearchParams(location.search).get('hq') === 'open') show({ kind: 'northpole' }); }, [show]);
  // Top Sharers: did this visit start from someone's shared /light/<id> link? (runs before the address bar changes)
  useEffect(() => { captureRef(lightIdFromUrl(), mine.all().length > 0); }, []);
  const close = useCallback(() => {
    setOpen(false); setSelected(null);
    map.current?.ease(false);
  }, []);

  const openLight: Ctx['openLight'] = useCallback((L, opts = {}) => {
    setSelected(L);
    show({ kind: 'light', light: L, mine: opts.mine });
    // fly close enough that this light is on its own, not hidden inside a cluster (e.g. 42 lights in Quito)
    if (opts.fly !== false && map.current) { const [lon, lat] = shownAt(L); map.current.flyTo(lon, lat, Math.min(15, Math.max(map.current.zoom(), 9, map.current.soloZoom(L))), true); }
  }, [show]);

  const discover = useCallback((exclude?: string) => {
    const pool = lights.filter((l) => l.id !== exclude);
    if (!pool.length) { if (!lights.length) show({ kind: 'explore' }); else toast('This is the only light so far — invite a friend!'); return; }
    openLight(pool[(Math.random() * pool.length) | 0]);
  }, [lights, openLight, show]);

  const lastFull = useRef(0);
  const refresh = useCallback(async (first = false) => {
    // The full list on arrival and every 10 minutes (also brings removals); in between, only what's new.
    const full = first || Date.now() - lastFull.current > 10 * 60_000;
    try {
      if (full) {   // the cached list can be a few minutes old: top it up with the recent ones
        const [pts, add] = await Promise.all([store.points(), store.recentPoints().catch(() => [])]);
        lastFull.current = Date.now(); const all = new Map([...pts, ...add].map((p) => [p.id, p])); pruneDetails(new Set(all.keys())); setPoints(all); setLoaded(true);
      }
      else { const add = await store.recentPoints(); if (add.length) setPoints((m) => { const n = new Map(m); for (const p of add) n.set(p.id, p); return n; }); }
    }
    catch { if (first) toast('Live lights are unavailable right now.'); }
    try { await refreshMilestones(); } catch { /* celebrations are optional */ }
    if (first) {   // a shared /milestone/<n> link opens that milestone, even after its 48 hours
      const t = milestoneFromUrl();
      if (t) { if (achieved().some((m) => m.threshold === t)) explicit.current = { threshold: t, link: true }; else try { history.replaceState(null, '', '/' + location.search); } catch { /* ignore */ } }
    }
    maybeCelebrate();
  }, []);   // eslint-disable-line react-hooks/exhaustive-deps

  /**
   * Starts a celebration only when nothing else is going on: no open panel (the form, a fan's message,
   * contact, share…), no lighting ceremony, and the map is ready. Otherwise it waits and is tried again
   * as soon as the visitor closes what they were doing.
   */
  const maybeCelebrate = useCallback(() => {
    const b = busy.current;
    if (celebrating.current || b.open || b.cer || !b.loaded) return;
    const due = explicit.current || dueCelebration(); if (!due) return;
    if (!map.current?.isReady()) { setTimeout(maybeCelebrate, 700); return; }
    celebrating.current = due;
    setWave((w) => w + 1);
  }, []);
  const onWaveDone = useCallback(() => {
    const due = celebrating.current; celebrating.current = null;
    if (!due) return;
    if (busy.current.open || busy.current.cer) return;   // something opened meanwhile: celebrate again later
    explicit.current = null;
    if (due.mine) {
      markSeen(due.threshold, true);
      track('milestone-shown', { threshold: due.threshold, who: 'contributor' });
      show({ kind: 'milestone-mine', t: due.threshold, id: due.mine });
    } else {
      markSeen(due.threshold);
      track('milestone-shown', { threshold: due.threshold, who: 'everyone' });
      show({ kind: 'milestone', t: due.threshold, link: due.link });
    }
  }, [show]);
  useEffect(() => { busy.current = { open, cer: !!cer, loaded }; if (!open && !cer && loaded) maybeCelebrate(); }, [open, cer, loaded, maybeCelebrate]);

  // start-up: preferences, data, country shapes
  useEffect(() => {
    const savedMode = LS.get<Mode>('ml_mode', 'now');
    setMode(savedMode);
    if (DIARY && !LS.get<string>('ml_nudge', '')) { setNudge(true); setMode('dusk'); }   // once: a dusk sky and a nudge to the concerts section
    let t: any;
    store.init().then((isLocal) => { setLocal(isLocal); refresh(true); if (!isLocal) t = setInterval(() => { if (!document.hidden) refresh(); }, 90000); });
    const c = setInterval(() => setClock((x) => x + 1), 60000);   // "Now" lighting follows the clock
    return () => { clearInterval(t); clearInterval(c); };
  }, [refresh]);

  // address bar + title follow the open panel (after the first render)
  // (untouched until something has been opened, so an incoming /light/<id> link survives until the data arrives)
  useEffect(() => { if (open) synced.current = true; if (synced.current) syncRoute(open, panel); }, [open, panel]);

  // opening a /light/<id> link (and old #light- links)
  const route = useCallback(async () => {
    const id = lightIdFromUrl(); if (!id || !loaded || routed.current === id) return;
    routed.current = id;
    const L = points.get(id);
    if (L) return openLight(L);
    let d: any = null; try { [d] = await store.byIds([id]); } catch { /* offline */ }
    show(d && d.status === 'pending' ? { kind: 'awaiting', id } : { kind: 'unavailable', id });
  }, [loaded, points, openLight, show]);
  useEffect(() => { route(); }, [loaded]);   // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    const onPop = () => { if (location.pathname === '/about') show({ kind: 'about' }); else { routed.current = ''; if (lightIdFromUrl()) route(); else setOpen(false); } };
    addEventListener('popstate', onPop); addEventListener('hashchange', onPop);
    return () => { removeEventListener('popstate', onPop); removeEventListener('hashchange', onPop); };
  }, [route, show]);

  // Escape closes the panel
  useEffect(() => { const k = (e: KeyboardEvent) => { if (e.key === 'Escape' && !document.querySelector('.pop.open')) close(); }; addEventListener('keydown', k); return () => removeEventListener('keydown', k); }, [close]);

  const ctx: Ctx = {
    lights, points, local, open: show, close, openLight, discover, map,
    lit(doc: NewDoc, shake: boolean) {
      if (doc.status === 'published') {
        setHidden((h) => new Set(h).add(doc.id));
        setPoints((p) => new Map(p).set(doc.id, { id: doc.id, color: doc.color as any, lon: doc.lon, lat: doc.lat, country: doc.country, at: doc.at }));
      }
      setOpen(false);
      setCer({ doc, shake });
    },
    upsert(L: LightPoint) { setPoints((p) => new Map(p).set(L.id, L)); },
    forget(id: string) { setPoints((p) => { const n = new Map(p); n.delete(id); return n; }); DET.delete(id); },
  };

  const onCeremonyDone = async (doc: CeremonyDoc) => {
    if (doc.status === 'published') {
      // Did this lightstick just reach a milestone? Then their special card replaces the usual one.
      let hit: { threshold: number; id: string } | undefined;
      try {
        const own = mine.all().filter((m) => m.id === doc.id);
        const r = await Promise.race([store.myMilestones(own), new Promise<{ threshold: number; id: string }[]>((ok) => setTimeout(() => ok([]), 2500))]);
        hit = r.find((m) => m.id === doc.id && !seen.contributor(m.threshold));
      } catch { /* fall back to the usual card */ }
      if (hit) {
        try { await refreshMilestones(); } catch { /* ignore */ }
        setHidden((h) => { const n = new Set(h); n.delete(doc.id); return n; });
        explicit.current = { threshold: hit.threshold, mine: doc.id };
        setCer(null);
        return;
      }
    }
    setCer(null);
    if (doc.status === 'published') {
      setHidden((h) => { const n = new Set(h); n.delete(doc.id); return n; });
      const L = points.get(doc.id); if (L) setSelected(L);
      show({ kind: 'published', light: L || (doc as any) });
    } else show({ kind: 'pending', id: doc.id });
  };

  const meta = panel ? panelMeta(panel) : { wide: false, soft: false, live: false };
  const changeMode = (m: Mode) => { setMode(m); LS.set('ml_mode', m); };

  return (
    <AppCtx.Provider value={ctx}>
      <WorldMap
        ref={map} lights={lights} mode={resolveMode(mode)} selected={selected} sheetOpen={open}
        special={!!selected && !!milestoneFor(selected.id)}
        onTapLight={(id) => { const L = points.get(id); if (L) openLight(L); }}
        onTapGroup={(ids, n, ll, zoom) => { setSelected(null); show({ kind: 'group', ids, n }); map.current?.flyTo(ll[0], ll[1], zoom, true); }}
        onTapEmpty={() => { if (selected && open) close(); }}
        onNote={setNote}
        onMove={() => { /* lighting popover closes itself on outside pointer */ }}
      />

      <MilestoneWave run={wave} lights={lights} reduced={reducedMotion()}
        project={(lon, lat) => map.current?.project(lon, lat) || null} onDone={onWaveDone} />

      {/* Christmas Easter egg (Dec 1-25 only; settings and kill switch: SANTA in src/config.ts) */}
      <Santa mode={resolveMode(mode)} busy={!!wave} project={(lon, lat) => map.current?.project(lon, lat) || null}
        center={() => map.current?.center() || null} zoom={() => map.current?.zoom() || 0} />
      {/* Christmas Day only (visitor's own Dec 25): Santa's North Pole HQ, hidden on the Arctic ice (settings: XMAS in src/config.ts) */}
      <NorthPole project={(lon, lat) => map.current?.project(lon, lat) || null} center={() => map.current?.center() || null}
        zoom={() => map.current?.zoom() || 0} onOpen={() => show({ kind: 'northpole' })} />
      {/* Christmas Day only: light snowfall and a one-time welcome card (kill switch VITE_XMAS_FX=off) */}
      <XmasSnow />
      {nudge && <ConcertsNudge onGo={() => endNudge(true)} onClose={() => endNudge(false)} />}
      <XmasWelcome hold={nudge} onWave={() => setWave((w) => w + 1)} onWrite={() => show({ kind: 'mail' })} />
      {/* Hidden all year: a little white grand piano somewhere in the world (settings: PIANO in src/config.ts) */}
      <Piano mode={resolveMode(mode)} project={(lon, lat) => map.current?.project(lon, lat) || null}
        center={() => map.current?.center() || null} zoom={() => map.current?.zoom() || 0} />

      <main className="ui" id="main">
        <header className="top">
          <p className="eyebrow" translate="no">BACKSTREET BOYS</p>
          <h1 translate="no">Millennium Lights</h1>
        </header>
        <div className="mapbox" id="mapbox">
          {note ? <p className="mapnote">{note}</p> : null}
          <div className="zoom">
            {mailOpen ? (
              <button className="xmail" aria-label="Christmas Mail: send a Christmas wish to the Boys" title="Christmas Mail"
                onClick={() => { track('christmas-mail-button'); show({ kind: 'mail' }); }}><MailIcon /></button>
            ) : null}
            <button aria-label="Go to your area" onClick={() => show({ kind: 'area' })}><LocateIcon /></button>
            <button aria-label="Zoom in" onClick={() => map.current?.zoomIn()}>+</button>
            <button aria-label="Zoom out" onClick={() => map.current?.zoomOut()}>−</button>
          </div>
        </div>
        <footer className="bottom">
          <p className="tag" translate="no">Larger than life. Brighter together.</p>
          <button className="primary" id="bLight" onClick={() => show({ kind: 'form' })}>Light your lightstick</button>
          <div className="sec">
            <button className="ghost" onClick={() => show({ kind: 'explore' })}>Explore lights</button>
            <button className="ghost" onClick={() => show({ kind: 'find' })}>Find my lightstick</button>
          </div>
          <button className={'stats' + (shown ? ' on' : '')} aria-hidden={!shown} tabIndex={shown ? undefined : -1}
            aria-label={shown ? `${shown.n} lightsticks lit, ${shown.c} countries represented. Show details.` : undefined}
            onClick={() => shown && show({ kind: 'stats' })}>
            <b>{fmt(shown?.n || 0)}</b> lightsticks lit · <b>{fmt(shown?.c || 0)}</b> countries represented
          </button>
          <p className="foot">A worldwide fan celebration of the Backstreet Boys.</p>
          {CONFIG.MAP_PROVIDER === 'maplibre' ? (<>
            {/* Map credits (OpenStreetMap licence): full line in the corner on wide screens, behind an "i" button on smaller ones */}
            <p className="credits">Map <a href="https://openfreemap.org" target="_blank" rel="noopener">OpenFreeMap</a> · <a href="https://www.openmaptiles.org/" target="_blank" rel="noopener">© OpenMapTiles</a> · Data <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">© OpenStreetMap contributors</a></p>
            <details className="credits-m">
              <summary aria-label="Map credits">i</summary>
              <p>Map <a href="https://openfreemap.org" target="_blank" rel="noopener">OpenFreeMap</a> · <a href="https://www.openmaptiles.org/" target="_blank" rel="noopener">© OpenMapTiles</a> · Data <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">© OpenStreetMap contributors</a></p>
            </details>
          </>) : null}
        </footer>
      </main>

      <nav className={"ltools" + (DIARY ? " has-concerts" : "")} aria-label="Explore Millennium Lights">
        {DIARY && <a className="rankbtn concerts-nav" href="/i-was-there" aria-label="Concerts: I Was There" title="Concerts"><TicketIcon /><span>Concerts</span></a>}
        <button className="rankbtn" aria-label="Top countries: where the Millennium Lights shine brightest" onClick={() => show({ kind: 'countries' })}>
          <RankIcon /><span>Top countries</span>
        </button>
        <button className="rankbtn" aria-label="Top sharers: the fans behind the sparks" onClick={() => show({ kind: 'sharers' })}>
          <UsersIcon /><span>Top sharers</span>
        </button>
        {NEWS.enabled ? (
          <button className="rankbtn" aria-label={newsDot ? "What's new (new updates)" : "What's new"} onClick={openNews}>
            <i className="ic"><SparkleIcon />{newsDot ? <b className="dot" aria-hidden="true" /> : null}</i><span>What’s new</span>
          </button>
        ) : null}
      </nav>
      <nav className="tools" aria-label="Site">
        <LightingMenu mode={mode} onChange={changeMode} />
        <a className="ib" href="/about" aria-label="About Millennium Lights"
          onClick={(e) => { if (e.metaKey || e.ctrlKey || e.shiftKey || e.button > 0) return; e.preventDefault(); show({ kind: 'about', push: true }); }}>
          <InfoIcon />
        </a>
        <button className="ib" aria-label="Share Millennium Lights" onClick={() => show({ kind: 'share', light: null })}><ShareIcon /></button>
        {DIARY && FAN_IDENTITY ? <a className="ib" href="/i-was-there?tab=account" onClick={rememberAccountReturn} aria-label="Your account and profile" title="Account and profile"><AccountIcon /></a> : null}
      </nav>

      {/* The About text is part of the page HTML, so search engines read exactly what visitors see in the About panel. */}
      <section id="about" className="about-src" hidden aria-labelledby="aboutTitle">
        <h2 id="aboutTitle">One world. One fandom.</h2>
        <AboutContent />
      </section>

      <Sheet open={open} wide={meta.wide} soft={meta.soft} live={meta.live} panelKey={String(panelKey)} onClose={close}>
        {panel ? <PanelView key={panelKey} panel={panel} /> : null}
      </Sheet>

      <Ceremony
        doc={cer?.doc || null} shake={!!cer?.shake}
        flyTo={(lon, lat) => map.current?.flyTo(lon, lat, 10, true)}
        target={() => map.current?.focusPoint(true) || [innerWidth / 2, innerHeight / 2]}
        onDone={onCeremonyDone}
      />
      <Toast />
    </AppCtx.Provider>
  );
}
