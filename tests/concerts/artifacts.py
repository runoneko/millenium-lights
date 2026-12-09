"""Compare static Vite output and Chromium's cold local requests. No external traffic."""
import sys, json, gzip, re, threading, shutil
from functools import partial
from pathlib import Path
from http.server import SimpleHTTPRequestHandler,ThreadingHTTPServer
from urllib.parse import urlparse
from xml.etree import ElementTree
from playwright.sync_api import sync_playwright
baseline,disabled,enabled=[Path(x).resolve() for x in sys.argv[1:]]
def guide(directory):return (directory/'concerts-and-events.html').read_text()
def ids(text):return set(re.findall(r'\bid="([^"]+)"',text))
assert ids(guide(baseline)) <= ids(guide(disabled)) <= ids(guide(enabled))
assert 'id="diary"' not in guide(disabled) and 'id="diary"' not in guide(enabled) and '/i-was-there' in guide(enabled)
urls=lambda root:[e.text for e in ElementTree.parse(root/'sitemap.xml').iter() if e.tag.endswith('}loc')]
assert urls(disabled)==urls(baseline)
extra=set(urls(enabled))-set(urls(disabled))
assert len(extra)==53 and all(re.fullmatch(r'https://bsbarmy.com/concerts-and-events/show/ml-show-\d{4}',u) for u in extra)
for f in enabled.rglob('*'):
 if f.suffix not in ('.js','.html','.xml','.css','.json'):continue
 data=f.read_bytes()
 for needle in [b'fixture-night-a',b'fixture-hidden',b'Local Test Artist',b'CONCERT_TEST_SECRET=',b'BEGIN PRIVATE KEY',b'CREATE TABLE public.',b'untapgo.local',b'The last chorus at Test Hall.']:
    assert needle not in data,(f.name,needle)
class Quiet(SimpleHTTPRequestHandler):
 def log_message(self,*args):pass
 def do_GET(self):
    path=urlparse(self.path).path
    if path in ('/about','/christmas/2026','/concerts-and-events'):self.path=path+'.html'
    if path.startswith(('/light/','/milestone/')):self.path='/index.html'
    super().do_GET()
with sync_playwright() as pw:
 browser=pw.chromium.launch(executable_path=shutil.which('chromium'),args=['--no-sandbox','--disable-dev-shm-usage'])
 for name,root in [('baseline',baseline),('disabled',disabled),('enabled',enabled)]:
    server=ThreadingHTTPServer(('127.0.0.1',0),partial(Quiet,directory=str(root)))
    threading.Thread(target=server.serve_forever,daemon=True).start()
    for path in ['/','/light/testlit1','/milestone/100','/christmas/2026','/concerts-and-events']:
        ctx=browser.new_context()
        ctx.route('**/*',lambda r:r.continue_() if urlparse(r.request.url).hostname=='127.0.0.1' else r.abort())
        p=ctx.new_page();requests=[]
        p.on('request',lambda r:requests.append(urlparse(r.url).path))
        p.goto('http://127.0.0.1:'+str(server.server_port)+path);p.wait_for_load_state('networkidle')
        js=sorted({x for x in requests if x.startswith('/assets/') and x.endswith('.js')})
        raw=[(root/x.lstrip('/')).read_bytes() for x in js]
        if path!='/concerts-and-events':
            assert not any('/auth/v1' in x or '/rpc/concert_' in x or x.startswith('/assets/concerts-') for x in requests)
        else:
            assert not any('mapbox-gl' in x or 'maplibre-gl' in x for x in js)
        print(json.dumps({'build':name,'path':path,'js_files':js,'raw':sum(map(len,raw)),'gzip':sum(len(gzip.compress(v,compresslevel=9,mtime=0)) for v in raw),'total_requests_including_blocked':len(requests)}),flush=True)
        ctx.close()
    server.shutdown();server.server_close()
 browser.close()
print('PASS guide anchor parity, flag rollback, 53 reviewed detail URLs, fixture exclusion and isolated network graphs.')
