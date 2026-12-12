"""Exercise the saved run locally, with no calls to the source provider."""
import os
from http.server import ThreadingHTTPServer, SimpleHTTPRequestHandler
from threading import Thread
from urllib.parse import parse_qs, urlsplit
from playwright.sync_api import sync_playwright


class Handler(SimpleHTTPRequestHandler):
    def log_message(self,*args):
        pass


def exercise(page,base):
    errors=[]
    page.on('pageerror',lambda err:errors.append(str(err)))
    page.goto(base+'?lead=12', wait_until='domcontentloaded')
    page.locator('#forecast').wait_for()
    assert page.input_value('#town0')=='Glasgow'
    assert page.input_value('#town1')=='Edinburgh'
    assert '12:00' in page.inner_text('#caption')
    assert page.locator('#map circle').count()>500
    assert page.locator('#chart button').count()==page.locator('#hour option').count()
    page.fill('#town0','Dublin')
    page.press('#town0','ArrowDown')
    page.press('#town0','Enter')
    assert page.input_value('#town0')=='Dublin'
    page.fill('#town1','0, 0')
    assert 'No match' in page.inner_text('#options1')
    page.fill('#town1','55.86, -4.26')
    page.locator('#options1 li').first.click()
    assert page.input_value('#town1')=='Glasgow'
    page.locator('#chart button').nth(2).click()
    page.locator('#chart button').nth(2).press('ArrowRight')
    assert page.input_value('#time')=='3'
    page.click('#next')
    assert page.input_value('#time')=='4'
    linked=page.locator('#share').get_attribute('href')
    page.goto(base+linked,wait_until='domcontentloaded')
    page.locator('#forecast').wait_for()
    assert page.input_value('#town0')=='Dublin' and page.input_value('#town1')=='Glasgow'
    assert page.input_value('#time')=='4'
    page.click('#numbers')
    assert page.locator('#rows').get_attribute('open') is not None
    assert page.locator('#series tr[aria-current]').count()==1
    page.locator('#series tr button').last.click()
    assert '54' in parse_qs(urlsplit(page.url).query)['lead']
    page.click('#play')
    page.click('#play')
    assert page.input_value('#time')=='0'
    page.click('#highest')
    assert page.input_value('#pick')=='1'
    page.locator('#examples button').nth(1).click()
    assert page.input_value('#town1')=='Belfast'
    assert page.evaluate('document.documentElement.scrollWidth<=innerWidth')
    assert not errors,errors
    print(page.viewport_size['width'],page.inner_text('#edition'),page.inner_text('#difference'),flush=True)


if __name__=='__main__':
    server=ThreadingHTTPServer(('127.0.0.1',0),Handler)
    Thread(target=server.serve_forever,daemon=True).start()
    with sync_playwright() as p:
        browser=p.chromium.launch(executable_path=os.environ.get('CHROME_BIN'))
        for w in (320,390,1200):
            page=browser.new_page(viewport={'width':w,'height':840})
            page.set_default_timeout(8000)
            page.route('**/assets/**',lambda route:route.abort())
            exercise(page,f'http://127.0.0.1:{server.server_port}/rain/')
            page.close()
        browser.close()
    server.shutdown()
