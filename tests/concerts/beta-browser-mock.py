"""Synthetic browser smoke suite. No live credentials. Run with Python Playwright and local Vite dependencies."""
import base64, json, os, shutil, subprocess, threading, time
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from urllib.request import urlopen
from playwright.sync_api import sync_playwright, expect
ROOT=Path(__file__).resolve().parents[2]
SITE='http://127.0.0.1:5187'; API='http://127.0.0.1:5587'
ACTOR='10000000-0000-4000-8000-000000000001'; PROFILE='20000000-0000-4000-8000-000000000002'
PAST=dict(publicId='fixture-beta-past',artist='Backstreet Boys',localDate='2022-10-10',localTime=None,timezone='Europe/London',label=None,venue='The O2',city='London',country='GB',tour='DNA World Tour',status='completed',sourceUrl='https://example.invalid/',checkedAt='2026-12-09',eligible='attended',available=True)
FUTURE=dict(PAST,publicId='fixture-beta-future',localDate='2027-10-10',venue='Test Arena',city='Berlin',country='DE',status='scheduled',eligible='going')
OWN=dict(show=PAST,intent='attended',favorite=True,visible=False,memory=dict(body='PRIVATE TEST DRAFT',revision=1,status='draft'))
REQ=[]
class Handler(BaseHTTPRequestHandler):
 def log_message(self,*args): pass
 def reply(self,data,status=200):
  raw=json.dumps(data).encode();self.send_response(status);self.send_header('Content-Type','application/json');self.send_header('Content-Length',str(len(raw)));self.send_header('Access-Control-Allow-Origin','*');self.send_header('Access-Control-Allow-Headers','*');self.send_header('Access-Control-Allow-Methods','GET,POST,OPTIONS');self.end_headers();self.wfile.write(raw)
 def do_OPTIONS(self): self.reply({})
 def do_GET(self): self.reply({'id':ACTOR,'aud':'authenticated','role':'authenticated','is_anonymous':True,'app_metadata':{},'user_metadata':{},'created_at':'2026-12-09T00:00:00Z'})
 def do_POST(self):
  body=json.loads(self.rfile.read(int(self.headers.get('Content-Length','0'))) or '{}'); name=self.path.split('?')[0].split('/')[-1];REQ.append((name,body))
  if name=='concert_years': return self.reply([2027] if body['p_mode']=='upcoming' else [2022])
  if name=='concert_search':
   rows=[FUTURE] if body['p_mode']=='upcoming' else [PAST];q=body.get('p_query','').lower();c=body.get('p_country');return self.reply({'items':[s for s in rows if (not q or q in (' '.join([s['city'],s['venue'],s['tour']])).lower()) and (not c or c==s['country'])],'next':None})
  if name=='concert_show': return self.reply(next((s for s in [PAST,FUTURE] if s['publicId']==body['p_id']),None))
  if name=='concert_public': return self.reply({'items':[],'count':0,'next':None})
  if name=='concert_owner':
   assert self.headers.get('Authorization','').startswith('Bearer ey');group=body.get('p_group');return self.reply({'profile':{'name':'Fixture Fan','approved':True},'total':1,'allCount':1,'groupCount':int(group=='attended'),'items':[OWN] if group=='attended' else [],'favorite':PAST,'item':OWN if body.get('p_id')==PAST['publicId'] else None})
  if name=='concert_fan_profile': return self.reply({'name':'Fixture Fan','total':1,'countries':1,'tours':1,'favorite':PAST,'items':[PAST],'lights':[{'id':'testlit1','name':'A test light'}]} if body['p_profile']==PROFILE else None)
  if name=='concert_identity_status': return self.reply({'ready':True,'publicId':PROFILE,'visible':True,'approved':True,'lights':[{'id':'testlit1','name':'A test light','status':'published'}]})
  if name=='concert_identity_ready': return self.reply(True)
  return self.reply({'message':'Unexpected mock request'},404)
def b64(x):return base64.urlsafe_b64encode(json.dumps(x).encode()).decode().rstrip('=')
def session():
 exp=int(time.time())+3600;user={'id':ACTOR,'aud':'authenticated','role':'authenticated','is_anonymous':True,'app_metadata':{},'user_metadata':{},'created_at':'2026-12-09T00:00:00Z'}
 return dict(access_token=b64({'alg':'HS256','typ':'JWT'})+'.'+b64({'sub':ACTOR,'exp':exp,'role':'authenticated'})+'.fake',refresh_token='fake-refresh',expires_at=exp,expires_in=3600,token_type='bearer',user=user)
server=ThreadingHTTPServer(('127.0.0.1',5587),Handler);threading.Thread(target=server.serve_forever,daemon=True).start()
env={**os.environ,'VITE_CONCERTS_DIARY':'on','VITE_FAN_IDENTITY':'on','VITE_CONCERTS_URL':API,'VITE_CONCERTS_ANON_KEY':'synthetic-local-key','VITE_UMAMI_WEBSITE_ID':'','VITE_TURNSTILE_SITE_KEY':''}
log=open('/tmp/ml-beta-vite.log','w');proc=subprocess.Popen(['npm','run','dev','--','--host','127.0.0.1','--port','5187','--strictPort'],cwd=ROOT,env=env,stdout=log,stderr=log,start_new_session=True)
try:
 for _ in range(80):
  try: urlopen(SITE+'/i-was-there',timeout=1).close();break
  except Exception:time.sleep(.25)
 else: raise RuntimeError('Vite did not start')
 with sync_playwright() as pw:
  browser=pw.chromium.launch(executable_path=shutil.which('chromium'),args=['--no-sandbox','--disable-dev-shm-usage'])
  ctx=browser.new_context(viewport={'width':390,'height':844});ctx.route('**/*',lambda r:r.continue_() if r.request.url.startswith((SITE+'/',API+'/')) else r.abort())
  errors=[];p=ctx.new_page();p.on('pageerror',lambda e:errors.append(str(e)));p.set_default_timeout(12000)
  p.goto(SITE+'/i-was-there?tab=browse');expect(p.get_by_role('heading',name='Shows',exact=True)).to_be_visible();expect(p.locator('.diary-tabs a')).to_have_count(3);expect(p.get_by_role('heading',name='The O2')).to_be_visible()
  assert not any('Atlas.tsx' in r for r in p.evaluate("performance.getEntriesByType('resource').map(e=>e.name)"))
  expect(p.locator('.catalog-country select option[value=DE]')).to_have_count(0);expect(p.locator('.catalog-country select option[value=GB]')).to_have_count(1);p.locator('.catalog-search-field input').fill('zzzz');expect(p.get_by_text('No matching shows')).to_be_visible();p.locator('button.catalog-reset').click();expect(p.get_by_role('heading',name='The O2')).to_be_visible()
  p.get_by_role('searchbox').fill('London');expect(p.get_by_role('heading',name='The O2')).to_be_visible();p.get_by_role('link',name='Upcoming shows',exact=True).click();expect(p.get_by_role('heading',name='Test Arena')).to_be_visible();expect(p.locator('.diary-tabs a[aria-current]')).to_have_text('Shows')
  p.get_by_role('link',name='Past shows',exact=True).click();expect(p.get_by_role('searchbox')).to_have_value('London');expect(p.get_by_role('heading',name='The O2')).to_be_visible();p.locator('.catalog-ticket-main').first.click();expect(p.locator('.concert-ticket')).to_be_visible();p.get_by_role('link',name='Back to past shows').click();expect(p.get_by_role('searchbox')).to_have_value('London')
  for w in [320,390,1280]:
   p.set_viewport_size({'width':w,'height':844});assert p.evaluate('document.documentElement.scrollWidth <= innerWidth'),f'catalog overflow {w}'
  p.goto(SITE+'/i-was-there?profile='+PROFILE);expect(p.get_by_role('heading',name='Fixture Fan')).to_be_visible();expect(p.locator('.fan-light-card')).to_have_attribute('href','/light/testlit1');expect(p.get_by_text('Shared shows')).to_be_visible();p.locator('.catalog-ticket-main').first.click();expect(p.locator('.concert-ticket')).to_be_visible();p.get_by_role('link',name='Back to fan profile').click();expect(p.get_by_role('heading',name='Fixture Fan')).to_be_visible()
  p.goto(SITE+'/i-was-there?profile=30000000-0000-4000-8000-000000000003');expect(p.get_by_text('Fan profile unavailable')).to_be_visible()
  p.goto(SITE+'/i-was-there?tab=my-shows');expect(p.get_by_role('button',name='Start my diary')).to_be_visible();p.evaluate('(s)=>localStorage.setItem("ml_concert_session",JSON.stringify(s))',session());p.reload();expect(p.get_by_text('Fixture Fan\'s concert diary')).to_be_visible();expect(p.get_by_text('1 attended show',exact=True)).to_be_visible();expect(p.locator('.my-diary-favorite')).to_be_visible();assert p.locator('textarea').count()==0
  p.get_by_role('button',name='Manage',exact=True).click();expect(p.get_by_label('Memory (up to 500 characters)')).to_have_value('PRIVATE TEST DRAFT');p.get_by_role('button',name='Close details').click();p.get_by_role('button',name='Account & privacy').click();expect(p.get_by_text('Keep your memories safe')).to_be_visible();expect(p.get_by_role('heading',name='Fan profile',exact=True)).to_be_visible();p.get_by_role('button',name='Upcoming',exact=True).click();expect(p.get_by_text('No upcoming shows saved yet.')).to_be_visible()
  for w in [320,390,1280]:
   p.set_viewport_size({'width':w,'height':844});assert p.evaluate('document.documentElement.scrollWidth <= innerWidth'),f'diary overflow {w}'
  assert not errors,errors
  assert any(name=='concert_search' and body.get('p_limit')==50 for name,body in REQ)  # the catalogue is read whole and filtered locally
  print('PASS: responsive catalog, filters, return paths, public/private profiles, light links, private diary, account panel; no uncaught browser errors. Synthetic RPCs and stored session only.')
  browser.close()
finally:
 import signal
 os.killpg(proc.pid,signal.SIGTERM);proc.wait(timeout=10);server.shutdown();log.close()
