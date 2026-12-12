"""Hosted interface check. No new authenticated weather lookups."""
import sys
from playwright.sync_api import sync_playwright
from http.server import ThreadingHTTPServer,SimpleHTTPRequestHandler
from threading import Thread
from pathlib import Path
import os

class Handler(SimpleHTTPRequestHandler):
    def log_message(self,*args):
        pass

server=ThreadingHTTPServer(('127.0.0.1',0),Handler)
Thread(target=server.serve_forever,daemon=True).start()
base=f'http://127.0.0.1:{server.server_port}/uk/'
with sync_playwright() as p:
    b=p.chromium.launch(executable_path=os.environ.get('CHROME_BIN'))
    for w in (390,1200,320):
        page=b.new_page(viewport={'width':w,'height':840})
        page.set_default_timeout(9000)
        errs=[]
        page.on('pageerror',lambda e:errs.append(str(e)))
        page.route('**/assets/**',lambda r:r.abort())
        page.goto(base+'#runs')
        page.wait_for_selector('#model-hour')
        assert page.locator('#model-list div').count()>=1
        if page.locator('#common').is_enabled():
            page.click('#common')
            assert not page.locator('#model-list span').filter(has_text='—').count()
        page.click('#runs summary')
        page.locator('#match strong').first.wait_for()
        print(w,page.inner_text('#match'),page.inner_text('#coverage'),page.evaluate('document.documentElement.scrollWidth-innerWidth'),flush=True)
        assert page.locator('#map circle').count()>20
        assert page.evaluate('document.documentElement.scrollWidth<=innerWidth')
        page.screenshot(path='/tmp/wx-uk-'+str(w)+'.png',full_page=True)
        page.click('#opposites')
        assert page.input_value('#a')!=page.input_value('#b')
        page.select_option('#day',index=1)
        page.wait_for_function('()=>!document.querySelector("#progress").textContent')
        page.select_option('#metric','3')
        page.select_option('#hour','14')
        page.locator('#town').fill('Manchester')
        page.locator('#town').press('Enter')
        page.locator('#results button').first.click()
        print(page.input_value('#a'),page.inner_text('#instant'),page.inner_text('#summary'))
        assert page.input_value('#hour')=='14'
        page.locator('#plot-cursor').press('ArrowRight')
        assert '15:00' in page.inner_text('#instant')
        selected=page.url
        page.goto(selected)
        page.locator('#match strong').first.wait_for()
        assert page.input_value('#metric')=='3'
        assert page.input_value('#hour')=='15'
        page.fill('#filter','London')
        assert 'London' in page.inner_text('#rankings')
        page.click('#play')
        page.wait_for_timeout(1030)
        page.click('#play')
        assert page.input_value('#hour')!='15'
        assert page.evaluate('document.documentElement.scrollWidth<=innerWidth')
        assert not errs,errs
        page.close()
    b.close()
server.shutdown()
