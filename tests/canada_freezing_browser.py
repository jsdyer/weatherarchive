"""Check loading, share links, keyboard access and source labels at multiple widths."""
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from threading import Thread
import os
from playwright.sync_api import sync_playwright, expect

root = Path(os.environ.get('WEATHER_ROOT',Path(__file__).resolve().parents[1]))
with ThreadingHTTPServer(('127.0.0.1',0),partial(SimpleHTTPRequestHandler,directory=str(root))) as server:
    Thread(target=server.serve_forever,daemon=True).start()
    with sync_playwright() as p:
        browser=p.chromium.launch(executable_path=os.environ.get('CHROMIUM_PATH') or None)
        for width in (320, 820, 1280):
            page=browser.new_page(viewport={'width':width,'height':900})
            errors=[]
            page.on('pageerror',lambda err:errors.append(str(err)))
            page.goto(f'http://127.0.0.1:{server.server_port}/climate/freezing/ca/#a=CAPHL&b=JBRIK&month=03&year=1970')
            expect(page.locator('#plot svg')).to_be_visible()
            expect(page.locator('#year')).to_have_value('1970')
            expect(page.locator('.credit')).to_have_attribute('href','https://www.visualcrossing.com/')
            expect(page.locator('#sources a[href^="./data/"]')).to_have_count(2)
            assert page.evaluate('document.documentElement.scrollWidth<=innerWidth')
            if out:=os.environ.get('CANADA_SCREENSHOTS'):
                page.screenshot(path=f'{out}/comparison-{width}.png',full_page=True)
            expect(page.locator('#values')).to_contain_text('No complete pair')
            page.click('#first')
            expect(page.locator('#values')).to_contain_text('March 1973')
            page.get_by_role('button',name='Toronto & Victoria · March 1970',exact=True).click()
            expect(page.locator('#values')).to_contain_text('March 1970')
            expect(page.locator('#values')).to_contain_text('17 days')
            expect(page.locator('#values')).to_contain_text('6 days')
            page.locator('#year').press('ArrowRight')
            expect(page.locator('#values')).to_contain_text('March 1971')
            page.get_by_role('button',name='December',exact=True).click()
            expect(page.locator('#year')).to_have_attribute('max','2025')
            page.click('#show-table')
            expect(page.locator('#counts tr')).to_have_count(56)
            page.fill('#b','Quebec QC')
            page.locator('#b').press('ArrowDown')
            page.locator('#b').press('Enter')
            expect(page.locator('#label-b')).to_contain_text('EHTWR')
            expect(page.locator('#plot svg')).to_be_visible()
            assert 'b=EHTWR' in page.url and 'month=12' in page.url
            page.reload()
            expect(page.locator('#b')).to_have_value('Québec, QC')
            page.fill('#a','CAPHL')
            page.locator('#list-a li').first.click()
            expect(page.locator('#legend-a')).to_have_text('Halifax, NS')
            assert page.evaluate('document.documentElement.scrollWidth<=innerWidth')
            page.click('#first')
            expect(page.locator('#values')).not_to_contain_text('No complete pair')
            page.click('#gap')
            expect(page.locator('#values')).not_to_contain_text('No complete pair')
            page.click('#latest')
            expect(page.locator('#values')).not_to_contain_text('No complete pair')
            page.click('#browse summary')
            page.click('#next')
            expect(page.locator('#progress')).to_contain_text('Showing 10')
            page.select_option('#region','BC')
            assert page.evaluate('document.documentElement.scrollWidth<=innerWidth')
            item=page.locator('#ready-places button').first
            expect(item).to_contain_text(', BC')
            code=item.locator('small').inner_text().split(' · ')[-1]
            item.click()
            expect(page.locator('#label-b')).to_contain_text(code)
            expect(page.locator('#plot svg')).to_be_visible()
            page.fill('#a','BAEXG')
            page.locator('#a').press('Enter')
            expect(page.locator('#label-a')).to_contain_text('BAEXG')
            expect(page.locator('#plot svg')).to_be_visible()
            assert page.evaluate('document.documentElement.scrollWidth<=innerWidth')
            if page.locator('#label-a').inner_text().startswith('Queued'):
                expect(page.locator('#status')).to_contain_text('no complete months')
                expect(page.locator('#latest')).to_be_disabled()
                page.click('#status button')
                expect(page.locator('#label-a')).not_to_contain_text('BAEXG')
            assert not errors,errors
            page.close()
        browser.close()
    server.shutdown()
print('Community freezing comparison passed on phone, tablet and desktop.')
