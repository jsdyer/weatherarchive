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

    static = browser.new_context(java_script_enabled=False, viewport={"width":360,"height":800})
    page = static.new_page()
    page.goto(base)
    page.get_by_role("link",name="Weather Loom",exact=True).click()
    expect(page.get_by_role("heading",level=1)).to_have_text("Weather Loom")
    page.get_by_role("link",name="2023 observation table").click()
    assert page.locator("tbody tr").count() == 46  # 4 measure summaries and 42 daily rows
    page.get_by_role("link",name="All 25 predictions").click()
    page.get_by_role("link",name="Explore all 25 winters in Weather Loom").click()
    assert page.url == url
    static.close()
    print("Weather Loom passed desktop, mobile, keyboard, flags and no-JavaScript checks.",flush=True)
