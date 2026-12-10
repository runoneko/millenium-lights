import { useEffect, useRef, useState } from 'react';
import { sessionClient } from './api';
import { assertNoEmailFlow, withBrowserAuthLock } from './identity';
import { fanPublicRpc } from '../lib/fanPublic';
import { mountTurnstile, turnstileOn } from '../lib/turnstile';
export function useAuthCaptcha(enabled: boolean) {
  const widget=useRef<HTMLDivElement>(null), bot=useRef<Awaited<ReturnType<typeof mountTurnstile>>>(null);
  useEffect(()=>{
    if(!enabled) return;
    let live=true;
    mountTurnstile(widget.current).then(x=>{ if(live) bot.current=x; else x.dispose(); });
    return ()=>{live=false;bot.current?.dispose();bot.current=null;};
  },[enabled]);
  function token() {
    const t=bot.current?.token();
    if (enabled && (!import.meta.env.DEV || turnstileOn()) && !t) throw Error('Please wait for the security check and try again.');
    return t || undefined;
  }
  return {widget,token,reset:()=>bot.current?.reset()};
}
export function GuestStart({onVerified,onCancel,onSignIn}:{onVerified:(actor:string)=>void;onCancel:()=>void;onSignIn:()=>void}) {
  const [busy,setBusy]=useState(false),[error,setError]=useState('');
  const lock=useRef(false), captcha=useAuthCaptcha(true);
  async function start() {
    if(lock.current) return; lock.current=true;setBusy(true);setError('');
    try {
      if(!await fanPublicRpc<boolean>('concert_identity_ready',{})) throw Error('The diary is not accepting new guest sessions yet.');
      const actor=await withBrowserAuthLock(async()=>{
        assertNoEmailFlow();
        const c=sessionClient(); const {data:existing}=await c.auth.getSession();
        if(existing.session) throw Error('Another tab has opened a diary. Refresh to use that session.');
        const {data,error}=await c.auth.signInAnonymously({options:{captchaToken:captcha.token()}});
        if(error||!data.user||!data.session) throw Error('Could not start your diary. Check the security challenge and try again.');
        return data.user.id;
      });
      onVerified(actor);
    } catch(e) {setError(e instanceof Error?e.message:'Could not start your diary.');captcha.reset();}
    finally {lock.current=false;setBusy(false);}
  }
  return <section className="diary-box fan-account auth-box"><span className="auth-icon" aria-hidden="true"><svg viewBox="0 0 24 24"><path d="M4 5h16v5a2 2 0 0 0 0 4v5H4v-5a2 2 0 0 0 0-4V5Z"/></svg></span><h2>Your concert diary</h2><p>No registration needed. You can access your saved shows from this browser. Link an email later if you want to use another device.</p><div ref={captcha.widget}/><div className="auth-actions"><button className="diary-primary" disabled={busy} onClick={start}>{busy?'Opening your diary…':'Continue on this device'}</button><button disabled={busy} onClick={onSignIn}>I already have an account</button><button className="diary-link" disabled={busy} onClick={onCancel}>Cancel</button></div>{error && <p role="alert" className="auth-error">{error}</p>}</section>;
}
