"""Local verification of the two model map viewers. Run python scripts/europe_stations.py . before testing."""
from playwright.sync_api import sync_playwright
from http.server import ThreadingHTTPServer,SimpleHTTPRequestHandler
from threading import Thread
from pathlib import Path
import os

class Quiet(SimpleHTTPRequestHandler):
    def log_message(self,*args):pass


def check(page):
    page.wait_for_function("document.querySelector('#map1').naturalWidth>0")
    assert page.evaluate('document.documentElement.scrollWidth<=innerWidth')
    page.click('#pair')
    page.wait_for_function("document.querySelector('#map2').naturalWidth>0")
    assert 'Cloud' in page.inner_text('#primary')
    assert 'Precipitation' in page.inner_text('#secondary')
    page.click('#revision')
    page.wait_for_function("document.querySelector('#hint').innerText.includes('shared')")
    assert page.locator('#valid option').count()==5
    page.select_option('#valid','0')
    page.wait_for_function("document.querySelector('#primary').innerText.includes('+0 h')")
    assert '+12 h' in page.inner_text('#secondary')
    page.click('#play')
    page.wait_for_function("document.querySelector('#primary').innerText.includes('+3 h')")
    page.click('#play')
    page.click('#where summary')
    page.fill('#search','London')
    page.locator('#places button').first.click()
    assert page.is_visible('#chosen')
    assert 'Greater London' in page.inner_text('#place-label')
    assert 'lat=' in page.get_attribute('#share','href')
    assert page.locator('#maps .field i').first.is_visible()
    page.locator('#map1').click(position={'x':100,'y':115})
    assert 'London' not in page.inner_text('#place-label')
    assert page.evaluate('document.documentElement.scrollWidth<=innerWidth')
    page.click('#history')
    page.wait_for_function("document.querySelector('#where').innerText.includes('Nearest grid point')")
    page.click('#change')
    page.wait_for_function("document.querySelector('#where').innerText.includes('change')")
    page.click('#play-months')
    page.wait_for_function("document.querySelector('#play-months').innerText==='Pause'")
    page.click('#play-months')
    assert page.evaluate('document.documentElement.scrollWidth<=innerWidth')


if __name__=='__main__':
    server=ThreadingHTTPServer(('127.0.0.1',0),Quiet)
    Thread(target=server.serve_forever,daemon=True).start()
    url='http://127.0.0.1:%s/europe/'%server.server_port
    with sync_playwright() as p:
        b=p.chromium.launch(executable_path=os.environ.get('CHROME_BIN'))
        for width in (320,390,1220):
            page=b.new_page(viewport={'width':width,'height':920})
            errors=[]
            page.on('pageerror',lambda e:errors.append(str(e)))
            page.set_default_timeout(9500)
            page.route('**/assets/**',lambda r:r.abort())
            page.goto(url)
            page.wait_for_function("document.querySelector('#map1').naturalWidth>0")
            if os.environ.get('SCREENSHOTS'):
                page.screenshot(path=Path(os.environ['SCREENSHOTS'])/f'europe-{width}.png')
            check(page)
            print('Europe and global maps',width,errors)
            assert not errors
            page.close()
        b.close()
    server.shutdown()
