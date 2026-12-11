import { useEffect, useRef, useState } from 'react';
import { AUTH_GOOGLE, AUTH_MAGIC_LINK, AUTH_PASSWORD } from '../config';
import { sessionClient } from './api';
import { authFlowOwner, assertEmailFlowOwner, beginEmailFlow, clearEmailFlow, identityChange, identityStatus, withBrowserAuthLock } from './identity';
import { fanId, fanPath, saveLinkedHint } from '../lib/fanPublic';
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
        clearEmailFlow(flowOwner.current);location.replace('/i-was-there?tab=my-shows');return;
      }
      const redirect=beginEmailFlow('link',actor,'/i-was-there?tab=my-shows',flowOwner.current);
      const {data:upd,error}=await c.auth.updateUser(password?{email:email.trim(),password}:{email:email.trim()},{emailRedirectTo:redirect});
      if(error) { clearEmailFlow(flowOwner.current); throw Error('Could not link this email. If it already belongs to a diary, use "I already have an account" below. We will not replace your existing history.'); }
      // Without email confirmation (project setting) the address is applied at once: the same diary is now a normal account.
      if(upd.user && upd.user.id===actor && !upd.user.is_anonymous && !upd.user.new_email) {clearEmailFlow(flowOwner.current);location.replace('/i-was-there?tab=my-shows');return;}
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
        const redirectTo=beginEmailFlow('link',actor,'/i-was-there?tab=my-shows',flowOwner.current);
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
      location.replace('/i-was-there?tab=my-shows&signin=1');
    }catch(e){setError(e instanceof Error?e.message:'Could not switch accounts.');lock.current=false;setBusy(false);}
  }
  const showForm=AUTH_PASSWORD||AUTH_MAGIC_LINK;
  return <section className="diary-box fan-account"><h2>Keep your memories safe</h2><p>Your diary is accessible from this browser. Link an account to recover it and access your shows on another device.</p>{AUTH_GOOGLE&&!sent?<GoogleButton text="continue" disabled={busy} onClick={()=>void google()}/>:null}{showForm?<form onSubmit={submit}><label>Email address<input type="email" autoComplete="email" maxLength={254} required value={email} readOnly={sent} onChange={e=>setEmail(e.target.value)}/></label>{AUTH_PASSWORD&&!sent?<label>Password (at least 10 characters)<input type="password" autoComplete="new-password" minLength={10} maxLength={72} required={!AUTH_MAGIC_LINK} value={password} onChange={e=>setPassword(e.target.value)}/></label>:null}{sent?<><p>Open the confirmation link in this browser, or enter the code if your email contains one.</p><label>Confirmation code<input required inputMode="numeric" autoComplete="one-time-code" pattern="[0-9]{6,10}" value={code} onChange={e=>setCode(e.target.value)}/></label></>:null}<button disabled={busy} className="diary-primary">{sent?'Verify code':password?'Link email and password':'Link my email'}</button><button type="button" disabled={busy} onClick={()=>void withBrowserAuthLock(async()=>{setSent(false);setCode('');clearEmailFlow(flowOwner.current);setError('');})}>Reset email request</button><p role="alert">{error}</p></form>:<p role="alert">{error}</p>}{!switching?<button type="button" className="diary-link" disabled={busy} onClick={()=>setSwitching(true)}>I already have an account</button>:<div className="fan-switch"><p>{shows>0?'This guest diary has '+shows+' show'+(shows===1?'':'s')+'. They will not move to your account, and they stay only on this device.':'This guest diary is empty.'} Continue to sign in to the account you already use.</p><button type="button" className="diary-primary" disabled={busy} onClick={()=>void switchAccount()}>Sign in to my account</button><button type="button" disabled={busy} onClick={()=>setSwitching(false)}>Stay as guest</button></div>}</section>;
}
export function LinkLightsCard({actor,hasProfile,onOpenAccount}:{actor:string;hasProfile:boolean;onOpenAccount:()=>void}) {
  const [version,bump]=useState(0),[busy,setBusy]=useState(false),[error,setError]=useState(''),[ids,setIds]=useState<string[]>([]);
  const lock=useRef(false);
  const owned=useLoad('fan-card:'+actor+':'+version,s=>identityStatus(actor,s));
  useEffect(()=>{setIds(mine.all().filter(x=>x.token).slice(-20).map(x=>x.id));},[]);
  const state=owned.value;
  useEffect(()=>{if(state?.lights) saveLinkedHint(state.lights.map(x=>x.id));},[state]);
  if(!hasProfile||!state||!state.ready) return null;
  const free=ids.filter(id=>!state.lights.some(x=>x.id===id));
  if(!free.length) return null;
  async function link() {
    if(lock.current) return; lock.current=true;setBusy(true);setError('');
    try{
      for(const id of free){const token=mine.all().find(x=>x.id===id)?.token;if(token) await identityChange(actor,{p_op:'link',p_light:id,p_token:token});}
      bump(x=>x+1);
    }catch(e){setError(e instanceof Error?e.message:'Could not link your lightstick.');}
    finally{lock.current=false;setBusy(false);}
  }
  return <section className="diary-box fan-link-card"><h2>Connect your lightstick</h2>
    <p>{free.length===1?'This device holds a lightstick that is not connected to your diary.':'This device holds '+free.length+' lightsticks that are not connected to your diary.'} Connecting it lets you open your concerts from your light on the map. Your profile stays private unless you make it public.</p>
    <button className="diary-primary" disabled={busy} onClick={()=>void link()}>{free.length===1?'Connect my lightstick':'Connect my lightsticks'}</button>{' '}
    <button disabled={busy} onClick={onOpenAccount}>Manage in my account</button>
    <p role="alert">{error}</p></section>;
}

export function FanSettings({actor,guest,hasProfile,onName,shows}:{actor:string;guest:boolean;hasProfile:boolean;onName:()=>void;shows?:number}) {
  const [version,bump]=useState(0),[busy,setBusy]=useState(false),[error,setError]=useState(''),[local,setLocal]=useState<{id:string;name:string}[]>([]);
  const lock=useRef(false);
  const owned=useLoad('fan:'+actor+':'+version,s=>identityStatus(actor,s));
  const state=owned.value;
  useEffect(()=>{if(state?.lights) saveLinkedHint(state.lights.map(x=>x.id));},[state]);
  useEffect(()=>{
    let live=true;
    const keys=mine.all().filter(x=>x.token).slice(-20);
    setLocal(keys.map(x=>({id:x.id,name:'Lightstick '+x.id})));
    if(keys.length) store.init().then(()=>store.byIds(keys.map(x=>x.id))).then(rows=>{
      if(live) setLocal(keys.map(x=>{const d=rows.find(y=>y.id===x.id);return {id:x.id,name:d&&isDetail(d)?[d.name||'My lightstick',d.city].filter(Boolean).join(' · '):'Lightstick '+x.id};}));
    }).catch(()=>{});
    return ()=>{live=false;};
  },[]);
  async function update(args: Parameters<typeof identityChange>[1]) {
    if(lock.current) return; lock.current=true;setBusy(true);setError('');
    try{await identityChange(actor,args);bump(x=>x+1);}catch(e){setError(e instanceof Error?e.message:'Could not save your settings.');}
    finally{lock.current=false;setBusy(false);}
  }
  return <div className="fan-settings">
    {guest?<EmailLink actor={actor} shows={shows}/>:<p className="fan-linked-note">Your diary can be accessed from other devices using your verified email.</p>}
    <section className="diary-box fan-account"><h2>Fan profile</h2><p>Private by default. Share only the past concerts you have individually marked as public. Upcoming plans, private memories and your email are never included.</p>
      {!hasProfile?<button onClick={onName}>Choose a display name</button>:!state?<Notice error={owned.error} retry={owned.retry}/>:<>
      <label className="fan-check"><input type="checkbox" checked={state.visible} disabled={busy||(!state.ready&&!state.visible)} onChange={e=>void update({p_op:'visibility',p_visible:e.target.checked})}/> Make my fan profile public</label>
      {!state.ready&&!state.visible&&<p className="fan-paused">Public profiles are not open yet. This option will unlock when they are.</p>}
      {state.visible&&!state.approved&&<p>Your name is awaiting moderation. Your public profile will become available when it is approved.</p>}
      {state.visible&&state.approved&&state.publicId&&fanId.test(state.publicId)&&<a href={fanPath(state.publicId)}>View my public profile ↗</a>}
      <h3>My lightsticks</h3><p>Link a lightstick to this diary. When your profile is public, linked published lightsticks will show a View fan profile button. Unlink at any time without removing your light.</p>
      {state.lights.map(l=><div className="fan-light-row" key={l.id}><span>{l.name||'My lightstick'}<small>{l.status==='published'?'Linked':'Not publicly available'}</small></span><button disabled={busy} onClick={()=>void update({p_op:'unlink',p_light:l.id})}>Unlink</button></div>)}
      {local.filter(l=>!state.lights.some(x=>x.id===l.id)).map(l=><div className="fan-light-row" key={l.id}><span>{l.name}</span><button disabled={busy||!state.ready} onClick={()=>{const token=mine.all().find(x=>x.id===l.id)?.token;if(!token){setError('The private key is no longer available on this browser.');return;}void update({p_op:'link',p_light:l.id,p_token:token});}}>Link lightstick</button></div>)}
      {!local.length&&!state.lights.length&&<p>No lightstick keys are available on this browser. You can still use your concert diary.</p>}
      {!state.ready&&<p>New profile changes are paused. You can still turn off visibility or unlink a light.</p>}
      </>}
      <p role="alert">{error}</p>
    </section>
  </div>;
}
