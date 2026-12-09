from playwright.sync_api import sync_playwright,expect
from pathlib import Path
out=Path('docs/concert-redesign')
with sync_playwright() as pw:
 b=pw.chromium.launch(executable_path='/usr/bin/chromium',args=['--no-sandbox','--use-angle=swiftshader','--enable-unsafe-swiftshader'])
 for width,height in [(1440,900),(390,844)]:
  p=b.new_page(viewport={'width':width,'height':height})
  p.goto('http://127.0.0.1:5173/i-was-there')
  expect(p.locator('.atlas-pin').first).to_be_visible(timeout=25000)
  p.locator('.atlas-map[data-loaded="true"]').wait_for(timeout=30000);p.wait_for_timeout(500);p.screenshot(path=out/f'map-{width}.png')
  p.get_by_label('Search concert venues').fill('Sphere')
  p.locator('.venue-list button').first.click()
  expect(p.locator('.venue-sheet')).to_be_visible()
  p.screenshot(path=out/f'venue-{width}.png')
  p.locator('.venue-shows a').first.click()
  expect(p.locator('.diary-show')).to_be_visible()
  p.screenshot(path=out/f'show-{width}.png')
  p.get_by_role('link',name='Map',exact=True).click()
  expect(p.locator('.venue-sheet')).to_be_visible()
  assert p.evaluate('document.documentElement.scrollWidth <= innerWidth')
  p.close()
 print('PASS desktop/mobile map, venue, detail and restored selection')
