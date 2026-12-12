import { Component, lazy, Suspense, useEffect, useRef, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { change, configured, detail, owner, sessionClient, sessionToken, type Change } from './api';
import {
  HUB,
  readPending,
  showId,
  showPath,
  validName,
  type Intent,
  type Pending,
} from './domain';
import { Manage, Notice, PublicList, BackLink } from './Views';
import { Browse } from './Browse';
import { SignIn } from './Auth';
import { ReportLink } from '../report/ReportLink';
import { watchErrors } from '../lib/errors';
watchErrors();
import { useLoad } from './useLoad';
import { startAnalytics, track } from '../lib/analytics';
import { VenuePage } from './VenuePage';
import { ShowTicket, ShowDetails } from './ShowTicket';
import { readVenue, venuePath } from './venue';
import { ConcertHeader } from './ConcertHeader';
import { MPAL, resolveMode, MODES, type Mode } from '../lib/palette';
import { LS } from '../lib/util';
import { AUTH_GOOGLE, FAN_IDENTITY } from '../config';
import { fanId, fanPath } from '../lib/fanPublic';
import { finishEmailFlow, withBrowserAuthLock, clearEmailFlow, authFlowOwner } from './identity';
import { GuestStart } from './GuestStart';
import { AccountPage } from './Account';
import { FanProfile } from './FanProfile';
import { MyShows, DiaryWelcome, type DiaryGroup } from './MyShows';
import { mine, store, isDetail } from '../lib/store';
import './style.css';
import './world.css';
import './my-shows.css';
import './refine.css';
import { WORLD, readOrigin, showLink, originSection, backTarget, callbackOrigin, saveShowOrigin, readNavigationState, writeNavigationState, restorePage, restoreGroup } from './navigation';

const Atlas = lazy(() => import('./Atlas').then(module => ({ default: module.Atlas })));
const key = 'ml_concert_pending';
const id = location.pathname.startsWith(HUB + '/show/')
  ? location.pathname.slice((HUB + '/show/').length)
  : null;
const params = new URLSearchParams(location.search);
const requestedOrigin = id && showId.test(id) ? readOrigin(params.get('from')) || callbackOrigin(id, params) : null;
const origin = !FAN_IDENTITY && requestedOrigin?.startsWith('profile:') ? null : requestedOrigin;
const requestedProfile = params.get('profile');
const publicProfile = FAN_IDENTITY && !id && location.pathname === WORLD && requestedProfile && fanId.test(requestedProfile) ? requestedProfile : null;
const venue = !id && !publicProfile && location.pathname === WORLD ? readVenue(params) : null;
// A venue page, or a show opened from the atlas: going back to the atlas should keep the view the person left.
try { if (venue || (id && origin === 'map')) sessionStorage.setItem('ml_atlas_return', '1'); } catch { /* storage off */ }
const query = params.get('tab');
// Old links (/i-was-there?tab=my-shows&account=1) now open the account page.
const legacyAccount = query === 'my-shows' && params.get('account') === '1';
const tab = !venue && legacyAccount ? 'account' : !venue && ['my-shows', 'upcoming', 'browse', 'account'].includes(query) ? query : 'map';
const isAtlas = tab === 'map' && !id && !venue && !publicProfile;
function stash(p: Pending | null) {
  try {
    if (p) sessionStorage.setItem(key, JSON.stringify(p));
    else sessionStorage.removeItem(key);
  } catch {
    /* Ask for explicit confirmation if storage is unavailable. */
  }
}
function pending(actor: string | null) {
  try {
    return readPending(sessionStorage.getItem(key), id, actor);
  } catch {
    return null;
  }
}
function Layout({emailMessage = ''}: {emailMessage?:string}) {
  const [mode, setMode] = useState<Mode>(() => {
    const stored = LS.get<Mode>('ml_mode', 'now');
    return MODES.some(([value]) => value === stored) ? stored : 'now';
  });
  const [clock, setClock] = useState(0);
  useEffect(() => {
    const timer = window.setInterval(() => setClock(n => n + 1), 60000);
    return () => window.clearInterval(timer);
  }, []);
  const lighting = resolveMode(mode);
  useEffect(() => {
    const root = document.getElementById('diary');
    for (const el of [root, document.documentElement]) if (el) {
      el.style.setProperty('--concert-space', MPAL[lighting].space);
      el.style.setProperty('--concert-fog', MPAL[lighting].fog);
    }
  }, [lighting, clock]);
  function changeMode(next: Mode) {
    LS.set('ml_mode', next);
    setMode(next);
  }
  const [actor, setActor] = useState<string | null>(null),
    [restoring, setRestoring] = useState(configured());
  const [guest,setGuest] = useState(false);
  const previous = useRef<string | null>(null);
  useOpenPrivacy();
  useEffect(() => {
    if (!configured()) return;
    const { data } = sessionClient().auth.onAuthStateChange((event, session) => {
      const next = session?.user.id ?? null;
      if (event === 'SIGNED_OUT' || (previous.current && previous.current !== next)) stash(null);
      previous.current = next;
      setActor(next);
      setGuest(!!session?.user.is_anonymous);
      setRestoring(false);
    });
    const restorePage = (event: PageTransitionEvent) => {
      if (event.persisted) location.reload();
    };
    window.addEventListener('pageshow', restorePage);
    return () => {
      window.removeEventListener('pageshow', restorePage);
      data.subscription.unsubscribe();
    };
  }, []);
  return (
    <>
      <ConcertHeader isAtlas={isAtlas} brand={tab === 'account' && !id && !venue && !publicProfile ? 'lights' : 'diary'} tab={id ? originSection(origin) : publicProfile ? '' : tab} isDetail={!!(id || venue)} mode={mode} onChange={changeMode} sharePath={tab === 'account' && !id && !venue && !publicProfile ? '/' : publicProfile ? fanPath(publicProfile) : id && showId.test(id) ? showPath(id) : venue ? venuePath(venue) : WORLD} />
      {import.meta.env.DEV && import.meta.env.VITE_CONCERTS_FIXTURES === 'on' && (
        <p role="note">LOCAL TEST DATA</p>
      )}
      <div className={isAtlas ? 'world-stage' : 'world-sheet'}>
        {emailMessage && <p className="fan-auth-message" role="status">{emailMessage}</p>}
        {publicProfile ? <FanProfile id={publicProfile} actor={actor}/> : isAtlas ? (
          <Suspense fallback={<p className="diary-loading atlas-loading" role="status">Loading concert map…</p>}><Atlas lighting={lighting} /></Suspense>
        ) : venue ? (
          <VenuePage venue={venue} />
        ) : (
          <Workspace key={actor || 'signed-out'} actor={actor} restoring={restoring} guest={guest} />
        )}
      </div>
      <footer className="diary-footer">
        {tab !== 'account' && <details id="concert-privacy" className="footer-privacy">
          <summary>Privacy, your data and account deletion</summary>
          <p>The full texts are in our <a href="/privacy">Privacy Policy</a> and <a href="/terms">Terms of Use</a>. In short:</p>
          <h4>Your diary</h4>
          <p>
            {FAN_IDENTITY
              ? 'You can start as a guest on this device, with no account. Your guest session and your private lightstick keys are stored in this browser, and clearing its data may make a diary you have not linked unrecoverable. Linking a verified email or a Google account is optional and lets you open your diary on other devices. '
              : ''}
            Sign-in uses our authentication provider and an email delivery service. This browser keeps your
            session until you sign out or it expires.
          </p>
          <h4>What others can see</h4>
          <p>
            Plans, attendance and your favorite start private, and each show has its own visibility choice.
            An approved memory can show your approved display name separately from your attendance. Sharing
            an image reveals its contents to whoever receives it.
          </p>
          <h4>Removing things</h4>
          <p>
            You can remove a show or delete a memory in My Shows. Removing an attendance keeps a private
            memory draft.
          </p>
          <h4>Deleting your account</h4>
          <p>
            Contact the team through the Contact form on the map, using your sign-in address, or while you
            still have your guest session. We verify ownership before deleting the account and its diary.
            Anonymous lightsticks have their own separate removal keys.
          </p>
        </details>}
        {tab !== 'account' && <a className="footer-back" href="/">Back to Millennium Lights</a>}
      </footer>
    </>
  );
}
/** /i-was-there#concert-privacy (linked from the map's About panel) must open the privacy notes, not just jump to a closed box. */
function useOpenPrivacy() {
  useEffect(() => {
    const open = () => {
      if (location.hash !== '#concert-privacy') return;
      const d = document.getElementById('concert-privacy') as HTMLDetailsElement | null;
      if (d) { d.open = true; d.scrollIntoView({ block: 'start' }); }
    };
    const t = setTimeout(open, 400);      // after the page has laid out
    addEventListener('hashchange', open);
    return () => { clearTimeout(t); removeEventListener('hashchange', open); };
  }, []);
}
function Workspace({ actor, restoring, guest }: { actor: string | null; restoring: boolean; guest: boolean }) {
  const [signIn, setSignIn] = useState(() => !actor && params.get('signin') === '1'),
    [guestStart, setGuestStart] = useState(false),
    [version, bump] = useState(0),
    [busy, setBusy] = useState(false),
    [error, setError] = useState('');
  const [name, setName] = useState(''),
    [group, setGroup] = useState<DiaryGroup>(() => actor && tab === 'my-shows' ? restoreGroup(readNavigationState('my-group:' + actor, 'attended')) : 'attended'),
    [page, setPage] = useState(() => actor && tab === 'my-shows' ? restorePage(readNavigationState('my-page:' + actor + ':' + group, 0)) : 0);
  useEffect(() => {
    if (!actor || id || tab !== 'my-shows') return;
    writeNavigationState('my-group:' + actor, group);
    writeNavigationState('my-page:' + actor + ':' + group, page);
  }, [actor, group, page]);
  const [expanded, setExpanded] = useState(''), [reporting, setReporting] = useState(false);
  const [onboarding, setOnboarding] = useState(false),
    [renaming, setRenaming] = useState(false);
  const locked = useRef(false),
    alive = useRef(true);
  useEffect(() => {
    alive.current = true;
    return () => {
      alive.current = false;
    };
  }, []);
  const show = useLoad('public:' + id + ':' + version, (s) =>
    id && showId.test(id) ? detail(id, s) : Promise.resolve(null),
  );
  const personal = useLoad(JSON.stringify([actor, id, group, page, version]), (s) =>
    actor && (id || tab === 'my-shows' || tab === 'account') ? owner(actor, id, group, page, s) : Promise.resolve(null),
  );
  const d = personal.value,
    profile = d?.profile;
  // If a removal or a catalog correction empties the last page, return to the last valid page.
  useEffect(() => {
    if (!d || id || tab !== 'my-shows') return;
    const last = Math.max(0, Math.ceil(d.groupCount / 25) - 1);
    if (page > last) { setPage(last); setExpanded(''); }
  }, [d, page]);
  // Suggest the already-published light name; never use a device ID as authentication.
  useEffect(()=>{
    if(!FAN_IDENTITY || !actor || !onboarding || profile || name) return;
    const key=mine.all().filter(x=>x.token).slice(-1)[0];
    if(!key) return;
    let live=true;
    store.init().then(()=>store.byIds([key.id])).then(rows=>{
      const light=rows[0];if(live && isDetail(light) && validName(light.name)) setName(current=>current||light.name);
    }).catch(()=>{});
    return ()=>{live=false;};
  },[actor,onboarding,profile,name]);
  const [authorized, setAuthorized] = useState(() => (actor ? pending(actor) : null));
  const events: Partial<Record<Change['p_op'], string>> = {
    visibility: 'concert-visibility-changed',
    remove: 'concert-attendance-removed',
    favorite: 'concert-favorite-set',
    memory: 'concert-memory-submitted',
    'delete-memory': 'concert-memory-deleted',
  };
  async function mutate(input: Change) {
    if (!actor || locked.current) return false;
    locked.current = true;
    setBusy(true);
    setError('');
    try {
      const result = await change(actor, input);
      if (!alive.current) return false;
      if (result.changed) {
        const event =
          input.p_op === 'save'
            ? input.p_intent === 'going'
              ? 'concert-going-saved'
              : 'concert-attendance-saved'
            : events[input.p_op];
        if (event) track(event);
      }
      bump((v) => v + 1);
      return true;
    } catch (e) {
      if (alive.current) setError(e.message);
      return false;
    } finally {
      locked.current = false;
      if (alive.current) setBusy(false);
    }
  }
  useEffect(() => {
    // Only an exact intent bound by this tab's successful OTP verification or explicit owner click can resume.
    if (!actor || !authorized || authorized.actor !== actor || !d || !show.value) return;
    const p = pending(actor);
    if (!p || p.nonce !== authorized.nonce || p.intent !== show.value.eligible) {
      stash(null);
      setAuthorized(null);
      return;
    }
    if (!profile) {
      setOnboarding(true);
      return;
    }
    stash(null);
    setAuthorized(null);
    setOnboarding(false);
    void mutate({ p_op: 'save', p_id: id, p_intent: p.intent });
  }, [authorized, actor, d, show.value]);
  function save(intent: Intent) {
    if (restoring) return;
    if (actor && profile) {
      void mutate({ p_op: 'save', p_id: id, p_intent: intent });
      return;
    }
    const p: Pending = {
      intent,
      id,
      nonce: crypto.randomUUID(),
      created: Date.now(),
      ...(actor ? { actor } : {}),
    };
    stash(p);
    setAuthorized(p);
    if (actor) setOnboarding(true);
    else if(FAN_IDENTITY) setGuestStart(true);
    else setSignIn(true);
  }
  function verified(who: string) {
    const p = pending(null);
    if (p) stash({ ...p, actor: who });
    // New root reads the actor-bound pending intent, even if the SDK notified listeners during verification.
    location.replace(id ? showLink(id, origin) : WORLD + '?tab=' + (tab === 'account' ? 'account' : 'my-shows'));
  }
  async function signOut() {
    stash(null);
    const { error } = await withBrowserAuthLock(async()=>{ const c=sessionClient(); if((await c.auth.getSession()).data.session?.user.id!==actor)return {error:new Error('Session changed')};clearEmailFlow(authFlowOwner());return c.auth.signOut({scope:'local'}); });
    if (error) setError('Sign-out failed. Try again.');
  }
  const login = (
    <SignIn
      onVerified={verified}
      onCancel={() => {
        stash(null);
        setSignIn(false);
      }}
    />
  );
  const nameForm = (
    <form
      className="diary-box"
      onSubmit={async (e) => {
        e.preventDefault();
        if (!validName(name)) {
          setError('Use 1–40 characters without contact details or control characters.');
          return;
        }
        if (await mutate({ p_op: 'profile', p_text: name.trim() })) {
          setRenaming(false);
          setOnboarding(false);
        }
      }}
    >
      <label>
        Display name
        <input value={name} onChange={(e) => setName(e.target.value)} required autoComplete="nickname" />
      </label>
      <p>Use the name you want on your diary. You choose separately whether to show it publicly.</p>
      <button disabled={busy}>Save display name</button>
      <button
        type="button"
        onClick={() => {
          stash(null);
          setAuthorized(null);
          setOnboarding(false);
          setRenaming(false);
        }}
      >
        Cancel
      </button>
    </form>
  );
  const report = async (entry) => {
    if (!actor) {
      if(FAN_IDENTITY) setGuestStart(true); else setSignIn(true);
      return;
    }
    if (!profile) {
      setOnboarding(true);
      return;
    }
    const reason = prompt('Why should an editor review this public entry?');
    if (
      reason?.trim() &&
      (await mutate({ p_op: 'report', p_id: id, p_entry: entry.entry, p_text: reason.slice(0, 200) }))
    )
      setError('Report received for review.');
  };
  const tools = (item) => (
    <Manage
      key={item.show.publicId + ':' + (item.memory?.revision || 0)}
      item={item}
      name={profile?.name || ''}
      approved={!!profile?.approved}
      mutate={mutate}
      busy={busy}
      origin={id ? origin : 'my-shows'}
    />
  );
  return (
    <>
      {id && <BackLink {...backTarget(origin, show.value ? venuePath({ name: show.value.venue, city: show.value.city, country: show.value.country }) : undefined)}/> }
      <div role="status">{busy ? 'Saving…' : ''}</div>
      {error && (
        <div role="alert">
          {error}{' '}
          <button
            onClick={() => {
              setError('');
              bump((v) => v + 1);
            }}
          >
            Refresh
          </button>
        </div>
      )}
      {tab !== 'my-shows' && tab !== 'account' && guestStart && !actor && <GuestStart onVerified={verified} onCancel={()=>{stash(null);setGuestStart(false);}} onSignIn={()=>{setGuestStart(false);setSignIn(true);}}/>}
      {tab !== 'my-shows' && tab !== 'account' && signIn && !actor && login}
      {(renaming || onboarding) && actor && tab !== 'account' && nameForm}
      {id ? (
        !show.value ? (
          show.value === null ? (
            <p>
              This performance is unavailable. <a href={WORLD + '?tab=browse'}>Concerts</a>
            </p>
          ) : (
            <Notice error={show.error} retry={show.retry} />
          )
        ) : (
          <div className="concert-detail-page">
            <ShowTicket show={show.value} origin={origin} savedIntent={d?.item?.intent} favorite={d?.item?.favorite}>
              {actor && !d ? (
                <Notice error={personal.error} retry={personal.retry} />
              ) : show.value.eligible && show.value.eligible !== d?.item?.intent ? (
                <button
                  className="diary-primary"
                  disabled={busy || restoring || signIn || guestStart}
                  onClick={() => save(show.value.eligible)}
                >
                  {show.value.eligible === 'going' ? "I'm going" : 'I was there'}
                </button>
              ) : null}
            </ShowTicket>
            {actor && d?.item && (d.item.intent || d.item.memory) && <div className="concert-own">{tools(d.item)}</div>}
            <a className="concert-diary-link" href={WORLD + '?tab=my-shows'}>My Shows <span aria-hidden="true">›</span></a>
            <div className="concert-community">
              <PublicList show={show.value} kind="names" refresh={version} reporting={reporting} report={e => { setReporting(false); report(e); }} />
              {show.value.status === 'completed' && (
                <PublicList show={show.value} kind="memories" refresh={version} reporting={reporting} report={e => { setReporting(false); report(e); }} />
              )}
            </div>
            <ShowDetails show={show.value}/>
            {/* One place for every report on this page. Names and memories: pick one with the flag that appears. */}
            <div className="concert-correction">
              {reporting
                ? <p className="report-hint" role="status">Tap the flag next to the name or memory you want to report. <button type="button" className="report-link" onClick={() => setReporting(false)}>Cancel</button></p>
                : <><ReportLink preset={{ entity: 'concert', id: show.value.publicId, name: show.value.venue }} label="Suggest a correction" getToken={sessionToken} /><span aria-hidden="true"> · </span><button type="button" className="report-link" onClick={() => setReporting(true)}>Report a name or memory</button></>}
            </div>
          </div>
        )
      ) : tab === 'account' ? (
        <section className="account-page" aria-labelledby="account-title">
          {guestStart && !actor && <GuestStart onVerified={verified} onCancel={()=>{stash(null);setGuestStart(false);}} onSignIn={()=>{setGuestStart(false);setSignIn(true);}}/>}
          {signIn && !actor && login}
          {restoring ? <Notice /> : !actor ? (
            !signIn && !guestStart && <div className="account-intro">
              <h1 id="account-title">Your Millennium Lights account</h1>
              <p>Keep your fan profile, your linked lightsticks and your concert diary together. You can start as a guest on this device, with no email.</p>
              <div className="account-actions">{FAN_IDENTITY ? <><button className="diary-primary" onClick={()=>setGuestStart(true)}>Start as a guest</button><button onClick={()=>setSignIn(true)}>Sign in</button></> : <button className="diary-primary" onClick={()=>setSignIn(true)}>Sign in</button>}</div>
            </div>
          ) : !d ? <Notice error={personal.error} retry={personal.retry} /> : (
            <AccountPage actor={actor} guest={guest} profile={profile} concerts={d.allCount}
              editingName={renaming || onboarding} nameForm={nameForm}
              onEditName={() => { if (profile) { setName(profile.name); setRenaming(true); } else setOnboarding(true); }}
              onSignOut={signOut} />
          )}
        </section>
      ) : tab === 'my-shows' ? (
        <>
          <h1 className="view-title">My Shows</h1>
          {guestStart && !actor && <GuestStart onVerified={verified} onCancel={()=>{stash(null);setGuestStart(false);}} onSignIn={()=>{setGuestStart(false);setSignIn(true);}}/>}
          {signIn && !actor && login}
          {restoring ? (
            <Notice />
          ) : !actor ? (
            !signIn && !guestStart && <DiaryWelcome onGoogle={AUTH_GOOGLE ? () => setSignIn(true) : undefined}>{FAN_IDENTITY ? <><button className="diary-primary" onClick={()=>setGuestStart(true)}>Start my diary</button><button onClick={()=>setSignIn(true)}>Sign in with email</button></> : <button className="diary-primary" onClick={() => setSignIn(true)}>Sign in with email</button>}</DiaryWelcome>
          ) : !d ? (
            <Notice error={personal.error} retry={personal.retry} />
          ) : (<>
            <MyShows diary={d} group={group} page={page} busy={busy} expanded={expanded} setExpanded={setExpanded}
              onGroup={next=>{if(next===group)return;setGroup(next);setPage(restorePage(readNavigationState('my-page:' + actor + ':' + next, 0)));setExpanded('');}}
              onPage={next=>{setPage(next);setExpanded('');}}
              renderTools={tools}/>
          </>)}
        </>
      ) : (
        <Browse upcoming={tab === 'upcoming'} />
      )}
    </>
  );
}
class Boundary extends Component<{ children: React.ReactNode }, { failed: boolean }> {
  state = { failed: false };
  static getDerivedStateFromError() {
    return { failed: true };
  }
  render() {
    return this.state.failed ? (
      <p>
        Diary unavailable. <a href={HUB}>Open the schedule guide</a>
      </p>
    ) : (
      this.props.children
    );
  }
}
async function start() {
if (import.meta.env.VITE_CONCERTS_DIARY === 'on') {
  const cleanPath =
    location.pathname +
    (publicProfile ? fanPath(publicProfile).slice(WORLD.length) : venue ? venuePath(venue).slice(WORLD.length) : !id && tab !== 'map' ? '?tab=' + tab : '') +
    (['#schedule', '#concert-privacy', '#london', '#las-vegas-sphere'].includes(location.hash) ||
    /^#[a-z-]{2,30}$/.test(location.hash)
      ? location.hash
      : '');
  const emailMessage = FAN_IDENTITY && configured() ? await finishEmailFlow(cleanPath, who=>{const p=pending(null);if(p)stash({...p,actor:who});}) : '';
  // Preserve the navigation origin separately from the canonical auth callback/share URL.
  if (id && showId.test(id)) saveShowOrigin(id, origin);
  const displayPath = id && showId.test(id) && origin ? showLink(id, origin) : cleanPath;
  if (location.pathname + location.search + location.hash !== displayPath)
    history.replaceState(null, '', displayPath);
  if (tab === 'my-shows' || query || venue || publicProfile)
    document.querySelector('meta[name=robots]')?.setAttribute('content', 'noindex,follow');
  if (venue) document.title = venue.name + ' | I Was There | Millennium Lights';
  if (tab === 'account' && !id && !venue && !publicProfile) document.title = 'Your account | Millennium Lights';
  startAnalytics();
  track(id ? 'concert-show-viewed' : tab === 'my-shows' ? 'concert-my-shows-opened' : tab === 'account' ? 'concert-account-opened' : 'concerts-opened');
  createRoot(document.getElementById('diary')!).render(
    <Boundary>
      <Layout emailMessage={emailMessage}/>
    </Boundary>,
  );
}

}
void start();
