"""Local and optionally live mobile/desktop checks for Canadian and global climate views."""
from playwright.sync_api import sync_playwright
from http.server import ThreadingHTTPServer, SimpleHTTPRequestHandler
from threading import Thread
import os
import sys

class Quiet(SimpleHTTPRequestHandler):
    def log_message(self,*args):
        pass

server=ThreadingHTTPServer(('127.0.0.1',0),Quiet)
Thread(target=server.serve_forever,daemon=True).start()
live='--live' in sys.argv
root='https://coolcode.ca/weatherarchive/' if live else f'http://127.0.0.1:{server.server_port}/'
with sync_playwright() as pw:
    proxy={'server':os.environ['HTTPS_PROXY']} if live and os.environ.get('HTTPS_PROXY') else None
    browser=pw.chromium.launch(executable_path=os.environ.get('CHROMIUM_PATH'),proxy=proxy)
    for width in (360,1280):
        page=browser.new_page(ignore_https_errors=bool(proxy),viewport={'width':width,'height':980})
        errors=[]
        page.on('pageerror',lambda exc:errors.append(str(exc)))
        page.set_default_timeout(70000)
        def check(name):
            if os.environ.get('WX_SHOTS'):
                page.screenshot(path=os.environ['WX_SHOTS']+'/wx-'+name+str(width)+'.png',full_page=True)
            print(width,name,errors,flush=True)
            assert not errors and page.evaluate('document.documentElement.scrollWidth<=innerWidth')
        page.goto(root+'climate/history/',wait_until='domcontentloaded')
        page.wait_for_selector('#strips canvas')
        print(page.inner_text('#cards'),flush=True)
        check('history')
        page.fill('#q1','Edinburgh')
        page.locator('#hits1 button').first.click()
        page.wait_for_selector('#strips canvas')
        assert 'Edinburgh' in page.inner_text('#name1')
        page.fill('#q0','49.1, -122.6')
        page.press('#q0','Enter')
        page.wait_for_selector('#strips canvas')
        page.select_option('#month','7')
        page.select_option('#from','1990')
        page.click('#warm')
        assert '49.1' in page.inner_text('#name0')
        saved=page.url
        page.reload(wait_until='domcontentloaded')
        page.wait_for_selector('#strips canvas')
        assert page.url==saved
        check('coords')
        page.goto(root+'climate/sap/',wait_until='domcontentloaded')
        page.wait_for_selector('#months button')
        print(page.inner_text('#cards'),flush=True)
        assert page.locator('#months button').count() in [151,152]
        assert page.locator('#bars button').count()==12
        check('maple')
        page.get_by_text('Fort Langley',exact=True).first.click()
        page.wait_for_selector('#months button')
        page.select_option('#scope','2')
        page.select_option('#year','2024')
        assert page.locator('#months button').count()==29
        page.locator('#months button').last.click()
        assert '2024-02-29' in page.inner_text('#detail')
        check('langley')
        page.goto(root+'climate/matches/',wait_until='domcontentloaded')
        page.wait_for_selector('#match-verdict')
        assert 'Lethbridge, NL' in page.inner_text('#match-verdict')
        assert '0.17 °C' in page.inner_text('#match-bars')
        assert not page.locator('[data-period=Winter][data-coolcode-action]').count()
        page.click('[data-period=Year][data-coolcode-action]')
        assert 'Wiarton, ON' in page.inner_text('#match-verdict')
        assert not page.locator('[data-period=Year][data-coolcode-action]').count()
        assert page.input_value('#season')=='Year'
        page.locator('#match-bars button').first.click()
        assert 'Lethbridge, NL' in page.inner_text('#headline')
        page.reload()
        page.wait_for_selector('#match-verdict')
        assert 'Lethbridge, NL' in page.inner_text('#headline')
        assert 'Wiarton, ON' in page.inner_text('#match-verdict')
        page.select_option('#season','Summer')
        assert 'ties for first' in page.inner_text('#match-verdict')
        page.click('[data-period=Year]')
        page.reload()
        page.wait_for_selector('[data-period=Summer]')
        check('winter-match')
        page.goto(root+'climate/matches/#season=July&metric=both',wait_until='domcontentloaded')
        page.wait_for_function("document.querySelector('#story').textContent.includes('July')")
        print(page.inner_text('#story'),flush=True)
        assert 'July' in page.inner_text('#story')
        page.select_option('#target','September')
        assert 'September' in page.inner_text('#story')
        check('match')
        page.close()
    browser.close()
server.shutdown()
