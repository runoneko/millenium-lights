import { useEffect, useRef, useState } from 'react';
import { AUTH_GOOGLE, AUTH_MAGIC_LINK, AUTH_PASSWORD } from '../config';
import { sessionClient } from './api';
import { authFlowOwner, assertEmailFlowOwner, beginEmailFlow, clearEmailFlow, identityChange, identityStatus, withBrowserAuthLock, type IdentityStatus } from './identity';
import { saveLinkedHint } from '../lib/fanPublic';
import { mine, store, isDetail } from '../lib/store';
import { useLoad } from './useLoad';
import { Notice } from './Views';
import { GoogleButton } from './GoogleButton';

export function EmailLink({actor,shows=0}:{actor:string;shows?:number}) {
  const [switching,setSwitching]=useState(false);
  const [email,setEmail]=useState(''),[password,setPassword]=useState(''),[code,setCode]=useState(''),[sent,setSent]=useState(false),[busy,setBusy]=useState(false),[error,setError]=useState('');
  const lock=useRef(false), flowOwner=useRef(authFlowOwner());
  async function submit(e: React.FormEvent) {
    e.preventDefault(); if(lock.current) return; lock.current=true;setBusy(true);setError('');
    try {
      await withBrowserAuthLock(async()=>{
      const c=sessionClient(); const {data:prior}=await c.auth.getSession();
      if(prior.session?.user.id!==actor || !prior.session.user.is_anonymous) throw Error('Your session changed. Refresh this page.');
      if(sent) {
        assertEmailFlowOwner(flowOwner.current,'link',actor);
        const {data,error}=await c.auth.verifyOtp({email:email.trim(),token:code.trim(),type:'email_change'});
        if(!error && data.user && data.user.id!==actor){await c.auth.signOut({scope:'local'});clearEmailFlow(flowOwner.current);throw Error('Unexpected account after verification.');}
        if(error || data.user?.id!==actor || data.user.is_anonymous || !data.user.email_confirmed_at) throw Error('The code could not be verified. Your diary is still on this browser.');
        clearEmailFlow(flowOwner.current);location.replace('/i-was-there?tab=account');return;
      }
      const redirect=beginEmailFlow('link',actor,'/i-was-there?tab=account',flowOwner.current);
      const {data:upd,error}=await c.auth.updateUser(password?{email:email.trim(),password}:{email:email.trim()},{emailRedirectTo:redirect});
      if(error) { clearEmailFlow(flowOwner.current); throw Error('Could not link this email. If it already belongs to a diary, use "I already have an account" below. We will not replace your existing history.'); }
      // Without email confirmation (project setting) the address is applied at once: the same diary is now a normal account.
      if(upd.user && upd.user.id===actor && !upd.user.is_anonymous && !upd.user.new_email) {clearEmailFlow(flowOwner.current);location.replace('/i-was-there?tab=account');return;}
      if(!AUTH_MAGIC_LINK) { clearEmailFlow(flowOwner.current); throw Error('Email confirmation is required but email sending is not ready yet. Try again later or use Google.'); }
      setSent(true);
      });
    } catch(e) {setError(e instanceof Error?e.message:'Could not link email.');}
    finally {lock.current=false;setBusy(false);}
  }
  async function google() {
    if(lock.current) return; lock.current=true;setBusy(true);setError('');
    try {
      await withBrowserAuthLock(async()=>{
        const c=sessionClient(); const {data:prior}=await c.auth.getSession();
        if(prior.session?.user.id!==actor || !prior.session.user.is_anonymous) throw Error('Your session changed. Refresh this page.');
        const redirectTo=beginEmailFlow('link',actor,'/i-was-there?tab=account',flowOwner.current);
        const {error}=await c.auth.linkIdentity({provider:'google',options:{redirectTo}});
        if(error){clearEmailFlow(flowOwner.current);throw Error('Could not link Google. If that Google account already has a diary, use "I already have an account" below.');}
      });
    } catch(e) {setError(e instanceof Error?e.message:'Could not link Google.');lock.current=false;setBusy(false);}
  }
  async function switchAccount() {
    if(lock.current) return; lock.current=true;setBusy(true);setError('');
    try{
      await withBrowserAuthLock(async()=>{
        const c=sessionClient(); const {data:prior}=await c.auth.getSession();
        if(prior.session?.user.id!==actor || !prior.session.user.is_anonymous) throw Error('Your session changed. Refresh this page.');
        clearEmailFlow(flowOwner.current);
        await c.auth.signOut({scope:'local'});
      });
      location.replace('/i-was-there?tab=account&signin=1');
    }catch(e){setError(e instanceof Error?e.message:'Could not switch accounts.');lock.current=false;setBusy(false);}
  }
  const showForm=AUTH_PASSWORD||AUTH_MAGIC_LINK;
  return <section className="diary-box fan-account"><h2>Keep your memories safe</h2><p>Your diary is accessible from this browser. Link an account to recover it and access your shows on another device.</p>{AUTH_GOOGLE&&!sent?<GoogleButton text="continue" disabled={busy} onClick={()=>void google()}/>:null}{showForm?<form onSubmit={submit}><label>Email address<input type="email" autoComplete="email" maxLength={254} required value={email} readOnly={sent} onChange={e=>setEmail(e.target.value)}/></label>{AUTH_PASSWORD&&!sent?<label>Password (at least 10 characters)<input type="password" autoComplete="new-password" minLength={10} maxLength={72} required={!AUTH_MAGIC_LINK} value={password} onChange={e=>setPassword(e.target.value)}/></label>:null}{sent?<><p>Open the confirmation link in this browser, or enter the code if your email contains one.</p><label>Confirmation code<input required inputMode="numeric" autoComplete="one-time-code" pattern="[0-9]{6,10}" value={code} onChange={e=>setCode(e.target.value)}/></label></>:null}<button disabled={busy} className="diary-primary">{sent?'Verify code':password?'Link email and password':'Link my email'}</button><button type="button" disabled={busy} onClick={()=>void withBrowserAuthLock(async()=>{setSent(false);setCode('');clearEmailFlow(flowOwner.current);setError('');})}>Reset email request</button><p role="alert">{error}</p></form>:<p role="alert">{error}</p>}{!switching?<button type="button" className="diary-link" disabled={busy} onClick={()=>setSwitching(true)}>I already have an account</button>:<div className="fan-switch"><p>{shows>0?'This guest diary has '+shows+' show'+(shows===1?'':'s')+'. They will not move to your account, and they stay only on this device.':'This guest diary is empty.'} Continue to sign in to the account you already use.</p><button type="button" className="diary-primary" disabled={busy} onClick={()=>void switchAccount()}>Sign in to my account</button><button type="button" disabled={busy} onClick={()=>setSwitching(false)}>Stay as guest</button></div>}</section>;
}
/**
 * One identity state for the whole account page: a single concert_identity_status request, a single mutation lock
 * and a single refresh. Privacy and lightstick controls share it, so a link, unlink or visibility change shows up in
 * every control at once, and two handlers can never write at the same time.
 */
export interface Identity {
  state: IdentityStatus | undefined; error: string | undefined; retry: () => void; busy: boolean; problem: string;
  update: (args: Parameters<typeof identityChange>[1]) => Promise<void>;
  linkAll: (ids: string[]) => Promise<void>;
}
export function useIdentity(actor: string, profileKey = ''): Identity {
  const [version,bump]=useState(0),[busy,setBusy]=useState(false),[problem,setProblem]=useState('');
  const lock=useRef(false);
  // profileKey changes when the display name or its moderation changes, so approval and public-profile state re-read too.
  const owned=useLoad('fan:'+actor+':'+version+':'+profileKey,s=>identityStatus(actor,s));
  // Keep showing the last known state while re-reading (no flicker), but block changes until the fresh state arrives.
  const last=useRef<IdentityStatus|undefined>(undefined);
  if(owned.value) last.current=owned.value;
  const state=owned.value??last.current, refreshing=!owned.value&&!!last.current&&!owned.error;
  useEffect(()=>{if(owned.value?.lights) saveLinkedHint(owned.value.lights.map(x=>x.id));},[owned.value]);
  async function run(task:()=>Promise<void>, fallback:string) {
    if(lock.current||refreshing) return; lock.current=true;setBusy(true);setProblem('');
    try{await task();}catch(e){setProblem(e instanceof Error?e.message:fallback);}
    finally{lock.current=false;setBusy(false);bump(x=>x+1);}   // always re-read: a partial batch must not leave stale controls
  }
  return {
    state, error: owned.error, retry: owned.retry, busy: busy||refreshing, problem,
    update: args=>run(()=>identityChange(actor,args),'Could not save your settings.'),
    linkAll: ids=>run(async()=>{for(const id of ids){const token=mine.all().find(x=>x.id===id)?.token;if(!token) throw Error('The private key is no longer available on this browser.');await identityChange(actor,{p_op:'link',p_light:id,p_token:token});}},'Could not link your lightstick.'),
  };
}
/** Lightsticks lit from this browser (their private keys are here). Names come from the public map data. */
function useLocalLights() {
  const [local,setLocal]=useState<{id:string;name:string}[]>([]);
  useEffect(()=>{
    let live=true;
    const keys=mine.all().filter(x=>x.token).slice(-20);
    setLocal(keys.map(x=>({id:x.id,name:'Lightstick '+x.id})));
    if(keys.length) store.init().then(()=>store.byIds(keys.map(x=>x.id))).then(rows=>{
      if(live) setLocal(keys.map(x=>{const d=rows.find(y=>y.id===x.id);return {id:x.id,name:d&&isDetail(d)?[d.name||'My lightstick',d.city].filter(Boolean).join(' · '):'Lightstick '+x.id};}));
    }).catch(()=>{});
    return ()=>{live=false;};
  },[]);
  return local;
}
export function VisibilitySettings({id,hasProfile,onName}:{id:Identity;hasProfile:boolean;onName:()=>void}) {
  const {state,busy}=id;
  if(!hasProfile) return <><p>Choose a display name first. Your profile stays private until you turn it on.</p><button onClick={onName}>Choose a display name</button></>;
  if(!state) return <Notice error={id.error} retry={id.retry}/>;
  return <>
    <p>Private by default. A public profile shows only the past concerts you have individually marked as public. Upcoming plans, private memories and your email are never included.</p>
    <label className="fan-check"><input type="checkbox" checked={state.visible} disabled={busy||(!state.ready&&!state.visible)} onChange={e=>void id.update({p_op:'visibility',p_visible:e.target.checked})}/> Make my fan profile public</label>
    {!state.ready&&!state.visible&&<p className="fan-paused">Public profiles are not open yet. This option will unlock when they are.</p>}
    {state.visible&&!state.approved&&<p>Your name is awaiting moderation. Your public profile will become available when it is approved.</p>}
    <p role="alert">{id.problem}</p>
  </>;
}
export function LightSettings({id,hasProfile}:{id:Identity;hasProfile:boolean}) {
  const local=useLocalLights();
  const {state,busy}=id;
  if(!hasProfile) return <p>Choose a display name first, then you can link the lightsticks lit from this browser.</p>;
  if(!state) return <Notice error={id.error} retry={id.retry}/>;
  const free=local.filter(l=>!state.lights.some(x=>x.id===l.id));
  return <>
    <p>Linked lightsticks open your concerts from your light on the map. When your profile is public, linked published lightsticks show a View fan profile button. Unlinking never removes your light.</p>
    {state.lights.map(l=><div className="fan-light-row" key={l.id}><span>{l.name||'My lightstick'}<small>{l.status==='published'?'Linked':'Not publicly available'}</small></span><button disabled={busy} onClick={()=>void id.update({p_op:'unlink',p_light:l.id})}>Unlink</button></div>)}
    {free.map(l=><div className="fan-light-row" key={l.id}><span>{l.name}<small>On this browser · not linked</small></span><button disabled={busy||!state.ready} onClick={()=>void id.linkAll([l.id])}>Link</button></div>)}
    {free.length>1&&<button className="diary-primary" disabled={busy||!state.ready} onClick={()=>void id.linkAll(free.map(l=>l.id))}>Link all {free.length}</button>}
    {!local.length&&!state.lights.length&&<p>No lightstick keys are available on this browser. Lightsticks can only be linked from the browser where they were lit.</p>}
    {!state.ready&&<p>New links are paused. You can still unlink a light.</p>}
    <p role="alert">{id.problem}</p>
  </>;
}
