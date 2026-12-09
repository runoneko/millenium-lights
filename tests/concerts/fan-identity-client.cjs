// Run locally with npm dependencies installed: node tests/concerts/fan-identity-client.cjs
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const path = require('node:path');
const ts = require(process.env.TYPESCRIPT_MODULE || 'typescript');
const actor = '10000000-0000-4000-8000-000000000001';
const other = '20000000-0000-4000-8000-000000000002';
const target = '/i-was-there?tab=my-shows';
function fixture() {
  const storage=new Map(), calls=[];
  let session={user:{id:actor,is_anonymous:true},access_token:'test-bearer'};
  const loc={origin:'https://test.invalid',search:'?tab=my-shows',pathname:'/i-was-there'};
  const auth={getSession:async()=>({data:{session}}),exchangeCodeForSession:async code=>{calls.push(['exchange',code]);return {data:{user:{id:actor,is_anonymous:false,email_confirmed_at:'2026-12-09'}}}},signOut:async()=>calls.push(['signout'])};
  const exports={};
  function localModule(name) {
    const result={};
    const js=ts.transpileModule(fs.readFileSync(path.join(__dirname,'../../src/concerts',name+'.ts'),'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText;
    vm.runInNewContext(js,{exports:result,require:specifier=>localModule(specifier),URLSearchParams,URL});
    return result;
  }
  const source=ts.transpileModule(fs.readFileSync(path.join(__dirname,'../../src/concerts/identity.ts'),'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText;
  vm.runInNewContext(source,{exports,require:(x)=>x==='./api'?{sessionClient:()=>({auth}),endpoint:'https://db.invalid',publicKey:'test-key'}:x==='./navigation'?localModule(x):{fanId:/^[a-f0-9-]{36}$/i},localStorage:{getItem:k=>storage.get(k)||null,setItem:(k,v)=>storage.set(k,v),removeItem:k=>storage.delete(k)},location:loc,history:{replaceState:(_a,_b,p)=>{calls.push(['clean',p]);loc.search=p.slice(p.indexOf('?'));}},URLSearchParams,AbortController,setTimeout,clearTimeout,fetch:async(url,opt)=>{calls.push(['fetch',url,opt]);return {ok:true,json:async()=>url.endsWith('status')?{lights:[],visible:false}:true}},console});
  return {api:exports,calls,loc,storage,auth,setSession:x=>session=x};
}
test('link callback confirms original account and strips the code before exchange',async()=>{const f=fixture();assert.equal(f.api.beginEmailFlow('link',actor,target),'https://test.invalid'+target);f.loc.search+='&code=sample';const msg=await f.api.finishEmailFlow(target,()=>assert.fail('link must not bind a new account'));assert.match(msg,/Email verified/);assert.deepEqual(f.calls.map(c=>c[0]),['clean','exchange']);assert.equal(f.storage.size,0)});
test('callback in another browser does not exchange an unsolicited code',async()=>{const f=fixture();f.loc.search+='&code=unrequested';assert.match(await f.api.finishEmailFlow(target,()=>{}),/different browser/);assert.deepEqual(f.calls.map(c=>c[0]),['clean'])});
test('link callback with changed account is blocked',async()=>{const f=fixture();f.api.beginEmailFlow('link',actor,target);f.setSession({user:{id:other},access_token:'other'});f.loc.search+='&code=sample';assert.match(await f.api.finishEmailFlow(target,()=>{}),/session changed/);assert.deepEqual(f.calls.map(c=>c[0]),['clean'])});
test('sign-in callback never replaces an existing guest session',async()=>{const f=fixture();f.api.beginEmailFlow('login',null,target);f.loc.search+='&code=sample';assert.match(await f.api.finishEmailFlow(target,()=>{}),/session changed/);assert.deepEqual(f.calls.map(c=>c[0]),['clean'])});
test('sign-in callback in a signed-out browser binds verified identity',async()=>{const f=fixture();f.setSession(null);f.api.beginEmailFlow('login',null,target);f.loc.search+='&code=sample';let confirmed;assert.match(await f.api.finishEmailFlow(target,id=>confirmed=id),/signed in/);assert.equal(confirmed,actor)});
test('private reads and mutations reject wrong actor before network request',async()=>{const f=fixture();await assert.rejects(f.api.identityStatus(other),/Session changed/);await assert.rejects(f.api.identityChange(other,{p_op:'visibility',p_visible:true}),/Session changed/);assert.equal(f.calls.length,0)});
test('ownership proof stays in a POST body and uses the checked bearer',async()=>{const f=fixture();await f.api.identityChange(actor,{p_op:'link',p_light:'testlight1',p_token:'test-private-key'});const [,url,opt]=f.calls[0];assert(!url.includes('test-private-key'));assert.equal(opt.method,'POST');assert.equal(opt.headers.Authorization,'Bearer test-bearer');assert.equal(opt.cache,'no-store');assert.equal(JSON.parse(opt.body).p_token,'test-private-key')});
test('email redirect only accepts the actual diary or show path',()=>{const f=fixture();assert.throws(()=>f.api.beginEmailFlow('login',null,'https://evil.invalid'),/Invalid sign-in destination/)});

test('email redirect uses only canonical show paths, without navigation hints',()=>{const f=fixture();const show='/concerts-and-events/show/ml-show-0021';assert.equal(f.api.beginEmailFlow('login',null,show),'https://test.invalid'+show);for(const q of ['?from=map','?from=https://evil.invalid','?from=map&redirect=https://evil.invalid','?from=map&from=venue','?from=map#fragment'])assert.throws(()=>f.api.beginEmailFlow('login',null,show+q),/Invalid sign-in destination/)});
test('login callback accepts the canonical show path',async()=>{const f=fixture();f.setSession(null);const show='/concerts-and-events/show/ml-show-0021';f.api.beginEmailFlow('login',null,show);f.loc.search='?code=sample';let confirmed;assert.match(await f.api.finishEmailFlow(show,id=>confirmed=id),/signed in/);assert.equal(confirmed,actor)});
test('a different requesting tab cannot overwrite or cancel an active PKCE flow',()=>{
 const f=fixture();f.api.beginEmailFlow('link',actor,target,'tab-a');
 assert.throws(()=>f.api.beginEmailFlow('link',actor,target,'tab-b'),/already active/);
 f.api.clearEmailFlow('tab-b');assert.equal(f.storage.size,1);
 f.api.assertEmailFlowOwner('tab-a','link',actor);assert.throws(()=>f.api.assertEmailFlowOwner('tab-b','link',actor),/no longer active/);
 assert.throws(()=>f.api.assertNoEmailFlow(),/pending email/);
 f.api.clearEmailFlow('tab-a');assert.equal(f.storage.size,0);
});
test('invalid timestamps and duplicate callback codes never exchange a session',async()=>{
 const f=fixture();f.api.beginEmailFlow('link',actor,target,'tab-a');
 const key=[...f.storage.keys()][0];f.storage.set(key,JSON.stringify({...JSON.parse(f.storage.get(key)),at:'bad'}));
 f.loc.search+='&code=sample';assert.match(await f.api.finishEmailFlow(target,()=>{}),/expired/);assert(!f.calls.some(c=>c[0]==='exchange'));
 f.api.beginEmailFlow('link',actor,target,'tab-a');f.loc.search='?tab=my-shows&code=one&code=two';assert.match(await f.api.finishEmailFlow(target,()=>{}),/expired/);assert(!f.calls.some(c=>c[0]==='exchange'));
});
test('unrelated callback cannot erase another active flow',async()=>{
 const f=fixture();f.api.beginEmailFlow('link',actor,target,'tab-a');f.loc.search='?code=sample';
 await f.api.finishEmailFlow('/concerts-and-events/show/ml-show-0021',()=>{});assert.equal(f.storage.size,1);
});
test('fallback lock serializes actions and recovers after rejection',async()=>{
 const f=fixture(),order=[];let release;const barrier=new Promise(r=>release=r);
 const a=f.api.withBrowserAuthLock(async()=>{order.push('a');await barrier;order.push('a-end');throw Error('test');});
 const b=f.api.withBrowserAuthLock(async()=>{order.push('b');return 42;});
 await Promise.resolve();assert.deepEqual(order,['a']);release();await assert.rejects(a,/test/);assert.equal(await b,42);assert.deepEqual(order,['a','a-end','b']);
});
