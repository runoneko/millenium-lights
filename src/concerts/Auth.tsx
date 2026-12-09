import { useEffect, useRef, useState } from 'react';
import { sessionClient } from './api';
import { track } from '../lib/analytics';
import { FAN_IDENTITY } from '../config';
import { authFlowOwner, assertEmailFlowOwner, beginEmailFlow, clearEmailFlow, withBrowserAuthLock } from './identity';
import { useAuthCaptcha } from './GuestStart';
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
    [busy, setBusy] = useState(false);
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
      const id = location.pathname.startsWith(HUB + '/show/') ? location.pathname.slice((HUB + '/show/').length) : null;
      if (id) saveShowOrigin(id, readOrigin(new URLSearchParams(location.search).get('from')));
      const path = id ? showPath(id) : sectionPath('my-shows');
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
  return (
    <section className="diary-box">
      <h2>Sign in to My Shows</h2>
      {FAN_IDENTITY && <p>Use the email you have already linked to your diary. Open the link in this browser.</p>}
      <form
        onSubmit={(e) => {
          e.preventDefault();
          void (sent ? verify() : send());
        }}
      >
        <label>
          Email address
          <input
            type="email"
            autoComplete="email"
            required
            readOnly={sent}
            value={email}
            onChange={(e) => setEmail(e.target.value)}
          />
        </label>
        {FAN_IDENTITY && <div ref={captcha.widget}/>}
        {sent && (
          <label>
            {FAN_IDENTITY ? 'Or enter the code if your email includes one' : 'Code from your email'}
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
        <button disabled={busy}>{sent ? 'Verify code' : FAN_IDENTITY ? 'Send magic link' : 'Send sign-in code'}</button>
        {sent && (
          <button type="button" disabled={busy || seconds > 0} onClick={send}>
            {FAN_IDENTITY?'Resend email':'Resend code'} {seconds > 0 ? '(' + seconds + 's)' : ''}
          </button>
        )}
        <button type="button" disabled={busy} onClick={()=>void withBrowserAuthLock(async()=>{if(FAN_IDENTITY)clearEmailFlow(flowOwner.current);onCancel();})}>
          Cancel
        </button>
        <p role="alert">{error}</p>
      </form>
    </section>
  );
}
