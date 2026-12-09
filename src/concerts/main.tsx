import { Component, useEffect, useRef, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { change, configured, detail, owner, sessionClient, type Change } from './api';
import {
  HUB,
  dateText,
  readPending,
  showId,
  showPath,
  validName,
  type Intent,
  type Pending,
  type Show,
} from './domain';
import { Browse, Manage, Notice, PublicList, ShowCard, Tabs } from './Views';
import { SignIn } from './Auth';
import { Suggestion } from './Suggestion';
import { useLoad } from './useLoad';
import { startAnalytics, track } from '../lib/analytics';
import { Atlas } from './Atlas';
import { VenuePage } from './VenuePage';
import { readVenue, venuePath, countryName } from './venue';
import { readShowOrigin, showNavigationPath, showReturn } from './navigation';
import { ConcertHeader } from './ConcertHeader';
import { MPAL, resolveMode, MODES, type Mode } from '../lib/palette';
import { LS } from '../lib/util';
import { FAN_IDENTITY } from '../config';
import { fanId, fanPath } from '../lib/fanPublic';
import { finishEmailFlow } from './identity';
import { GuestStart } from './GuestStart';
import { FanSettings } from './FanAccount';
import { FanProfile } from './FanProfile';
import { mine, store, isDetail } from '../lib/store';
import './style.css';
import './world.css';
const WORLD = '/i-was-there';

const key = 'ml_concert_pending';
const id = location.pathname.startsWith(HUB + '/show/')
  ? location.pathname.slice((HUB + '/show/').length)
  : null;
const params = new URLSearchParams(location.search);
const showOrigin = id ? readShowOrigin(params) : null;
const requestedProfile = params.get('profile');
const publicProfile = FAN_IDENTITY && !id && location.pathname === WORLD && requestedProfile && fanId.test(requestedProfile) ? requestedProfile : null;
const venue = !id && !publicProfile && location.pathname === WORLD ? readVenue(params) : null;
const query = params.get('tab');
const tab = !venue && ['my-shows', 'upcoming', 'browse'].includes(query) ? query : 'map';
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
    if (root) root.style.setProperty('--concert-space', MPAL[lighting].space);
  }, [lighting, clock]);
  function changeMode(next: Mode) {
    LS.set('ml_mode', next);
    setMode(next);
  }
  const [actor, setActor] = useState<string | null>(null),
    [restoring, setRestoring] = useState(configured());
  const [guest,setGuest] = useState(false);
  const previous = useRef<string | null>(null);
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
      <ConcertHeader isAtlas={isAtlas} mode={mode} onChange={changeMode} sharePath={publicProfile ? fanPath(publicProfile) : id && showId.test(id) ? showPath(id) : venue ? venuePath(venue) : WORLD} />
      {import.meta.env.DEV && import.meta.env.VITE_CONCERTS_FIXTURES === 'on' && (
        <p role="note">LOCAL TEST DATA</p>
      )}
      <Tabs tab={publicProfile ? '' : id ? (showOrigin === 'venue' ? 'map' : showOrigin || '') : tab} />
      <div className={isAtlas ? 'world-stage' : 'world-sheet'}>
        {emailMessage && <p className="fan-auth-message" role="status">{emailMessage}</p>}
        {publicProfile ? <FanProfile id={publicProfile}/> : isAtlas ? (
          <Atlas lighting={lighting} />
        ) : venue ? (
          <VenuePage venue={venue} />
        ) : (
          <Workspace key={actor || 'signed-out'} actor={actor} restoring={restoring} guest={guest} />
        )}
      </div>
      <footer className="diary-footer">
        <p>
          Independent, unofficial fan project. Not affiliated with the Backstreet Boys or their management.
        </p>
        <details id="concert-privacy">
          <summary>Concert diary privacy and account deletion</summary>
          <p>
            {FAN_IDENTITY ? 'You can save shows using an anonymous Supabase session. Linking a verified email is optional. Your local session and private lightstick keys are stored in this browser; clearing its data may make an unlinked diary unrecoverable. ' : ''} Email sign-in uses Supabase and the configured email delivery provider. This browser stores your
            session until sign-out or expiry. Plans, attendance and your favorite start private. Each show
            has its own visibility choice. Approved memories can display your approved name separately.
            Sharing an image reveals its contents to recipients.
          </p>
          <p>
            You can remove a show or delete a memory in My Shows. Removing attendance retains a private
            memory draft. To delete your concert account, contact the team through the map’s Contact form
            using your sign-in address, or contact the team while you still have your guest session. The team verifies ownership before deleting the account and its
            diary. Anonymous lightsticks have separate removal keys.
          </p>
        </details>
        <a href="/">Back to the map</a>
      </footer>
    </>
  );
}
function Workspace({ actor, restoring, guest }: { actor: string | null; restoring: boolean; guest: boolean }) {
  const [signIn, setSignIn] = useState(false),
    [guestStart, setGuestStart] = useState(false),
    [version, bump] = useState(0),
    [busy, setBusy] = useState(false),
    [error, setError] = useState('');
  const [name, setName] = useState(''),
    [group, setGroup] = useState('attended'),
    [page, setPage] = useState(0);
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
    actor && (id || tab === 'my-shows') ? owner(actor, id, group, page, s) : Promise.resolve(null),
  );
  const d = personal.value,
    profile = d?.profile;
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
    location.replace(id ? showNavigationPath(id, showOrigin) : WORLD + '?tab=my-shows');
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
    />
  );
  return (
    <>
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
      {guestStart && !actor && <GuestStart onVerified={verified} onCancel={()=>{stash(null);setGuestStart(false);}} onSignIn={()=>{setGuestStart(false);setSignIn(true);}}/>}
      {signIn && !actor && login}
      {(renaming || onboarding) && actor && nameForm}
      {id ? (
        !show.value ? (
          show.value === null ? (
            <p>
              This performance is unavailable. <a href={WORLD + '?tab=browse'}>Browse Shows</a>
            </p>
          ) : (
            <Notice error={show.error} retry={show.retry} />
          )
        ) : (
          <>
            <ShowHeading show={show.value} />
            {actor && !d ? (
              <Notice error={personal.error} retry={personal.retry} />
            ) : (
              <>
                {show.value.eligible && show.value.eligible !== d?.item?.intent && (
                  <button
                    className="diary-primary show-attendance-action"
                    disabled={busy || restoring || signIn || guestStart}
                    onClick={() => save(show.value.eligible)}
                  >
                    {show.value.eligible === 'going' ? "I'm going" : 'I was there'}
                  </button>
                )}
                {actor && d?.item && (d.item.intent || d.item.memory) && tools(d.item)}
              </>
            )}
            <p>
              <a href={WORLD + '?tab=my-shows'}>My Shows</a>
            </p>
            <PublicList show={show.value} kind="names" refresh={version} report={report} />
            {show.value.status === 'completed' && (
              <PublicList show={show.value} kind="memories" refresh={version} report={report} />
            )}
            <Suggestion show={show.value} />
          </>
        )
      ) : tab === 'my-shows' ? (
        <>
          <h1 className="view-title">My Shows</h1>
          {restoring ? (
            <Notice />
          ) : !actor ? (
            !signIn && !guestStart && (FAN_IDENTITY ? <><button className="diary-primary" onClick={()=>setGuestStart(true)}>Start my diary</button><button onClick={()=>setSignIn(true)}>Already linked an email? Sign in</button></> : <button onClick={() => setSignIn(true)}>Sign in to My Shows</button>)
          ) : !d ? (
            <Notice error={personal.error} retry={personal.retry} />
          ) : (
            <>
              <p>
                {d.total} attended {d.total === 1 ? 'show' : 'shows'}
              </p>
              <section className="diary-favorite">
                <h3>Favorite Show</h3>
                {d.favorite ? (
                  <a href={showNavigationPath(d.favorite.publicId, 'my-shows')} >
                    {d.favorite.city} · {dateText(d.favorite.localDate)}
                  </a>
                ) : (
                  <p>Choose a favorite from your attended shows.</p>
                )}
              </section>
              <div className="diary-tabs">
                {[
                  ['upcoming', 'Upcoming'],
                  ['attended', 'Attended'],
                  ['unresolved', 'Past plans / Needs confirmation'],
                ].map(([value, label]) => (
                  <button
                    key={value}
                    aria-pressed={group === value}
                    onClick={() => {
                      setGroup(value);
                      setPage(0);
                    }}
                  >
                    {label}
                  </button>
                ))}
              </div>
              {d.allCount === 0 ? (
                <p>
                  Your concert history starts here. Find a show you went to and tap <b>I was there</b>.{' '}
                  <a href={WORLD + '?tab=browse'}>Browse Shows</a>
                </p>
              ) : !d.items.length ? (
                <p>No shows in this group.</p>
              ) : null}
              {d.items.map((item) => (
                <div key={item.show.publicId}>
                  <ShowCard show={item.show} origin="my-shows" />
                  {tools(item)}
                </div>
              ))}
              {page > 0 && <button onClick={() => setPage((p) => p - 1)}>Previous page</button>}
              {(page + 1) * 25 < d.groupCount && (
                <button onClick={() => setPage((p) => p + 1)}>Next page</button>
              )}
              {profile && (
                <button
                  onClick={() => {
                    setName(profile.name);
                    setRenaming(true);
                  }}
                >
                  Rename display name
                </button>
              )}
              {FAN_IDENTITY && <FanSettings actor={actor} guest={guest} hasProfile={!!profile} onName={()=>setOnboarding(true)}/>}
              {!guest && <button
                onClick={async () => {
                  stash(null);
                  const { error } = await sessionClient().auth.signOut({ scope: 'local' });
                  if (error) setError('Sign-out failed. Try again.');
                }}
              >
                Sign out
              </button>}
              {guest && <p className="fan-linked-note">Link your email before signing out or clearing browser data. An unlinked guest diary cannot be recovered on another device.</p>}
            </>
          )}
        </>
      ) : (
        <Browse upcoming={tab === 'upcoming'} />
      )}
    </>
  );
}
function ShowHeading({ show }: { show: Show }) {
  const back = showReturn(showOrigin, show);
  const venueHref = venuePath({name: show.venue, city: show.city, country: show.country});
  return (
    <>
      <a className="show-back venue-back" href={back.href}>
        <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M19 12H5m6 6-6-6 6-6"/></svg>{back.label}
      </a>
      <header className="diary-show show-ticket">
        <p className="show-ticket-kicker">{show.artist}</p>
        <h1>{dateText(show.localDate)}</h1>
        <h2 className="venue-name">{show.venue}</h2>
        <p className="show-ticket-location">{show.city} · {countryName(show.country)}</p>
        {(show.tour || show.label || show.localTime) && <p className="show-ticket-tour">{[show.tour, show.label, show.localTime].filter(Boolean).join(' · ')}</p>}
        <div className="show-ticket-meta"><span className="show-status" data-status={show.status}>{show.status === 'completed' ? 'Historical show' : show.status === 'scheduled' ? 'Upcoming show' : show.status}</span><a href={venueHref}>View venue <svg viewBox="0 0 24 24" aria-hidden="true"><path d="m9 6 6 6-6 6"/></svg></a></div>
        {show.previousDate && <p>Rescheduled from {dateText(show.previousDate)}.</p>}
        {show.replacementId && <a href={showNavigationPath(show.replacementId, showOrigin)}>View the replacement performance</a>}
        <details className="show-source"><summary>Show information</summary><p>{show.timezone || 'Venue time zone unconfirmed'}</p><p><a href={show.sourceUrl} rel="noreferrer">Source</a> · Checked {show.checkedAt}</p></details>
      </header>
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
    (publicProfile ? fanPath(publicProfile).slice(WORLD.length) : venue ? venuePath(venue).slice(WORLD.length) : id && showOrigin ? '?from=' + showOrigin : !id && tab !== 'map' ? '?tab=' + tab : '') +
    (['#schedule', '#concert-privacy', '#london', '#las-vegas-sphere'].includes(location.hash) ||
    /^#[a-z-]{2,30}$/.test(location.hash)
      ? location.hash
      : '');
  const emailMessage = FAN_IDENTITY && configured() ? await finishEmailFlow(cleanPath, who=>{const p=pending(null);if(p)stash({...p,actor:who});}) : '';
  if (location.pathname + location.search + location.hash !== cleanPath)
    history.replaceState(null, '', cleanPath);
  if (tab === 'my-shows' || query || venue || publicProfile)
    document.querySelector('meta[name=robots]')?.setAttribute('content', 'noindex,follow');
  if (venue) document.title = venue.name + ' | I Was There | Millennium Lights';
  startAnalytics();
  track(id ? 'concert-show-viewed' : tab === 'my-shows' ? 'concert-my-shows-opened' : 'concerts-opened');
  createRoot(document.getElementById('diary')!).render(
    <Boundary>
      <Layout emailMessage={emailMessage}/>
    </Boundary>,
  );
}

}
void start();
