import { useEffect, useRef, useState } from 'react';
import { sessionClient } from './api';
import { track } from '../lib/analytics';
import { AUTH_GOOGLE, AUTH_MAGIC_LINK, AUTH_PASSWORD, FAN_IDENTITY } from '../config';
import { authFlowOwner, assertEmailFlowOwner, beginEmailFlow, clearEmailFlow, withBrowserAuthLock } from './identity';
import { useAuthCaptcha } from './GuestStart';
import { GoogleButton } from './GoogleButton';
import { readOrigin, saveShowOrigin, sectionPath } from './navigation';
import { HUB, showPath } from './domain';
export function SignIn({
  onVerified,
  onCancel,
}: {
  onVerified: (actor: string) => void;
  onCancel: () => void;
}) {
  const [email, setEmail] = useState(''),
    [code, setCode] = useState(''),
    [sent, setSent] = useState(false),
    [busy, setBusy] = useState(false),
    [password, setPassword] = useState('');
  const usePassword = AUTH_PASSWORD && (!AUTH_MAGIC_LINK || !sent);   // password form unless an email link is already on its way
  const [error, setError] = useState(''),
    [seconds, setSeconds] = useState(0);
  const captcha = useAuthCaptcha(FAN_IDENTITY);
  const lock=useRef(false), flowOwner=useRef(authFlowOwner());
  useEffect(() => {
    if (!seconds) return;
    const t = setTimeout(() => setSeconds((s) => s - 1), 1000);
    return () => clearTimeout(t);
  }, [seconds]);
  async function send() {
    if(lock.current) return; lock.current=true;
    setError('');
    setBusy(true);
    try {
      await withBrowserAuthLock(async()=>{
      const c = sessionClient();
      if (FAN_IDENTITY && (await c.auth.getSession()).data.session) throw Error('Session already active');
      const captchaToken = captcha.token();
      const path = destination();
      const { error } = await c.auth.signInWithOtp({ email: email.trim(), ...(FAN_IDENTITY ? {options:{shouldCreateUser:false,emailRedirectTo:beginEmailFlow('login',null,path,flowOwner.current),captchaToken}} : {}) });
      if (error) {if(FAN_IDENTITY)clearEmailFlow(flowOwner.current);throw error;}
      });
      setSent(true);
      setSeconds(60);
      track('concert-auth-started');
    } catch {
      setError('The sign-in email could not be sent. Check the address, security challenge, or an active request in another tab.');
    } finally {
      captcha.reset();
      lock.current=false;setBusy(false);
    }
  }
  async function verify() {
    if(lock.current) return;lock.current=true;
    setBusy(true);
    setError('');
    try {
      const {data,error}=await withBrowserAuthLock(async()=>{
        const c=sessionClient();
        if(FAN_IDENTITY&&(await c.auth.getSession()).data.session) throw Error('Session already active');
        if(FAN_IDENTITY) assertEmailFlowOwner(flowOwner.current,'login',null);
        const result=await c.auth.verifyOtp({type:'email',email:email.trim(),token:code.trim()});
        if (!result.error && result.data.user && FAN_IDENTITY) {
          if(result.data.user.is_anonymous || !result.data.user.email_confirmed_at) {await c.auth.signOut({scope:'local'});throw Error('Email not verified');}
          clearEmailFlow(flowOwner.current);
        }
        return result;
      });
      if (error || !data.user) throw error || Error('Verification returned no user');
      onVerified(data.user.id);
    } catch {
      setError('The code is invalid or expired. Request a new code and try again.');
    } finally {
      lock.current=false;setBusy(false);
    }
  }
  function destination() {
    const id = location.pathname.startsWith(HUB + '/show/') ? location.pathname.slice((HUB + '/show/').length) : null;
    if (id) saveShowOrigin(id, readOrigin(new URLSearchParams(location.search).get('from')));
    return id ? showPath(id) : sectionPath(new URLSearchParams(location.search).get('tab') === 'account' ? 'account' : 'my-shows');
  }
  // Google: the same PKCE return path as the email link (finishEmailFlow exchanges the code in this browser).
  async function google() {
    if(lock.current) return; lock.current=true;
    setError(''); setBusy(true);
    try {
      await withBrowserAuthLock(async()=>{
        const c = sessionClient();
        if ((await c.auth.getSession()).data.session) throw Error('Session already active');
        const redirectTo = beginEmailFlow('login', null, destination(), flowOwner.current);
        const { error } = await c.auth.signInWithOAuth({ provider: 'google', options: { redirectTo } });
        if (error) { clearEmailFlow(flowOwner.current); throw error; }
      });
      track('concert-auth-google');
    } catch { setError('Google sign-in could not start. Close other diary tabs and try again.'); lock.current=false; setBusy(false); }
  }
  async function passwordSignIn() {
    if(lock.current) return; lock.current=true;
    setError(''); setBusy(true);
    try {
      const user = await withBrowserAuthLock(async()=>{
        const c = sessionClient();
        if ((await c.auth.getSession()).data.session) throw Error('Session already active');
        const { data, error } = await c.auth.signInWithPassword({ email: email.trim(), password, options: { captchaToken: captcha.token() } });
        if (error || !data.user || data.user.is_anonymous) { await c.auth.signOut({ scope: 'local' }); throw Error('Sign-in failed'); }
        return data.user;
      });
      track('concert-auth-password');
      onVerified(user.id);
    } catch { setError('Email or password is not right. Check them and try again.'); }
    finally { captcha.reset(); lock.current=false; setBusy(false); }
  }
  return (
    <section className="diary-box auth-box" aria-labelledby="signin-title">
      <span className="auth-icon" aria-hidden="true"><svg viewBox="0 0 24 24"><path d="M4 6h16v12H4zM4 7l8 6 8-6"/></svg></span>
      <h2 id="signin-title">{sent && !usePassword ? 'Check your inbox' : 'Sign in to My Shows'}</h2>
      {sent
        ? <p role="status">{FAN_IDENTITY ? <>We sent a sign-in link to <b>{email.trim()}</b>. Open it in this browser. It can take a minute, so check your spam folder too.</> : <>We sent a code to <b>{email.trim()}</b>. It can take a minute, so check your spam folder too.</>}</p>
        : <p>{usePassword ? 'Sign in with the email and password of your diary.' : FAN_IDENTITY ? (AUTH_MAGIC_LINK ? 'Enter the email linked to your diary and we will send you a sign-in link. Open it in this browser.' : 'Sign in with Google to open your diary on this device.') : 'Enter your email and we will send you a sign-in code.'}</p>}
      {AUTH_GOOGLE && !sent && <><GoogleButton text="signin" disabled={busy} onClick={() => void google()}/>{(AUTH_PASSWORD || AUTH_MAGIC_LINK) && <p className="auth-or">or use your email</p>}</>}
      {(AUTH_PASSWORD || AUTH_MAGIC_LINK) && <form
        onSubmit={(e) => {
          e.preventDefault();
          void (usePassword ? passwordSignIn() : sent ? verify() : send());
        }}
      >
        <label>
          Email address
          <input
            type="email"
            autoComplete="email"
            placeholder="you@example.com"
            required
            readOnly={sent}
            value={email}
            onChange={(e) => setEmail(e.target.value)}
          />
        </label>
        {usePassword && (
          <label>
            Password
            <input type="password" autoComplete="current-password" required minLength={10} value={password} onChange={(e) => setPassword(e.target.value)} />
          </label>
        )}
        {FAN_IDENTITY && <div ref={captcha.widget}/>}
        {sent && (
          <label>
            {FAN_IDENTITY ? 'Or enter the code, if your email includes one' : 'Code from your email'}
            <input
              autoFocus
              autoComplete="one-time-code"
              inputMode="numeric"
              pattern="[0-9]{6,10}"
              required
              value={code}
              onChange={(e) => setCode(e.target.value)}
            />
          </label>
        )}
        <button className="diary-primary" disabled={busy}>{usePassword ? (busy ? 'Signing in…' : 'Sign in') : sent ? 'Verify code' : busy ? 'Sending…' : FAN_IDENTITY ? 'Send sign-in link' : 'Send sign-in code'}</button>
        {AUTH_PASSWORD && AUTH_MAGIC_LINK && !sent && <button type="button" disabled={busy || !email.trim()} onClick={() => void send()}>Email me a sign-in link instead</button>}
        {sent && (
          <button type="button" disabled={busy || seconds > 0} onClick={send}>
            {FAN_IDENTITY?'Resend email':'Resend code'} {seconds > 0 ? '(' + seconds + 's)' : ''}
          </button>
        )}
        <button type="button" className="diary-link" disabled={busy} onClick={()=>void withBrowserAuthLock(async()=>{if(FAN_IDENTITY)clearEmailFlow(flowOwner.current);onCancel();})}>
          Cancel
        </button>
        {error && <p role="alert" className="auth-error">{error}</p>}
      </form>}
      {!(AUTH_PASSWORD || AUTH_MAGIC_LINK) && error && <p role="alert" className="auth-error">{error}</p>}
      {!(AUTH_PASSWORD || AUTH_MAGIC_LINK) && <button type="button" className="diary-link" disabled={busy} onClick={onCancel}>Cancel</button>}
    </section>
  );
}
