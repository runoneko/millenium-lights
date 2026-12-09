const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const ts = require(process.env.TYPESCRIPT_MODULE || 'typescript');
function load(name) {
  const exports = {};
  const file = path.join(__dirname, '../../src/concerts', name + '.ts');
  const js = ts.transpileModule(fs.readFileSync(file, 'utf8'), {compilerOptions: {module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022}}).outputText;
  vm.runInNewContext(js, {exports, require: load, URLSearchParams, URL});
  return exports;
}
const nav = load('navigation');
const show = {venue:'The O2',city:'London',country:'GB'};
const id='ml-show-0021';
test('all navigation origins survive a show link', () => {
  for (const origin of ['map','venue','browse','upcoming','my-shows']) {
    const url = new URL(nav.showNavigationPath(id, origin), 'https://test.invalid');
    assert.equal(url.pathname, '/concerts-and-events/show/'+id);
    assert.equal(nav.readShowOrigin(url.searchParams),origin);
  }
});
test('venue return keeps exact name, city and country',()=>{
  const back=nav.showReturn('venue',show); const url=new URL(back.href,'https://test.invalid');
  assert.equal(back.label,'Back to venue');assert.equal(url.pathname,'/i-was-there');
  assert.equal(url.searchParams.get('venue'),'The O2');assert.equal(url.searchParams.get('city'),'London');assert.equal(url.searchParams.get('country'),'GB');
});
test('other return links are predictable and local',()=>{
  for(const [origin,href] of [['map','/i-was-there'],['upcoming','/i-was-there?tab=upcoming'],['my-shows','/i-was-there?tab=my-shows'],['browse','/i-was-there?tab=browse'],[null,'/i-was-there?tab=browse']]) assert.equal(nav.showReturn(origin,show).href,href);
});
test('unknown origins never become redirect destinations',()=>{
  assert.equal(nav.readShowOrigin(new URLSearchParams('from=https://evil.invalid')),null);
  for(const path of ['//evil.invalid','https://evil.invalid','/concerts-and-events/show/../../admin','/concerts-and-events/show/ml-show-0021?from=map&code=secret','/concerts-and-events/show/ml-show-0021?from=unknown'])assert.equal(nav.validDiaryReturn(path),false);
});
test('shareable show URL is unchanged without navigation context',()=>assert.equal(nav.showNavigationPath(id),'/concerts-and-events/show/'+id));
