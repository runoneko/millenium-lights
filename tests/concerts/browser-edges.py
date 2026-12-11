"""Local public routes, mobile keyboard, offline recovery and suggestion delivery."""
import json,re,time,shutil,subprocess,uuid
from urllib.request import urlopen
from urllib.parse import urlparse
from playwright.sync_api import sync_playwright,expect
ROOT='http://127.0.0.1:5173'
HUB=ROOT+'/concerts-and-events'
MAIL='http://127.0.0.1:55434/api/v1'
marker='case-'+uuid.uuid4().hex[:8]
def deliver(route):
    reply=route.fetch(url='http://127.0.0.1:55436/contact')
    route.fulfill(response=reply)
handler=subprocess.Popen(['node','tests/concerts/local/contact.mjs'])
try:
 with sync_playwright() as pw:
    browser=pw.chromium.launch(executable_path=shutil.which('chromium'),args=['--no-sandbox','--disable-dev-shm-usage'])
    ctx=browser.new_context(viewport={'width':375,'height':812},reduced_motion='reduce')
    ctx.route('**/*',lambda r:r.continue_() if urlparse(r.request.url).hostname=='127.0.0.1' else r.abort())
    ctx.route('**/functions/v1/contact',deliver)
    p=ctx.new_page(); p.set_default_timeout(10000)
    assert p.goto(HUB+'/show/fixture-hidden').status==404
    assert p.goto(HUB+'/show/missing-1234').status==404
    p.goto(ROOT+'/concerts');expect(p).to_have_url(HUB)
    p.get_by_role('link',name='Explore the concert map',exact=False).click()
    p.get_by_role('link',name='Shows',exact=True).focus()
    p.keyboard.press('Tab');p.keyboard.press('Shift+Tab')
    link=p.get_by_role('link',name='Shows',exact=True)
    expect(link).to_be_focused()
    assert link.evaluate("a=>getComputedStyle(a).outlineStyle==='solid'&&parseFloat(getComputedStyle(a).outlineWidth)>=2")
    assert link.evaluate("a=>matchMedia('(prefers-reduced-motion: reduce)').matches&&getComputedStyle(a).scrollBehavior==='auto'")
    def luminance(rgb):
        values=[int(c)/255 for c in re.findall(r'\d+',rgb)[:3]]
        light=[v/12.92 if v<=.04045 else ((v+.055)/1.055)**2.4 for v in values]
        return sum(a*b for a,b in zip(light,[.2126,.7152,.0722]))
    colors=link.evaluate("a=>[getComputedStyle(a).color,getComputedStyle(a).backgroundColor]")
    hi,lo=sorted(map(luminance,colors),reverse=True)
    assert (hi+.05)/(lo+.05)>=4.5
    p.keyboard.press('Enter');expect(p).to_have_url(ROOT+'/i-was-there?tab=browse');p.get_by_role('link',name='Upcoming shows',exact=True).click();expect(p).to_have_url(ROOT+'/i-was-there?tab=upcoming')
    p.go_back();expect(p).to_have_url(ROOT+'/i-was-there?tab=browse')
    p.go_forward();expect(p).to_have_url(ROOT+'/i-was-there?tab=upcoming')
    calls=[]
    p.on('request',lambda r:calls.append(r.url) if '/rpc/concert_search' in r.url else None)
    inp=p.get_by_role('searchbox');inp.press_sequentially('Munchen',delay=14)
    expect(p.locator('.catalog-ticket-main').filter(has_text='Munich').first).to_be_visible()
    assert len(calls)<=2
    p.route('**/rpc/concert_search',lambda r:r.abort())
    inp.fill('Berlin');expect(p.get_by_role('button',name='Retry')).to_be_visible()
    assert inp.input_value()=='Berlin'
    p.unroute('**/rpc/concert_search');p.get_by_role('button',name='Retry').click()
    expect(p.locator('.catalog-ticket-main').filter(has_text='Berlin').first).to_be_visible()
    literal='<b data-test="plain-memory">synthetic markup</b>'
    def test_memory(route):
        if route.request.post_data_json.get('p_kind')=='memories':
            route.fulfill(json={'count':1,'next':None,'items':[{'entry':'synthetic','name':'Local reviewer','body':literal}]})
        else:route.continue_()
    p.route('**/rpc/concert_public',test_memory)
    p.goto(HUB+'/show/fixture-night-a')
    expect(p.get_by_text(literal,exact=True)).to_be_visible()
    assert p.locator('[data-test="plain-memory"]').count()==0
    p.unroute('**/rpc/concert_public')
    p.goto(HUB+'#london');expect(p.locator('#london')).to_be_in_viewport()
    for correction in (False,True):
        p.goto(HUB+'/show/fixture-night-a' if correction else ROOT+'/i-was-there?tab=browse')
        p.get_by_role('button',name='Suggest a correction' if correction else 'Suggest a missing show').click()
        p.get_by_label('Your name',exact=True).fill('Local reviewer')
        p.get_by_label('Reply email',exact=True).fill('reviewer@example.invalid')
        if not correction:
            p.get_by_label('Date unknown').check()
            for field in ('City','Country','Venue'):p.get_by_label(field,exact=True).fill('Test '+field)
        p.get_by_label('Supporting detail').fill(marker+(' correction' if correction else ' missing'))
        time.sleep(3.1)
        p.get_by_role('button',name='Send suggestion').click()
        expect(p.get_by_text('Your suggestion was sent for review.',exact=False)).to_be_visible()
    messages=json.load(urlopen(MAIL+'/messages'))['messages']
    texts=[]
    for message in messages:
        if message['Subject']=='Millennium Lights — message from Local reviewer':
            texts.append(json.load(urlopen(MAIL+'/message/'+message['ID']))['Text'])
    assert any(marker+' correction' in t and 'fixture-night-a' in t for t in texts)
    assert any(marker+' missing' in t and 'Local date unknown' in t for t in texts)
    browser.close();print('PASS aliases, 404, keyboard navigation, history, debounced search, retry, guide anchor and both suggestion emails.')
finally:
 handler.terminate();handler.wait()
