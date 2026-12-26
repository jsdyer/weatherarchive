"""Exercise the planner at a nested URL, with deterministic weather responses."""
import csv
from datetime import date, timedelta
from io import StringIO
from urllib.parse import urljoin

from playwright.sync_api import expect


def check_yarn(browser, base="https://coolcode.ca/weatherarchive/"):
    url = urljoin(base, "yarn-weather/")
    for width in (320, 390, 1180):
        page = browser.new_page(viewport={"width": width, "height": 920})
        errors = []
        page.on("pageerror", lambda error: errors.append(str(error)))
        requests = []
        def answer(route):
            requests.append(route.request.url)
            data = [{"properties": {
                "CLIMATE_IDENTIFIER": "8202251", "STATION_NAME": "Halifax",
                "LOCAL_DATE": str(date(2024, 1, 1) + timedelta(days=i)),
                "MAX_TEMPERATURE": i / 10
            }} for i in range(366)]
            route.fulfill(json={"features": data}, headers={"Access-Control-Allow-Origin": "*"})
        page.route("https://api.weather.gc.ca/**", answer)
        try:
            assert page.goto(url).ok
            expect(page.locator("#explain")).to_contain_text("76 rows")
            expect(page.locator("#info")).to_contain_text("September 16")
            assert page.evaluate("document.documentElement.scrollWidth <= innerWidth")
            plot = page.locator("#art")
            assert plot.evaluate("el=>el.getBoundingClientRect().bottom") < page.locator("#info").evaluate("el=>el.getBoundingClientRect().top")
            page.click("#initial")
            expect(page.locator("#totalsTitle")).to_have_text("Original pattern")
            page.click("#fitted")
            page.locator("#day").press("End")
            expect(page.locator("#info")).to_contain_text("December 31")
            with page.expect_download() as download:
                page.click("#csv")
            grid = list(csv.reader(StringIO(download.value.path().read_text())))
            assert len(grid) == 366 and grid[259][2] == "1995-09-16"
            with page.expect_download() as download:
                page.click("#image")
            assert download.value.path().read_bytes().startswith(b"\x89PNG")
            page.click("#add")
            assert page.locator("#colours .row").count() == 6
            page.click("#less")
            page.fill("#weight", "3")
            expect(page.locator("#explain")).to_contain_text("Short by")
            page.click("#reset")
            page.click('[data-id="8202250"]')
            expect(page.locator("#explain")).to_contain_text("133 rows")
            assert page.url.endswith("?station=8202250&year=1995")
            page.click("#searchToggle")
            assert page.locator("#saved option").count() == 18
            page.fill("#location", "1108447")
            page.locator("#lookup button").click()
            expect(page.locator("#explain")).to_contain_text("4 missing")
            assert page.locator("#csv").is_disabled()
            expect(page.locator("#useGap")).not_to_be_checked()
            page.check("#useGap")
            page.fill("#gapGrams", "7.9")
            assert page.locator("#csv").is_disabled()
            page.fill("#gapName", "Crocus")
            page.fill("#gapGrams", "8")
            expect(page.locator("#info")).to_contain_text("Missing or flagged · X Crocus")
            expect(page.locator("#bands tr").last).to_contain_text("X · Crocus")
            assert page.evaluate("document.documentElement.scrollWidth <= innerWidth")
            page.click("#pattern summary")
            expect(page.locator("#checklist span")).to_have_count(365)
            expect(page.locator('#checklist span[title*="Missing or flagged"]')).to_have_count(4)
            with page.expect_download() as download:
                page.click("#csv")
            grid = list(csv.reader(StringIO(download.value.path().read_text())))
            assert len(grid) == 366
            assert grid[335][3:6] == ["", "X (missing or flagged)", "Crocus"]
            page.uncheck("#useGap")
            assert page.locator("#csv").is_disabled()
            page.check("#useGap")
            page.click("#pattern summary")
            assert not requests
            page.click("#searchToggle")
            page.fill("#location", "8202251")
            page.fill("#year", "2024")
            page.locator("#lookup button").click()
            expect(page.locator("#verdict")).to_have_text("All 366 rows fit.")
            expect(page.locator("#gaps")).to_be_hidden()
            expect(page.locator("#useGap")).not_to_be_checked()
            assert len(requests) == 1 and "8202251" in requests[0]
            page.click("#pattern summary")
            expect(page.locator("#checklist span")).to_have_count(366)
            assert page.evaluate("document.documentElement.scrollWidth <= innerWidth")
            assert not errors, errors
        finally:
            page.close()
