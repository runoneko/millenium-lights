// Render pure component trees using synthetic RPC results, no DOM or live services.
const {test}=require('node:test');const assert=require('node:assert/strict');const fs=require('node:fs');const path=require('node:path');const vm=require('node:vm');const ts=require('typescript');
function jsx(type,props){return typeof type==='function'?type(props):{type,props:props||{}};}
function nodes(x){if(Array.isArray(x))return x.flatMap(nodes);return !x||typeof x!=='object'?[]:[x,...nodes(x.props.children)];}
function text(x){if(Array.isArray(x))return x.map(text).join('');if(typeof x==='string'||typeof x==='number')return String(x);return x&&typeof x==='object'?text(x.props.children):'';}
function fixture(opts={}){
 const storage=new Map(Object.entries(opts.storage||{}));const calls=[];const modules={};
 const show={publicId:'fixture-beta-past',localDate:'2022-10-10',venue:'The O2',city:'London',country:'GB',artist:'Backstreet Boys',tour:'DNA',status:'completed',available:true,eligible:'attended',sourceUrl:'https://example.invalid/'};
 const profile={name:'Fixture fan',total:1,countries:1,tours:1,items:[show],favorite:show,lights:[{id:'testlit1',name:'Test light'}]};
 function load(name){if(modules[name])return modules[name];const exports={};modules[name]=exports;const isTsx=['Views','FanProfile','CatalogTicket'].includes(name);const src=fs.readFileSync(path.join(__dirname,'../../src/concerts',name+(isTsx?'.tsx':'.ts')),'utf8');const js=ts.transpileModule(src,{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022,jsx:ts.JsxEmit.ReactJSX}}).outputText;
 const requires={
 'react/jsx-runtime':{jsx,jsxs:jsx,Fragment:'fragment'},react:{useState:v=>[typeof v==='function'?v():v,()=>{}],useEffect:()=>{}},
 './api':{search:(...args)=>{calls.push(args);return Promise.resolve({items:[show],next:null});},years:()=>Promise.resolve([2022]),sessionToken:()=>Promise.resolve(null)},
 './useLoad':{useLoad:(key,fetcher)=>{if(name==='FanProfile')return {value:opts.private?null:profile};if(key.startsWith('[')){fetcher(new AbortController().signal);return {value:{items:[show],next:null}};}return {value:[2022]};}},
 '../report/ReportLink':{ReportLink:()=>null},'./Share':{Share:()=>null},'../lib/analytics':{track:()=>{}},'../config':{FAN_IDENTITY:true},'../lib/countries':{COUNTRIES:[{c:'GB',n:'United Kingdom'},{c:'DE',n:'Germany'}]},
 '../lib/fanPublic':{fanPath:id=>'/i-was-there?profile='+id},'./venue':{countryName:c=>c==='GB'?'United Kingdom':c},
 };
 vm.runInNewContext(js,{exports,URL,URLSearchParams,AbortController,sessionStorage:{getItem:k=>storage.get(k)||null,setItem:(k,v)=>storage.set(k,v)},require:n=>requires[n]||load(n.slice(2)),console});return exports;
 }
 return {load,calls,show,profile};
}
test('single Concerts icon remains active in both catalogue modes; plain links keep routes',()=>{const {SectionLinks}=fixture().load('Views');for(const mode of ['browse','upcoming']){const links=nodes(SectionLinks({tab:mode})).filter(n=>n.type==='a');assert.deepEqual(links.map(n=>n.props['aria-label']),['Explore the concert map','Concerts','My Shows']);assert.deepEqual(links.map(n=>n.props.href),['/i-was-there','/i-was-there?tab=browse','/i-was-there?tab=my-shows']);assert.equal(links.filter(n=>n.props['aria-current']).length,1);assert.equal(links.find(n=>n.props['aria-current']).props['aria-label'],'Concerts');}});
test('catalogue preserves separate mode routes and sends the selected country to the RPC',()=>{const f=fixture({storage:{ml_atlas_browse_country:'GB',ml_atlas_browse_query:'London'}});const tree=f.load('Views').Browse({upcoming:false});assert.match(text(tree),/Past shows/);assert.match(text(tree),/Upcoming shows/);assert(nodes(tree).some(n=>n.props.href==='/i-was-there?tab=upcoming'));assert.equal(f.calls[0][1],'London');assert.equal(f.calls[0][5],'GB');});
test('public fan profile links to the concert with profile origin and only published light links',()=>{const f=fixture();const id='20000000-0000-4000-8000-000000000002';const tree=f.load('FanProfile').FanProfile({id});const links=nodes(tree).filter(n=>n.type==='a');assert(links.some(n=>n.props.href==='/light/testlit1'));assert(links.some(n=>n.props.href==='/concerts-and-events/show/fixture-beta-past?from=profile%3A'+id));assert.match(text(tree),/Shared shows/);assert.match(text(tree),/Only shows individually shared/);});
test('unavailable fan profile does not expose identity, attendance or light links',()=>{const tree=fixture({private:true}).load('FanProfile').FanProfile({id:'20000000-0000-4000-8000-000000000002'});assert.match(text(tree),/Fan profile unavailable/);assert(!text(tree).includes('Fixture fan'));assert(!nodes(tree).some(n=>n.props.href?.startsWith('/light/')));});
