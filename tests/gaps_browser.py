"""Exercise saved and custom date links with the same station records."""
import json
from pathlib import Path
from urllib.parse import parse_qs, urlsplit

from playwright.sync_api import expect


def check_gaps(browser, base='https://coolcode.ca/weatherarchive/'):
    saved = json.loads((Path(__file__).parents[1] / 'data/station-examples.json').read_text())['examples'][0]
    observations = {s['id']: [{'properties': {
        'CLIMATE_IDENTIFIER': s['id'], 'STATION_NAME': s['city'], 'LOCAL_DATE': day,
        'SNOW_ON_GROUND': value, 'SNOW_ON_GROUND_FLAG': flag
    }} for day, value, flag in s['days']] for s in saved['stations']}

    def respond(route):
        url = urlsplit(route.request.url)
        key = parse_qs(url.query)['CLIMATE_IDENTIFIER'][0]
        rows = observations[key] if '/climate-daily/' in url.path else []
        route.fulfill(json={'features': rows,'numberMatched': len(rows),'links': []})

    for width in (320,1280):
        page = browser.new_page(viewport={'width':width, 'height':900})
        errors = []
        page.on('pageerror', lambda e: errors.append(str(e)))
        page.route('https://api.weather.gc.ca/**',respond)
        page.goto(base)
        if width == 320:
            menu = page.locator('.archive-menu')
            menu.click()
            expect(page.locator('#all-views')).to_be_visible()
            menu.click()
            expect(page.locator('#all-views')).to_be_hidden()
        case = page.locator('.station-case:visible')
        case.get_by_role('button',name='Closest').click()
        expect(case.locator('.pair-readout')).to_contain_text('Whitehorse 39 cm')
        expect(case.locator('.day-gaps strong')).to_contain_text('Yellowknife recorded 1 cm more snow on the ground')
        assert page.url.endswith('?example=whitehorse-yellowknife-snow-depth&day=2007-02-19#archive-pairs')
        assert page.evaluate('document.documentElement.scrollWidth <= innerWidth')
        page.context.grant_permissions(['clipboard-read','clipboard-write'])
        case.get_by_role('button',name='Copy link').click()
        expect(case.get_by_role('button',name='Day link copied')).to_be_visible()
        assert page.evaluate('navigator.clipboard.readText()') == page.url
        page.reload()
        expect(case.locator('.pair-range')).to_have_value('18')
        assert case.get_by_role('link',name='Compare daylight').get_attribute('href') == (
            'https://coolcode.ca/sunledger/daylight/?a=6180550&b=6185377&day=2007-02-19')
        case.locator('.day-gaps summary').click()
        for k, link in enumerate(case.locator('.day-gaps details a').all()):
            params = parse_qs(urlsplit(link.get_attribute('href')).query)
            assert params['datetime'] == ['2007-02-19/2007-02-19']
            assert params['CLIMATE_IDENTIFIER'] == [saved['stations'][k]['id']]
        page.select_option('#pair-choice','halifax-st-johns-rainfall')
        button = case.get_by_role('button',name='Closest')
        button.click()
        first = page.url
        button.click()
        assert first != page.url
        expect(case.locator('.day-gaps strong')).to_contain_text('Tie 2')
        page.select_option('#pair-choice',saved['slug'])
        case.get_by_role('link',name='Explore other measurements').click()
        panel = page.locator('#day-comparison')
        panel.get_by_role('button',name='Closest').click()
        assert 'day=2007-02-19#day-comparison' in page.url
        page.reload()
        expect(page.locator('#paired .selected-day')).to_contain_text('2007-02-19')
        page.get_by_role('button',name='2007-02-05').click()
        expect(panel.locator('.day-gaps strong')).to_contain_text('Excluded')
        panel.get_by_role('button',name='Largest gap').click()
        expect(panel.locator('.day-gaps strong')).to_contain_text('27 cm')
        assert page.evaluate('document.documentElement.scrollWidth <= innerWidth')
        page.select_option('#metric','MIN_TEMPERATURE')
        expect(panel).to_be_hidden()
        assert 'day=' not in page.url
        assert not errors,errors
        page.close()
    print('Weather Archive daily gaps passed at 320 and 1280 pixels.')
