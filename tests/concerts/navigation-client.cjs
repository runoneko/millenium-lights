const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const ts = require(process.env.TYPESCRIPT_MODULE || 'typescript');
const storage = new Map();
const sessionStorage = {getItem: k => storage.get(k) || null, setItem: (k,v) => storage.set(k,v)};
function load(name) {
  const exports = {};
  const file = path.join(__dirname, '../../src/concerts', name + '.ts');
  const js = ts.transpileModule(fs.readFileSync(file, 'utf8'), {compilerOptions: {module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022}}).outputText;
  vm.runInNewContext(js, {exports, require: load, URLSearchParams, URL, sessionStorage});
  return exports;
}
const nav = load('navigation');
const show = {venue:'The O2',city:'London',country:'GB'};
const id='ml-show-0021';
test('all navigation origins survive a show link', () => {
  for (const origin of ['map','venue','browse','upcoming','my-shows']) {
    const url = new URL(nav.showLink(id, origin), 'https://test.invalid');
    assert.equal(url.pathname, '/concerts-and-events/show/'+id);
    assert.equal(nav.readOrigin(url.searchParams.get('from')),origin);
  }
});
test('venue return keeps exact name, city and country',()=>{
  const back=nav.backTarget('venue', '/i-was-there?' + new URLSearchParams({venue:show.venue,city:show.city,country:show.country})); const url=new URL(back.href,'https://test.invalid');
  assert.equal(back.label,'Back to venue');assert.equal(url.pathname,'/i-was-there');
  assert.equal(url.searchParams.get('venue'),'The O2');assert.equal(url.searchParams.get('city'),'London');assert.equal(url.searchParams.get('country'),'GB');
});
test('other return links are predictable and local',()=>{
  for(const [origin,href] of [['map','/i-was-there'],['upcoming','/i-was-there?tab=upcoming'],['my-shows','/i-was-there?tab=my-shows'],['browse','/i-was-there?tab=browse'],[null,'/i-was-there?tab=browse']]) assert.equal(nav.backTarget(origin).href,href);
});
test('unknown origins never become redirect destinations',()=>{
  assert.equal(nav.readOrigin('https://evil.invalid'),null);
  for(const path of ['//evil.invalid','https://evil.invalid','/concerts-and-events/show/../../admin','/concerts-and-events/show/ml-show-0021?from=map&code=secret','/concerts-and-events/show/ml-show-0021?from=unknown'])assert.equal(nav.validDiaryReturn(path),false);
});
test('shareable show URL is unchanged without navigation context',()=>assert.equal(nav.showLink(id),'/concerts-and-events/show/'+id));

test('email callbacks accept canonical paths only',()=>{
  for(const path of ['/i-was-there?tab=my-shows','/i-was-there?tab=account','/concerts-and-events/show/'+id]) assert.equal(nav.validDiaryReturn(path),true);
  for(const path of ['/i-was-there','/i-was-there?tab=browse','/i-was-there?tab=my-shows&code=secret','/i-was-there?tab=account&code=secret','/i-was-there?tab=account&account=1','/concerts-and-events/show/'+id+'?from=map','/concerts-and-events/show/'+id+'#fragment','/concerts-and-events/show/'+id+'\n']) assert.equal(nav.validDiaryReturn(path),false);
});
test('canonical email callback restores the tab-local origin only within one hour',()=>{
  nav.saveShowOrigin(id,'venue');
  const query = new URLSearchParams('code=test');
  assert.equal(nav.callbackOrigin(id,query),'venue');
  assert.equal(nav.callbackOrigin(id,new URLSearchParams()),null);
  assert.equal(nav.callbackOrigin(id,query,Date.now()+3600001),null);
});
test('profile links retain their public identity when returning from concert details',()=>{
 const origin='profile:10000000-0000-4000-8000-000000000001';
 const url=new URL(nav.showLink(id,origin),'https://test.invalid');assert.equal(nav.readOrigin(url.searchParams.get('from')),origin);
 assert.equal(nav.backTarget(origin).href,'/i-was-there?profile=10000000-0000-4000-8000-000000000001');
 assert.equal(nav.readOrigin('profile:../../outside'),null);
});
test('account Back link only returns to same-site paths',()=>{
  const store={};global.sessionStorage={getItem:k=>store[k]??null,setItem:(k,v)=>{store[k]=v;}};
  const ts=require('typescript');const src=require('fs').readFileSync(require('path').join(__dirname,'../../src/lib/accountReturn.ts'),'utf8');
  const m={exports:{}};new Function('module','exports',ts.transpileModule(src,{compilerOptions:{module:ts.ModuleKind.CommonJS}}).outputText)(m,m.exports);
  assert.deepEqual(m.exports.accountReturn(),{href:'/',label:'Back to the map'});
  for(const [p,label] of [['/i-was-there?tab=browse','Back to I Was There'],['/','Back to the map'],['/concerts-and-events/show/ml-show-0001','Back to I Was There']]){store.ml_account_from=p;assert.deepEqual(m.exports.accountReturn(),{href:p,label});}
  for(const p of ['//evil.invalid','https://evil.invalid','/\\\\evil','/i-was-there?tab=account','javascript:alert(1)']){store.ml_account_from=p;assert.equal(m.exports.accountReturn().href,'/');}
});
