"""Run python scripts/cities.py . before this test to prepare the archive."""
from playwright.sync_api import sync_playwright
from http.server import ThreadingHTTPServer,SimpleHTTPRequestHandler
from threading import Thread
import os


class Quiet(SimpleHTTPRequestHandler):
    def log_message(self,*args):
        pass


server=ThreadingHTTPServer(('127.0.0.1',0),Quiet)
Thread(target=server.serve_forever,daemon=True).start()
root=f'http://127.0.0.1:{server.server_port}/'
with sync_playwright() as pw:
    browser=pw.chromium.launch(executable_path=os.environ.get('CHROME_BIN'))
    for width in (320,390,1240):
        page=browser.new_page(viewport={'width':width,'height':910})
        page.set_default_timeout(10000)
        errors=[]
        page.on('pageerror',lambda e:errors.append(str(e)))
        page.route('**/assets/**',lambda r:r.abort())
        page.goto(root+'climate/cities/')
        page.wait_for_selector('#output')
        print(width,page.inner_text('#summary'),page.inner_text('#reading'),flush=True)
        assert page.evaluate('document.documentElement.scrollWidth<=innerWidth')
        assert page.locator('#rows tr').count()>=12
        page.click('#peak')
        gap=page.inner_text('#reading')
        page.reload()
        page.wait_for_selector('#output')
        assert page.inner_text('#reading')==gap
        page.fill('#qb','edinburg')
        page.locator('#rb button').filter(has_text='Edinburgh, Scotland').first.click()
        page.wait_for_selector('#output')
        assert 'Edinburgh' in page.inner_text('#reading')
        page.click('#swap')
        page.wait_for_selector('#output')
        assert 'Edinburgh' in page.inner_text('#a')
        page.click('#daily')
        page.wait_for_function("document.querySelector('#a').textContent.includes('Edinburgh')")
        assert 'Vancouver' in page.inner_text('#b')
        page.fill('#query','Glasgow')
        page.locator('#city-hits button').first.click()
        assert 'Glasgow' in page.inner_text('#a')
        page.goto(root+'uk/')
        page.click('#scotland')
        assert 'Glasgow' in page.inner_text('#a option:checked')
        assert 'Edinburgh' in page.inner_text('#b option:checked')
        page.fill('#town','Edinburg')
        page.locator('#town').press('Enter')
        assert 'Edinburgh' in page.inner_text('#results')
        assert page.evaluate('document.documentElement.scrollWidth<=innerWidth')
        assert not errors,errors
        page.close()
    browser.close()
server.shutdown()
