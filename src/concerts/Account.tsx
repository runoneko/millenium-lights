import { useEffect, useRef, type ReactNode } from 'react';
import { AccountIcon } from '../components/Icons';
import { EmailLink, LightSettings, VisibilitySettings, useIdentity } from './FanAccount';
import { fanId, fanPath } from '../lib/fanPublic';
import { BackLink } from './Views';
import { accountReturn } from '../lib/accountReturn';

function Section({ title, meta, children, id, refEl }: { title: string; meta?: ReactNode; children: ReactNode; id?: string; refEl?: React.Ref<HTMLDetailsElement> }) {
  return <details className="concert-legal account-section" id={id} ref={refEl}><summary>{title}{meta ? <small>{meta}</small> : null}</summary><div className="account-section-body">{children}</div></details>;
}

export interface AccountProfile { name: string; approved: boolean }
/** Millennium Lights account: one overview and compact sections. Signed-in accounts only (sign-in lives in main). */
export function AccountPage({ actor, guest, profile, concerts, editingName, nameForm, onEditName, onSignOut }: {
  actor: string; guest: boolean; profile: AccountProfile | null | undefined; concerts: number;
  editingName: boolean; nameForm: ReactNode; onEditName: () => void; onSignOut: () => void;
}) {
  const id = useIdentity(actor, profile ? profile.name + '|' + profile.approved : '');
  const security = useRef<HTMLDetailsElement>(null), personal = useRef<HTMLDetailsElement>(null);
  // "Choose a display name" can be pressed in another section: open Personal information and put the cursor in the form.
  function editName() { if (personal.current) personal.current.open = true; onEditName(); }
  useEffect(() => {
    if (!editingName || !personal.current) return;
    personal.current.open = true;
    const input = personal.current.querySelector<HTMLInputElement>('input[autocomplete=nickname]');
    input?.scrollIntoView({ block: 'center' }); input?.focus();
  }, [editingName]);
  const s = id.state;
  const publicLink = s?.visible && s.approved && s.publicId && fanId.test(s.publicId) ? fanPath(s.publicId) : null;
  const status = guest ? 'Guest account on this browser' : 'Signed in';
  const b = accountReturn();
  return <div className="account">
    <BackLink href={b.href} label={b.label} />
    <header className="account-overview">
      <div className="fan-avatar" aria-hidden="true">{profile ? Array.from(profile.name)[0]?.toUpperCase() : <AccountIcon />}</div>
      <h1 id="account-title">{profile?.name || 'Your account'}</h1>
      <p className="account-status">{status}{profile && !profile.approved ? ' · name awaiting review' : ''}{s ? ' · profile ' + (!s.visible ? 'private' : s.approved ? 'public' : 'public after review') : ''}</p>
      <div className="account-overview-actions">
        {publicLink && <a className="diary-link" href={publicLink}>View my public profile</a>}
      </div>
      {guest && <p className="account-warning">Your diary and settings live only in this browser until you link an email. <a href="#account-security" onClick={() => { if (security.current) security.current.open = true; }}>Keep them safe</a></p>}
    </header>

    <Section title="Personal information" refEl={personal}>
      <div className="account-name-row">
        <p><span>Display name</span><strong>{profile?.name || 'Not chosen yet'}</strong></p>
        {!editingName && <button type="button" className="account-small" onClick={editName}>{profile ? 'Change display name' : 'Choose a display name'}</button>}
      </div>
      {editingName && nameForm}
      <p className="account-field"><span>Concerts in your diary</span><strong>{concerts}</strong></p>
    </Section>

    <Section title="Privacy & visibility" meta={s ? (s.visible ? 'Public' : 'Private') : null}>
      <VisibilitySettings id={id} hasProfile={!!profile} onName={editName} />
    </Section>

    <Section title="My lightsticks" meta={s ? String(s.lights.length) : null}>
      <LightSettings id={id} hasProfile={!!profile} />
    </Section>

    <details className="concert-legal account-section" id="account-security" ref={security}><summary>Account & security</summary><div className="account-section-body">
      {guest ? <>
        <p>You are using a guest account. It is stored in this browser: clearing browser data or signing out loses access to a diary that has no linked email, and it cannot be recovered on another device.</p>
        <EmailLink actor={actor} shows={concerts} />
      </> : <>
        <p>Your account is linked. Sign in with the same method on any device to open your diary.</p>
      </>}
    </div></details>

    <Section title="Account deletion & privacy">
      <p>You can remove a show or delete a memory in My Shows. To access, correct or delete your data or your whole account, write through the Contact form on the map from your sign-in address{guest ? ', or while you still have this guest session' : ''}. We verify ownership before deleting anything. Anonymous lightsticks have their own removal keys.</p>
      <p><a href="/privacy">Privacy Policy</a> · <a href="/terms">Terms of Use</a></p>
    </Section>
    {!guest && <div className="account-signout"><button type="button" className="account-small" onClick={onSignOut}>Sign out</button></div>}
  </div>;
}
