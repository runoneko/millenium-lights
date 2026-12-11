"""Run against the loopback Vite, GoTrue/PostgREST and Mailpit stack only."""
import os, re, time, uuid, json, shutil, subprocess
from pathlib import Path
from urllib.request import urlopen
from urllib.parse import urlparse
from playwright.sync_api import sync_playwright, expect
ROOT='http://127.0.0.1:5173'
HUB=ROOT+'/concerts-and-events'
MAIL='http://127.0.0.1:55434/api/v1'
out=Path(os.environ.get('CONCERT_SCREENSHOTS','.concert-test/screenshots'))
out.mkdir(parents=True,exist_ok=True)
email='diary-'+uuid.uuid4().hex+'@example.invalid'
used_mail=set()
def mail_code():
    for _ in range(60):
        mails=json.load(urlopen(MAIL+'/messages'))['messages']
        for m in mails:
            if m['ID'] not in used_mail and any(a['Address']==email for a in m['To']):
                body=json.load(urlopen(MAIL+'/message/'+m['ID']))
                match=re.search(r'\b\d{6,10}\b',body.get('Text','')+' '+body.get('HTML',''))
                if match:
                    used_mail.add(m['ID']);return match[0]
        time.sleep(.5)
    raise RuntimeError('No OTP arrived in local mail catcher')
def approve(kind,account=None):
    subprocess.run(['node','--env-file=.concert-test/client.env','tests/concerts/local/browser-operator.mjs',kind,account or email],check=True)
def view(browser,width=390):
    ctx=browser.new_context(viewport={'width':width,'height':844},timezone_id='Pacific/Honolulu',reduced_motion='reduce')
    ctx.route('**/*',lambda route:route.continue_() if urlparse(route.request.url).hostname in ('127.0.0.1','localhost') or route.request.url.startswith(('blob:','data:')) else route.abort())
    # Run Vite with VITE_UMAMI_WEBSITE_ID=local-test. Analytics traffic stays in this receiver.
    ctx.add_init_script("window.umami={track(name,data){const events=JSON.parse(sessionStorage.getItem('test_events')||'[]');events.push({name,data});sessionStorage.setItem('test_events',JSON.stringify(events));}}")
    p=ctx.new_page()
    p.set_default_timeout(12000)
    p.on('dialog',lambda dialog:dialog.accept('Public entry review') if dialog.type=='prompt' else dialog.accept())
    return ctx,p
def create_light(p):
    p.route('https://photon.komoot.io/api/**',lambda r:r.fulfill(json={'features':[{'properties':{'name':'Example City','countrycode':'ee','osm_key':'place','osm_value':'city'},'geometry':{'coordinates':[24.75,59.43]}}]}))
    p.get_by_role('button',name='Light your lightstick',exact=True).click()
    p.get_by_label('Name or fan nickname').fill('Map fixture')
    p.get_by_label('Country',exact=True).select_option('EE')
    p.get_by_label('City',exact=True).fill('Example City')
    p.get_by_role('listbox').get_by_role('option',name='Example City').click()
    p.get_by_label('Fan since',exact=True).fill('2000')
    p.get_by_label('Personal message').fill('A local light under the stars')
    # The existing honeypot timing guard requires 2.5 seconds on the form.
    time.sleep(2.6)
    p.get_by_role('button',name='Light my lightstick').click()
    p.wait_for_function("JSON.parse(localStorage.getItem('ml_mine') || '[]').length===1")
    p.goto(ROOT)
def edit_remove_light(p):
    p.get_by_role('button',name='Find my lightstick',exact=True).click()
    p.get_by_role('button',name='Edit my lightstick',exact=True).click()
    p.get_by_label('Personal message').fill('The edited local light')
    p.get_by_role('button',name='Save changes').click()
    p.wait_for_function("localStorage.getItem('ml_local').includes('The edited local light')")
    p.goto(ROOT);p.get_by_role('button',name='Find my lightstick',exact=True).click()
    p.get_by_role('button',name='Manage my lightsticks').click()
    p.get_by_text('Remove one of my lightsticks').click()
    p.get_by_role('button',name='The edited local light Remove').click()
    p.get_by_role('button',name='The edited local light Tap again to remove').click()
    p.wait_for_function("JSON.parse(localStorage.getItem('ml_mine') || '[]').length===0")
def shot(p,name):
    assert p.evaluate('document.documentElement.scrollWidth <= innerWidth'),name+' overflows'
    p.screenshot(path=str(out/(name+'.png')))
def activate(control, key='Enter'):
    control.focus()
    control.press(key)
def auth(p,invalid=False):
    p.get_by_label('Email address',exact=True).fill(email)
    with p.expect_response(lambda r:'/auth/v1/otp' in r.url) as reply:
        activate(p.get_by_role('button',name='Send sign-in code'))
    assert reply.value.ok
    field=p.get_by_label('Code from your email')
    if invalid:
        expect(p.get_by_role('button',name='Resend code',exact=False)).to_be_disabled()
        field.fill('000000')
        activate(p.get_by_role('button',name='Verify code'))
        expect(p.get_by_text('The code is invalid or expired.',exact=False)).to_be_visible()
        expired=mail_code()
        approve('expire')
        field.fill(expired)
        activate(p.get_by_role('button',name='Verify code'))
        expect(p.get_by_text('The code is invalid or expired.',exact=False)).to_be_visible()
        resend=p.get_by_role('button',name='Resend code',exact=False)
        expect(resend).to_be_enabled(timeout=70000)
        with p.expect_response(lambda r:r.url.endswith('/auth/v1/otp') or '/auth/v1/otp?' in r.url) as reply:
            resend.click()
        assert reply.value.ok
    field.fill(mail_code())
    activate(p.get_by_role('button',name='Verify code'))
import atexit
atexit.register(approve,'cleanup',email)
with sync_playwright() as pw:
    browser=pw.chromium.launch(executable_path=shutil.which('chromium'),args=['--no-sandbox','--disable-dev-shm-usage','--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader'])
    ctx,p=view(browser)
    urls=[]
    p.on('request',lambda r:urls.append(r.url))
    p.goto(ROOT)
    link=p.get_by_role('navigation',name='Rankings').get_by_role('link',name='Concerts')
    expect(link).to_be_visible()
    assert not any('/rest/v1/rpc/concert_' in u or '/auth/v1' in u for u in urls)
    create_light(p)
    link.click()
    p.get_by_role('link',name='Shows',exact=True).click()
    p.get_by_placeholder('City, venue or tour').fill('Example City')
    expect(p.get_by_text('Test Hall',exact=True).first).to_be_visible()
    for width in (320,375,390,1280):
        p.set_viewport_size({'width':width,'height':844});shot(p,'hub-'+str(width))
    p.set_viewport_size({'width':390,'height':844})
    hrefs=p.locator('.catalog-ticket-main').evaluate_all('(links)=>links.map(a=>a.pathname)')
    assert all('/fixture-night-'+x in ' '.join(hrefs) for x in ('a','b'))
    activate(p.locator('a.catalog-ticket-main[href*="/fixture-night-a?"]'))
    expect(p.get_by_role('button',name='I was there',exact=True)).to_be_visible()
    shot(p,'past-before')
    activate(p.get_by_role('button',name='I was there',exact=True))
    p.get_by_role('button',name='Cancel',exact=True).click()
    expect(p.get_by_label('Email address',exact=True)).to_have_count(0)
    activate(p.get_by_role('button',name='I was there',exact=True))
    auth(p,True)
    p.get_by_label('Display name',exact=True).fill('Silvia')
    activate(p.get_by_role('button',name='Save display name'))
    expect(p.get_by_text('Silvia was there 🩵')).to_be_visible()
    p.reload();expect(p.get_by_text('Added to My Shows')).to_be_visible();shot(p,'past-saved')
    visitor,v=view(browser)
    v.goto(p.url);expect(v.get_by_text('0 fans have chosen',exact=False)).to_be_visible()
    assert p.evaluate("JSON.parse(sessionStorage.test_events).filter(e=>e.name==='concert-attendance-saved').length") == 1
    approve('name')
    activate(p.get_by_label('Show my name on this concert page'),'Space')
    expect(p.get_by_text('1 fan has chosen',exact=False)).to_be_visible()
    v.reload();expect(v.get_by_text('Silvia',exact=True)).to_be_visible();shot(v,'public-opt-in')
    activate(p.get_by_label('Show my name on this concert page'),'Space')
    v.reload();expect(v.get_by_text('0 fans have chosen',exact=False)).to_be_visible()
    activate(p.get_by_role('button',name='Set as Favorite Show'))
    expect(p.get_by_role('button',name='Clear Favorite Show')).to_be_visible()
    p.get_by_label('Memory (up to 500 characters)').fill('The last chorus at Test Hall.')
    p.get_by_role('button',name='Submit memory for review').click()
    expect(p.get_by_text('Memory status · pending')).to_be_visible();shot(p,'memory-pending')
    approve('memory');v.reload();expect(v.get_by_text('The last chorus at Test Hall.')).to_be_visible();shot(v,'memory-approved')
    p.evaluate('Object.defineProperty(navigator,"canShare",{configurable:true,value:()=>true});Object.defineProperty(navigator,"share",{configurable:true,value:async (d)=>{window.testShare=[d.files[0].type,d.url];throw new DOMException("Canceled","AbortError")}})')
    p.get_by_role('button',name='Share this show').click()
    p.get_by_role('button',name='Share image').click()
    assert p.evaluate('window.testShare')==['image/png','https://bsbarmy.com/concerts-and-events/show/fixture-night-a']
    expect(p.get_by_role('link',name='Download PNG')).to_be_visible()
    p.get_by_alt_text(re.compile('Silvia ·')).scroll_into_view_if_needed();shot(p,'share-preview')
    with p.expect_download() as dl:p.get_by_role('link',name='Download PNG').click()
    assert dl.value.suggested_filename=='millennium-lights.png'
    ctx.grant_permissions(['clipboard-read','clipboard-write'])
    p.get_by_role('button',name='Copy public show link').click()
    expect(p.get_by_text('Link copied.')).to_be_visible()
    assert p.evaluate('navigator.clipboard.readText()')=='https://bsbarmy.com/concerts-and-events/show/fixture-night-a'
    p.get_by_role('button',name='Close preview').click()
    p.get_by_role('button',name='Delete memory').click()
    expect(p.get_by_text('Memory status',exact=False)).to_have_count(0)
    p.goto(HUB+'?tab=my-shows');expect(p.get_by_text('1 attended show',exact=True)).to_be_visible();shot(p,'my-shows-favorite')
    p.goto(HUB+'?tab=upcoming');p.get_by_placeholder('City, venue or tour').fill('Test Arena')
    expect(p.locator('a.catalog-ticket-main[href*="/fixture-future-a?"]').first).to_be_visible();shot(p,'upcoming')
    p.locator('a.catalog-ticket-main[href*="/fixture-future-a?"]').first.click()
    p.get_by_role('button',name="I'm going",exact=True).click()
    expect(p.get_by_text('Silvia is going 🩵')).to_be_visible()
    p.reload();expect(p.get_by_text('Silvia is going 🩵')).to_be_visible()
    activate(p.get_by_label('Show my name on this concert page'),'Space')
    expect(p.get_by_label('Show my name on this concert page')).to_be_checked()
    approve('complete');p.reload()
    activate(p.get_by_role('button',name='I was there',exact=True))
    expect(p.get_by_text('Silvia was there 🩵')).to_be_visible()
    expect(p.get_by_label('Show my name on this concert page')).not_to_be_checked()
    p.goto(HUB+'?tab=my-shows');expect(p.get_by_text('2 attended shows')).to_be_visible()
    # A second clean browser signs in to the same real local account.
    v.goto(HUB+'?tab=my-shows');v.get_by_role('button',name='Sign in to My Shows').click()
    auth(v);expect(v.get_by_text('2 attended shows')).to_be_visible()
    v.get_by_role('button',name='Account & privacy').click();v.get_by_role('button',name='Sign out').click();expect(v.get_by_role('button',name='Sign in to My Shows')).to_be_visible()
    events=p.evaluate("JSON.parse(sessionStorage.test_events).filter(e=>e.name.startsWith('concert'))")
    assert all(set(event)=={'name'} for event in events)
    assert sum(e['name']=='concert-attendance-saved' for e in events)==2
    assert sum(e['name']=='concert-going-saved' for e in events)==1
    assert not any('umami.is' in u for u in urls)
    for fid in ['fixture-night-b','fixture-double-matinee','fixture-double-evening']:
        p.goto(HUB+'/show/'+fid)
        p.route('**/rpc/concert_change',lambda r:r.fulfill(status=401,json={'message':'AUTH_REQUIRED'}))
        activate(p.get_by_role('button',name='I was there',exact=True))
        expect(p.get_by_text('Sign in again to continue.',exact=False)).to_be_visible()
        assert p.get_by_text('Added to My Shows').count()==0
        p.unroute('**/rpc/concert_change')
        activate(p.get_by_role('button',name='I was there',exact=True))
        expect(p.get_by_text('Added to My Shows')).to_be_visible()
        p.get_by_role('button',name='Share this show').click()
        expect(p.get_by_role('link',name='Download PNG')).to_be_visible()
        p.get_by_role('button',name='Copy public show link').click()
        expect(p.get_by_text('Link copied.')).to_be_visible()
        assert p.evaluate('navigator.clipboard.readText()').endswith('/show/'+fid)
    assert p.evaluate("JSON.parse(sessionStorage.test_events).filter(e=>e.name==='concert-attendance-saved').length")==5
    p.get_by_role('link',name='Back to the map').click();expect(p.get_by_role('navigation',name='Site')).to_be_visible()
    edit_remove_light(p)
    p.get_by_role('button',name='Close',exact=True).click()
    for label in ('Explore lights','Top countries','Top sharers'):
        p.get_by_role('button',name=re.compile(label,re.I)).first.click()
        expect(p.get_by_role('dialog')).to_be_visible()
        p.get_by_role('button',name='Close',exact=True).click()
    email='diary-'+uuid.uuid4().hex+'@example.invalid'
    atexit.register(approve,'cleanup',email)
    v.goto(HUB+'?tab=my-shows')
    v.get_by_role('button',name='Sign in to My Shows').click()
    auth(v)
    expect(v.get_by_text('0 attended shows',exact=True)).to_be_visible()
    expect(v.get_by_text('Silvia',exact=False)).to_have_count(0)
    v.get_by_role('button',name='Sign out').click()
    expect(v.get_by_role('button',name='Sign in to My Shows')).to_be_visible()
    v.goto(ROOT);create_light(v)
    browser.close()
    print('PASS mobile diary, real OTP, privacy, memory, favorite, PNG, upcoming conversion and second browser session.')
