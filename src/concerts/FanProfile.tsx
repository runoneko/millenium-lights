import { useEffect, useState } from 'react';
import { fanPath, fanPublicRpc } from '../lib/fanPublic';
import { identityStatus, type FanProfile as Profile } from './identity';
import { shareJourney } from './Journey';
import { useLoad } from './useLoad';
import { BackLink, Notice } from './Views';
import { dateText, showId, validDate } from './domain';
import { showLink, readNavigationState, writeNavigationState, restorePage, type Origin } from './navigation';
import { CatalogTicket } from './CatalogTicket';
import { countryName } from './venue';
const lightId = /^[a-z0-9]{6,16}$/i;
function validProfile(p: Profile | null): boolean {
  const validShow = s => s && typeof s.publicId==='string' && showId.test(s.publicId) && validDate(s.localDate) && typeof s.venue==='string' && typeof s.city==='string' && typeof s.country==='string';
  return p===null || !!p && typeof p.name==='string' && [p.total,p.countries,p.tours].every(n=>Number.isSafeInteger(n)&&n>=0) && Array.isArray(p.items) && p.items.every(validShow) && (p.favorite===null || validShow(p.favorite)) && Array.isArray(p.lights) && p.lights.every(l=>typeof l.id==='string' && lightId.test(l.id) && typeof l.name==='string');
}
export function FanProfile({id,actor}:{id:string;actor:string|null}) {
  const [page,setPage]=useState(()=>restorePage(readNavigationState('fan-page:'+id,0)));
  const [message,setMessage]=useState('');
  const loaded=useLoad(id+':'+page,async s=>{
    const result=await fanPublicRpc<Profile|null>('concert_fan_profile',{p_profile:id,p_page:page},s);
    if(!validProfile(result)) throw Error('Could not read this fan profile. Please retry.');
    return result;
  });
  const p=loaded.value;
  // Own profile = the signed-in diary's public id matches this page. Any failure just means "not known to be mine".
  const mine=useLoad('own:'+(actor||'none')+':'+id,async s=>actor?(await identityStatus(actor,s).catch(()=>null))?.publicId===id:false).value===true;
  useEffect(()=>{writeNavigationState('fan-page:'+id,page);},[id,page]);
  useEffect(()=>{if(p && page>Math.max(0,Math.ceil(p.total/25)-1))setPage(Math.max(0,Math.ceil(p.total/25)-1));},[p,page]);
  const origin: Origin = `profile:${id}`;
  const shareUrl=()=>new URL(fanPath(id),location.origin).href;
  async function share(){
    try{if(navigator.share){await navigator.share({title:'Concert diary | Millennium Lights',url:shareUrl()});return;}await navigator.clipboard.writeText(shareUrl());setMessage('Profile link copied.');}
    catch(e){if(e?.name!=='AbortError')setMessage('Could not share. Copy the address from your browser.');}
  }
  async function journey(){
    try{setMessage(await shareJourney(p!,shareUrl()));}catch(e){if((e as Error)?.name!=='AbortError')setMessage('Could not share. Copy the address from your browser.');}
  }
  function go(next:number){setPage(next);document.getElementById('fan-history')?.scrollIntoView({block:'start'});}
  return <section className="fan-public">
    <BackLink href="/i-was-there" label="Back to concert map"/>
    {p===undefined?<Notice error={loaded.error} retry={loaded.retry}/>:p===null?<><h1>Fan profile unavailable</h1><p>This profile is private or no longer available.</p></>:<>
    <header className="fan-public-head"><div className="fan-avatar" aria-hidden="true">{Array.from(p.name)[0]?.toUpperCase()}</div><h1>{p.name}</h1><p className="fan-eyebrow">My Backstreet Boys Journey</p><div className="fan-profile-actions">{mine?<><button className="diary-primary" onClick={journey}>Share</button><a className="concert-back" href="/i-was-there?tab=my-shows&account=1">Edit</a></>:<><a className="concert-back" href="/i-was-there?tab=my-shows">My profile</a><button onClick={share}>Copy link</button></>}</div><p role="status">{message}</p></header>
    <div className="fan-stats">{[[p.total,'Shared shows'],[p.countries,'Countries'],[p.tours,'Tours']].map(([n,l])=><div key={l}><b>{n}</b><span>{l}</span></div>)}</div>
    {p.favorite&&<section className="diary-favorite"><h2>Favorite show</h2><a href={showLink(p.favorite.publicId,origin)}>{p.favorite.venue} · {p.favorite.city}, {countryName(p.favorite.country)} · {dateText(p.favorite.localDate)}</a></section>}
    {p.lights.length>0&&<section className="fan-section-title"><h2>Millennium Lights</h2><p className="fan-linked-note">Discover the lightsticks this fan has linked to their diary.</p>{p.lights.map(l=><a className="fan-light-card" key={l.id} href={'/light/'+encodeURIComponent(l.id)}><svg viewBox="0 0 24 32" aria-hidden="true"><rect x="9" y="1.5" width="6" height="19" rx="3"/><rect x="7.5" y="20.5" width="9" height="3" rx="1"/><path d="M10 23.5v6.5h4v-6.5M10 26.5h4"/></svg><span>{l.name||'Millennium lightstick'}<small>View lightstick on the world map</small></span><b aria-hidden="true">›</b></a>)}</section>}
    <h2 className="fan-section-title" id="fan-history">Concert history</h2>{!p.items.length&&<p>No public concert history on this page.</p>}<div className="catalog-list">{p.items.map(s=><CatalogTicket key={s.publicId} show={s} origin={origin}/>)}</div>
    {p.total>25&&<nav className="fan-pagination" aria-label="Concert history pages"><button disabled={page===0} onClick={()=>go(page-1)}>Previous</button><span>Page {page+1} of {Math.ceil(p.total/25)}</span><button disabled={(page+1)*25>=p.total} onClick={()=>go(page+1)}>Next</button></nav>}
    <p className="fan-linked-note">Self-reported attendance. Only shows individually shared by this fan are displayed.</p></>}
  </section>;
}
