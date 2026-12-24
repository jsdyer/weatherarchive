"""Check year selection, shared links and credit placement on mobile and desktop."""
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from threading import Thread
import os
from playwright.sync_api import sync_playwright, expect

root = Path(__file__).resolve().parents[1]
with ThreadingHTTPServer(('127.0.0.1',0), partial(SimpleHTTPRequestHandler, directory=str(root))) as server:
    Thread(target=server.serve_forever, daemon=True).start()
    with sync_playwright() as p:
        browser = p.chromium.launch(executable_path=os.environ.get('CHROMIUM_PATH') or None)
        for width in (320, 820, 1280):
            page = browser.new_page(viewport={'width':width,'height':880})
            errors = []
            page.on('pageerror', lambda err: errors.append(str(err)))
            page.goto(f'http://127.0.0.1:{server.server_port}/climate/freezing/')
            expect(page.locator('#chart button')).to_have_count(12)
            expect(page.locator('#details tr:first-child td')).to_have_text(['15','4'])
            expect(page.locator('#sample')).to_contain_text('6 of 10')
            assert page.evaluate('document.documentElement.scrollWidth <= innerWidth')
            if page.is_visible('#sources'):
                expect(page.locator('#contrast')).to_be_visible()
                page.locator('#credit a').last.click()
                page.click('#contrast-toggle')
                expect(page.locator('#by-source table').nth(0).locator('tbody tr:first-child td')).to_have_text(['15','12'])
                expect(page.locator('#by-source table').nth(1).locator('tbody tr:first-child td')).to_have_text(['4','0'])
                assert page.evaluate('document.documentElement.scrollWidth <= innerWidth')
            page.locator('[data-month="03"]').press('Enter')
            expect(page.locator('#month')).to_have_text('March by year')
            page.select_option('#b','langley')
            page.reload()
            expect(page.locator('#b')).to_have_value('langley')
            expect(page.locator('#month')).to_have_text('March by year')
            page.select_option('#a','langley')
            expect(page.locator('#b')).to_have_value('halifax')
            expect(page.locator('#credit a').first).to_contain_text('Environment and Climate Change Canada')
            assert page.evaluate('document.documentElement.scrollWidth <= innerWidth')
            if page.is_visible('#sources'):
                page.select_option('#source','visualcrossing')
                expect(page.locator('#credit a').first).to_contain_text('Visual Crossing')
                expect(page.locator('#credit-detail a')).to_have_attribute('href','https://www.visualcrossing.com/')
                expect(page.locator('#download')).to_have_attribute('href','./visualcrossing.json')
                assert 'source=visualcrossing' in page.url
                if width < 790:
                    before = page.url
                    page.click('.back')
                    assert page.url == before
                page.reload()
                expect(page.locator('#source')).to_have_value('visualcrossing')
                expect(page.locator('#month')).to_have_text('March by year')
                page.select_option('#source','eccc')
                expect(page.locator('#credit a').first).to_contain_text('Environment and Climate Change Canada')
                expect(page.locator('#download')).to_have_attribute('href','./eccc.json')
            assert not errors, errors
            page.close()
        browser.close()
    server.shutdown()
print('Month selection, years, mobile, keyboard, data credits and URLs passed.')
