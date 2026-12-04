"""Exercise the station picker without depending on live observation availability."""
from urllib.parse import parse_qs, urlsplit
from playwright.sync_api import expect


def check_stations(browser, base='https://coolcode.ca/weatherarchive/'):
    page = browser.new_page(ignore_https_errors=True, viewport={'width':320,'height':760})
    page.set_default_timeout(45000)
    errors = []
    page.on('pageerror', lambda error: errors.append(str(error)))
    page.route('https://api.weather.gc.ca/**', lambda route: route.fulfill(
        json={'features':[], 'numberMatched':0, 'links':[]}))
    try:
        page.goto(base)
        a, b = page.locator('#station-a'), page.locator('#station-b')
        expect(page.locator('#station-a-note')).to_contain_text('1104570')
        assert 'LANGLEY' in a.input_value()
        assert 'HALIFAX' in b.input_value()
        page.fill('#start','2009-07-25')
        page.fill('#end','2009-08-02')
        a.fill('Halifax Stanfield')
        options = page.locator('#station-a-list [role=option]')
        expect(options.first).to_contain_text('8202250')
        a.press('Enter')
        assert not parse_qs(urlsplit(page.url).query).get('a')
        a.press('ArrowDown')
        a.press('Enter')
        b.fill('Vancouver airport')
        page.locator('#station-b-list [role=option]').filter(has_text='1108447').click()
        page.get_by_role('button',name='Compare stations',exact=True).click()
        expect(page.locator('#results')).to_be_visible()
        query = parse_qs(urlsplit(page.url).query)
        assert query['a']==['8202250'] and query['b']==['1108447']
        page.reload()
        expect(page.locator('#station-a-note')).to_contain_text('8202250')
        assert 'HALIFAX' in a.input_value() and 'VANCOUVER' in b.input_value()
        b.fill('')
        a.fill('Toronto')
        a.press('Escape')
        expect(page.locator('#station-a-list')).to_be_hidden()
        a.fill('502s001')
        a.press('Enter')
        expect(page.locator('#results')).to_be_visible()
        assert 'WINNIPEG' in a.input_value()
        assert page.evaluate('document.documentElement.scrollWidth<=innerWidth')
        assert not errors, errors
    finally:
        page.close()
