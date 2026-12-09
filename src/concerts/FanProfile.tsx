import { useState } from 'react';
import { fanPublicRpc } from '../lib/fanPublic';
import type { FanProfile as Profile } from './identity';
import { useLoad } from './useLoad';
import { Notice, ShowCard } from './Views';
import { dateText, showPath } from './domain';
export function FanProfile({id}:{id:string}) {
  const [page,setPage]=useState(0);
  const loaded=useLoad(id+':'+page,s=>fanPublicRpc<Profile|null>('concert_fan_profile',{p_profile:id,p_page:page},s));
  const p=loaded.value;
  return <section className="fan-public">
    <a className="fan-back" href="/i-was-there">‹ Back to the map</a>
    {p===undefined?<Notice error={loaded.error} retry={loaded.retry}/>:p===null?<><h1>Fan profile unavailable</h1><p>This profile is private or no longer available.</p></>:<>
    <div className="fan-public-head"><div className="fan-avatar" aria-hidden="true">{Array.from(p.name)[0]?.toUpperCase()}</div><h1>{p.name}</h1><p>Concert diary</p></div>
    <div className="fan-stats">{[[p.total,'Shows'],[p.countries,'Countries'],[p.tours,'Tours']].map(([n,l])=><div key={l}><b>{n}</b><span>{l}</span></div>)}</div>
    {p.favorite&&<section className="diary-favorite"><h2>Favorite show</h2><a href={showPath(p.favorite.publicId)}>{p.favorite.venue} · {dateText(p.favorite.localDate)}</a></section>}
    <h2>Concert history</h2>{!p.items.length&&<p>No public concert history yet.</p>}{p.items.map(s=><ShowCard key={s.publicId} show={s}/>)}
    <div className="fan-pagination">{page>0&&<button onClick={()=>setPage(x=>x-1)}>Previous</button>}{(page+1)*25<p.total&&<button onClick={()=>setPage(x=>x+1)}>Next</button>}</div>
    {p.lights.length>0&&<section className="diary-box"><h2>Millennium Lights</h2>{p.lights.map(l=><a key={l.id} href={'/light/'+encodeURIComponent(l.id)}>View {l.name?l.name+"'s ":'my '}lightstick ↗</a>)}</section>}
    <p className="fan-linked-note">Self-reported attendance. Only shows shared by this fan are displayed.</p></>}
  </section>;
}
