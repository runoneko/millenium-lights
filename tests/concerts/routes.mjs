// Production handlers run in-process. All backing calls are loopback or synthetic.
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import {createHmac} from 'node:crypto';
import concert from '../../api/concert-show.js';
import light from '../../api/light.js';
import milestone from '../../api/milestone.js';
import points from '../../api/points.js';
import og from '../../api/og.js';
const url=process.env.VITE_CONCERTS_URL;
if(url!=='http://127.0.0.1:55431')throw Error('Local HTTP harness required');
const headers={apikey:process.env.VITE_CONCERTS_ANON_KEY,'Content-Type':'application/json'};
const rpc=(name,input,token=headers.apikey)=>fetch(url+'/rest/v1/rpc/'+name,{method:'POST',headers:{...headers,Authorization:'Bearer '+token},body:JSON.stringify(input)});
function response(){return {headers:{},setHeader(k,v){this.headers[k]=v},status(v){this.statusCode=v;return this;},end(v){this.body=v;},send(v){this.body=v;},json(v){this.body=v;}}}
for(const [id,status] of [['ml-show-0001',200],['fixture-hidden',404],['invalid/path',404],['unknown-show',404]]){
 const res=response();await concert({method:'GET',query:{id}},res);assert.equal(res.statusCode,status);assert.equal(res.headers['Cache-Control'],'no-store');
 if(status===200){assert(res.body.includes('https://bsbarmy.com/concerts-and-events/show/ml-show-0001'));assert.equal(res.body.match(/<h1>/g).length,1);assert(!res.body.includes('id="schedule"'));assert(res.body.includes('/og-image.jpg'));}
}
const anon=await rpc('concert_owner',{});assert([401,403].includes(anon.status));
const forged=await rpc('concert_owner',{},'invalid.local.test');assert.equal(forged.status,401);
const h=Buffer.from(JSON.stringify({alg:'HS256',typ:'JWT'})).toString('base64url'),b=Buffer.from(JSON.stringify({sub:crypto.randomUUID(),role:'authenticated',exp:Math.floor(Date.now()/1000)+3600})).toString('base64url');
const foreign=h+'.'+b+'.'+createHmac('sha256',crypto.randomUUID()).update(h+'.'+b).digest('base64url');
assert.equal((await rpc('concert_owner',{},foreign)).status,401);
assert(!(await rpc('concert_change',{p_op:'save',user_id:crypto.randomUUID()})).ok);
const publicList=await rpc('concert_public',{p_id:'ml-show-0001',p_kind:'names'});assert(publicList.ok);assert.match(publicList.headers.get('Cache-Control'),/no-store/);
const oversized=await rpc('concert_search',{p_mode:'browse',p_query:'x'.repeat(20000)});
assert([400,413].includes(oversized.status));
const measured = {};
for (const [family, requests] of Object.entries({
  browse: [['concert_years',{p_mode:'browse'}],['concert_search',{p_mode:'browse'}]],
  detail: [['concert_show',{p_id:'ml-show-0053'}],['concert_public',{p_id:'ml-show-0053',p_kind:'names'}],['concert_public',{p_id:'ml-show-0053',p_kind:'memories'}]]
})) {
  let bytes=0;
  for(const [name,body] of requests){
    const reply=await rpc(name,body);
    assert(reply.ok);
    bytes+=(await reply.arrayBuffer()).byteLength;
  }
  measured[family]={client_rpc_requests:requests.length,json_bytes:bytes};
}
console.log(JSON.stringify(measured));
const conf=JSON.parse(await readFile('vercel.json','utf8'));
for(const path of ['/concerts','/bsb-tour-schedule'])assert(conf.redirects.some(r=>r.source===path&&r.permanent&&r.destination==='/concerts-and-events'));
assert(conf.headers.some(h=>h.missing?.[0]?.value==='bsbarmy.com'&&h.headers[0].value.includes('noindex')));
assert(conf.headers.some(h=>h.has?.[0]?.key==='tab'&&h.headers[0].value.includes('noindex')));
assert(!conf.rewrites.some(r=>r.source==='/:path(.*)'));
const original=globalThis.fetch;
process.env.SUPABASE_URL='http://127.0.0.1:55431';process.env.SUPABASE_ANON_KEY='synthetic';
globalThis.fetch=async dest=>{
 assert(String(dest).startsWith('http://127.0.0.1:55431/rest/v1/rpc/'));
 if(String(dest).endsWith('/lights_by_id'))return Response.json([{id:'testlit1',name:'Fixture',country:'EE',city:'Test City',msg:'Local light',status:'published',color:'blue'}]);
 if(String(dest).endsWith('/milestones_public'))return Response.json({list:[{threshold:100}]});
 return Response.json([]);
};
try{
 for(const [handler,query,ttl] of [[points,{},'s-maxage=1200'],[points,{recent:'1'},'s-maxage=30'],[light,{id:'testlit1'},'s-maxage='],[milestone,{t:'100'},'s-maxage=300']]){
  const res=response();await handler({method:'GET',query},res);assert.equal(res.statusCode,200);assert(res.headers['Cache-Control'].includes(ttl));
 }
 let redirect='';
 for(const extra of ['name','unused']){
  const r=await og(new Request('http://127.0.0.1/api/og?id=testlit1&'+extra+'=example'));
  assert.equal(r.status,302);const location=r.headers.get('location');assert(location.includes('/og/light/testlit1?v='));
  if(redirect)assert.equal(location,redirect);redirect=location;
 }
}finally{globalThis.fetch=original;}
console.log('PASS production handlers, canonical metadata and real 404, JWT rejection, public no-store, preview policy, map points/light/milestone TTLs, stable OG redirects.');
