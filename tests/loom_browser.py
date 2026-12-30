"""Check Weather Loom on a static preview or the public site using real snapshot rows."""
from urllib.parse import parse_qs, urljoin, urlsplit

from playwright.sync_api import expect


def check_loom(browser, base="https://coolcode.ca/weatherarchive/"):
    url = urljoin(base, "weather-loom/")
    for width in [1180, 360]:
        page = browser.new_page(viewport={"width": width, "height": 920})
        errors, downloads = [], []
        page.on("pageerror", lambda e: errors.append(str(e)))
        page.on("request", lambda q: downloads.append(q.url) if "/data/groundhog.json" in q.url else None)
        assert page.goto(url).ok
        reading = page.locator('[data-wl="reading"]')
        date = page.locator('[data-wl="date"]')
        canvas = page.locator("canvas")
        expect(reading).to_have_text("−20.8")
        assert page.locator('[data-wl="year"] option').count() == 25
        assert page.locator('[data-wl="day"] option').count() == 42
        canvas.focus()
        for key, expected in [("ArrowLeft","February 3, 2023"),("ArrowUp","February 3, 2022"),
                              ("ArrowRight","February 4, 2022"),("ArrowDown","February 4, 2023"),
                              ("End","March 16, 2023"),("Home","February 3, 2023")]:
            canvas.press(key)
            expect(date).to_have_text(expected)
        page.select_option('[data-wl="year"]',label="2000")
        page.select_option('[data-wl="day"]',label="42")
        expect(date).to_have_text("March 15, 2000")
        bounds = canvas.bounding_box()
        chart_width, chart_height = bounds["width"], bounds["height"]
        left,right = (35,3) if chart_width < 420 else (46,9)
        canvas.click(position={"x": left+(chart_width-left-right)*10.5/42,"y":33+(chart_height-41)*3.5/25})
        expect(date).to_have_text("February 13, 2002")
        for name in ["Daily high", "Daily low", "Snow depth", "Daily mean"]:
            button = page.get_by_role("button",name=name,exact=True)
            button.click()
            expect(button).to_have_attribute("aria-pressed","true")
        assert len(downloads) == 1, downloads
        for when, metric, expectation, flag in [
                ("1999-02-17", "snow", "Trace", "Trace (T)"),
                ("2017-02-12", "mean", "—", "Missing (M)"),
                ("2017-02-23", "mean", "2.1", "Estimated (E)")]:
            page.goto(url+"?date="+when+"&metric="+metric)
            expect(reading).to_have_text(expectation)
            expect(page.locator('[data-wl="quality"]')).to_contain_text(flag)
            assert page.locator('[data-wl="record"]').evaluate("a=>a.href") == urljoin(base,"groundhog/"+when[:4]+"/")
        page.get_by_role("button",name="Daily low").click()
        assert parse_qs(urlsplit(page.url).query) == {"date":["2017-02-23"],"metric":["low"]}
        assert page.evaluate("document.documentElement.scrollWidth <= innerWidth")
        assert not errors, errors
        page.close()

    for width in [1180, 360]:
        page = browser.new_page(viewport={"width":width,"height":800})
        requests = []
        page.on("request", lambda request: requests.append(request.url))
        assert page.goto(base).ok
        case = page.locator(".station-case:visible")
        expect(case.locator(".pair-readout")).to_contain_text("Whitehorse 19 cm")
        expect(case.locator(".pair-readout")).to_contain_text("Yellowknife 46 cm")
        # The search leads on the landing page. The chart is one tap away.
        assert page.locator('#station-a').bounding_box()['y'] < 320
        assert page.locator('#search-stations').bounding_box()['y'] < 620
        page.click('#canada-link')
        bounds = case.locator("svg").bounding_box()
        assert bounds["y"] + bounds["height"] <= 800
        assert page.evaluate("document.documentElement.scrollWidth <= innerWidth")
        assert not any("api.weather.gc.ca/" in r or "groundhog.json" in r for r in requests)
        assert page.locator("#pair-choice > option").count() == 4
        page.select_option("#pair-choice","halifax-st-johns-rainfall")
        expect(case.locator(".pair-readout")).to_contain_text("St. John’s 7.8 mm")
        slider = case.locator(".pair-range")
        slider.press("ArrowRight")
        expect(case.locator(".pair-readout")).to_contain_text("trace")
        assert "example=halifax-st-johns-rainfall" in page.url
        assert case.get_by_role("link",name="Compare 25 winters at Halifax Stanfield").get_attribute("href") == "./weather-loom/"
        page.select_option("#pair-choice","whitehorse-yellowknife-snow-depth")
        page.reload()
        slider = case.locator(".pair-range")
        for _ in range(4):
            slider.press("ArrowRight")
        expect(case.locator(".pair-readout")).to_contain_text("Whitehorse missing [M]")
        page.route("https://api.weather.gc.ca/**",lambda route: route.fulfill(json={"features": [], "links": []}))
        case.get_by_role("link",name="Explore other measurements for these stations").click()
        # The station picker shows names in the search fields and IDs in the notes.
        expect(page.locator("#station-a-note")).to_contain_text("2101300")
        expect(page.locator("#station-b-note")).to_contain_text("2204100")
        query = parse_qs(urlsplit(page.url).query)
        assert query['a']==['2101300'] and query['b']==['2204100']
        expect(page.locator("#metric")).to_have_value("SNOW_ON_GROUND")
        expect(page.locator("#archive-pairs")).to_be_hidden()
        expect(page.locator("#results")).to_be_visible()
        page.get_by_role("link",name="Browse the saved station pairs").click()
        expect(page.locator("#archive-pairs")).to_be_visible()
        page.close()

    for width in (320, 1180):
        page = browser.new_page(viewport={"width":width,"height":800})
        page.goto(urljoin(base,"comparisons/halifax-st-johns-rainfall/"))
        values = page.locator('.record-values')
        expect(values).to_contain_text("216.4 mm")
        assert values.bounding_box()['y'] < 180
        page.get_by_role("link",name="2024-11-23",exact=True).click()
        expect(page.locator('.station-case:visible .pair-readout')).to_contain_text("52.8 mm")
        page.goto(urljoin(base,"groundhog/2023/"))
        expect(page.locator('.record-values')).to_contain_text("28 / 42 days")
        assert page.evaluate("document.documentElement.scrollWidth <= innerWidth")
        page.get_by_role("link",name="2023-02-04",exact=True).click()
        assert "date=2023-02-04" in page.url
        page.close()

    static = browser.new_context(java_script_enabled=False, viewport={"width":360,"height":800})
    page = static.new_page()
    page.goto(base)
    expect(page.locator(".station-case:visible svg")).to_be_visible()
    assert page.locator("#archive-pairs noscript a").count() == 4
    page.get_by_role("link",name="Explore the 25-winter Halifax grid").click()
    expect(page.get_by_role("heading",level=1)).to_have_text("Weather Loom")
    page.get_by_role("link",name="2023 observation table").click()
    assert page.locator("tbody tr").count() == 46  # 4 measure summaries and 42 daily rows
    page.get_by_role("link",name="All 25 predictions").click()
    page.get_by_role("link",name="Explore all 25 winters in Weather Loom").click()
    assert page.url == url
    static.close()
    print("Weather Loom passed desktop, mobile, keyboard, flags and no-JavaScript checks.",flush=True)
