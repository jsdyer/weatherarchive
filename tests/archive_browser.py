"""Run the local comparison tests with Playwright from the project root."""
import os
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from threading import Thread
from urllib.parse import parse_qs, urlsplit

from playwright.sync_api import expect, sync_playwright

from gaps_browser import check_gaps
from loom_browser import check_loom
from station_browser import check_stations


class QuietHandler(SimpleHTTPRequestHandler):
    def log_message(self, *args):
        pass


def observations(route):
    url = urlsplit(route.request.url)
    key = parse_qs(url.query)['CLIMATE_IDENTIFIER'][0]
    values = [3, 5, 6, 12] if key == '1104570' else [3, 4, 1, 17]
    days = ['2024-01-30', '2024-01-31', '2024-02-01', '2024-02-02']
    rows = [{'properties': {'CLIMATE_IDENTIFIER': key, 'LOCAL_DATE': day, 'TOTAL_RAIN': value}}
            for day, value in zip(days, values)] if '/climate-daily/' in url.path else []
    route.fulfill(json={'features': rows, 'numberMatched': len(rows), 'links': []})


def check_archive(browser, base):
    page = browser.new_page(viewport={'width': 360, 'height': 800})
    page.context.grant_permissions(['clipboard-read', 'clipboard-write'])
    errors = []
    page.on('pageerror', lambda error: errors.append(str(error)))
    page.route('https://api.weather.gc.ca/**', observations)
    page.goto(base)
    pair = page.locator('.station-case:visible')
    pair.locator('.next').click()
    expect(pair.locator('.pair-range')).to_have_value('1')
    pair.locator('.prev').click()
    expect(pair.locator('.prev')).to_be_disabled()
    pair.locator('.run').click()
    expect(pair.locator('.pair-range')).not_to_have_value('0')
    pair.locator('.run').click()
    expect(pair.locator('.run')).to_have_text('Play month')
    assert 'day=2007-02-' in page.url
    page.locator('#swap').click()
    expect(page.locator('#station-a-note')).to_contain_text('8202251')
    page.locator('#swap').click()
    page.fill('#start', '2023-01-30')
    page.locator('#availability button').click()
    expect(page.locator('#start')).to_have_value('2023-04-24')
    page.fill('#start', '2024-02-12')
    page.click('#shortcuts summary')
    page.click('#month')
    expect(page.locator('#end')).to_have_value('2024-02-29')
    page.click('#year')
    expect(page.locator('#start')).to_have_value('2024-01-01')
    page.click('#one-day')
    expect(page.locator('#end')).to_have_value('2024-01-01')
    page.fill('#start', '2024-01-30')
    page.fill('#end', '2024-02-02')
    page.click('#shortcuts summary')
    page.click('#compare [type=submit]')
    page.select_option('#metric', 'TOTAL_RAIN')
    panel = page.locator('#range-inspector')
    expect(panel.locator('.tally')).to_contain_text('Equal · 1 day')
    largest = panel.get_by_role('button', name='Largest gap in range')
    largest.click()
    expect(page.locator('#daily-month')).to_have_value('2024-02')
    expect(page.locator('#paired .selected-day')).to_contain_text('2024-02-01')
    largest.click()
    expect(page.locator('#paired .selected-day')).to_contain_text('2024-02-02')
    panel.get_by_role('button', name='Closest in range').click()
    expect(page.locator('#daily-month')).to_have_value('2024-01')
    page.click('#copy-search')
    expect(page.locator('#share-status')).to_contain_text('Comparison link copied')
    copied = page.evaluate('navigator.clipboard.readText()')
    assert copied == base + '?a=1104570&b=8202251&from=2024-01-30&through=2024-02-02&metric=TOTAL_RAIN#results'
    assert page.evaluate('document.documentElement.scrollWidth <= innerWidth')
    page.click('.change-stations')
    expect(page.locator('#station-a')).to_be_focused()
    page.click('#single')
    expect(page.locator('#station-b')).to_have_value('')
    expect(page.locator('#search-stations')).to_have_text('Show weather')
    expect(page.locator('#results')).to_be_hidden()
    assert not errors, errors
    page.close()
    print('Replay, station controls, shared dates, tie navigation and comparison links passed.')


if __name__ == '__main__':
    handler = partial(QuietHandler, directory=Path(__file__).resolve().parents[1])
    with ThreadingHTTPServer(('127.0.0.1', 0), handler) as server, sync_playwright() as playwright:
        Thread(target=server.serve_forever, daemon=True).start()
        url = f'http://127.0.0.1:{server.server_port}/'
        with playwright.chromium.launch(executable_path=os.environ.get('CHROME_BIN')) as browser:
            check_archive(browser, url)
            check_stations(browser, url)
            check_gaps(browser, url)
            check_loom(browser, url)
        server.shutdown()
