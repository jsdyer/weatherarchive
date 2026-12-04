"""Check the published interface against live ECCC daily data and controlled failure responses."""
import csv
import io
import os
from collections import Counter
from pathlib import Path
from urllib.parse import parse_qs, urlencode, urlsplit

from playwright.sync_api import sync_playwright, expect
from loom_browser import check_loom
from station_browser import check_stations

STATIONS = ["1104570", "8202251"]
PERIOD = {"a": STATIONS[0], "b": STATIONS[1], "from": "2024-01-01", "through": "2025-12-31"}
URL = "https://coolcode.ca/weatherarchive/?" + urlencode(PERIOD)
DAILY = "https://api.weather.gc.ca/collections/climate-daily/items*"


def check(browser):
    page = browser.new_page(ignore_https_errors=bool(os.environ.get('COOLCODE_TEST_PROXY')),viewport={'width':390,'height':844})
    page.set_default_timeout(10000)
    errors, response_pages = [], {station: [] for station in STATIONS}
    page.on("pageerror", lambda error: errors.append(str(error)))

    def received(response):
        if "/climate-daily/items?" in response.url:
            query = parse_qs(urlsplit(response.url).query)
            response_pages[query["CLIMATE_IDENTIFIER"][0]].append(response)

    page.on("response", received)
    assert page.goto(URL, wait_until="domcontentloaded").status == 200
    expect(page.locator("#results")).to_be_visible(timeout=110000)
    status = page.locator("#status").inner_text()
    assert "of 1462 station-days" in status, status
    source = {}
    for station, pages in response_pages.items():
        sizes = []
        for response in pages:
            payload = response.json()
            sizes.append(len(payload["features"]))
            for item in payload["features"]:
                row = item["properties"]
                assert row["CLIMATE_IDENTIFIER"] == station
                source[station, row["LOCAL_DATE"][:10]] = row
        assert sorted(sizes) == [231, 500], (station, sizes)
    assert len(source) == 1462
    table = page.locator("#observations tbody tr")
    assert page.locator("#daily-month option").count() == 24
    for month, last in (("2024-01", "31"), ("2024-02", "29"), ("2025-12", "31")):
        page.locator("#daily-month").select_option(month)
        assert table.count() == 2 * int(last)
        assert table.first.locator("td").first.inner_text() == month + "-01"
        assert table.last.locator("td").first.inner_text() == month + "-" + last

    with page.expect_download() as pending:
        page.locator("#csv").click()
    download = pending.value
    assert download.suggested_filename == "weather-archive-2024-01-01.csv"
    rows = list(csv.DictReader(io.StringIO(Path(download.path()).read_text())))
    assert Counter(r["station_id"] for r in rows) == {station: 731 for station in STATIONS}
    assert len({(r["station_id"], r["date"]) for r in rows}) == 1462
    for row in rows:
        native = source[row["station_id"], row["date"]]
        for key, value in row.items():
            if key in ("station_id", "station_name", "date"):
                continue
            orig = native.get(key)
            if isinstance(orig, (float, int)):
                assert float(value) == orig, (key, value, orig)
            else:
                assert value == (orig or ""), (key, value, orig)
    print(status, "Two live pages per station. January, leap February and December tables and all CSV values and flags verified.", flush=True)

    page.locator("#metric").select_option("SPEED_MAX_GUST")
    expect(page.locator("#chart")).to_have_attribute("aria-label", "Maximum wind gust in km/h by station. Daily values are in the comparison table.")
    shared = 0
    for (_, date), row_a in source.items():
        if row_a["CLIMATE_IDENTIFIER"] != STATIONS[0]:
            continue
        rows_on_date = [row_a, source[STATIONS[1],date]]
        if all(r["SPEED_MAX_GUST"] is not None and r["SPEED_MAX_GUST_FLAG"] in (None,"E") for r in rows_on_date):
            shared += 1
    assert page.locator("#coverage").inner_text() == f"{shared} of 731 dates have numeric readings at both stations."
    assert "metric=SPEED_MAX_GUST" in page.url
    assert page.evaluate("document.documentElement.scrollWidth <= innerWidth")
    assert page.locator("#paired tbody tr").count() == 31
    print(shared, "shared gust dates verified against both source series.",flush=True)

    # Fulfil only the daily requests for the remaining error-path checks.
    page.remove_listener("response", received)
    page.route(DAILY, lambda route: route.fulfill(json={"features": [], "links": [], "numberMatched": 0}))
    page.get_by_role("button", name="Compare stations").click()
    expect(page.locator("#status")).to_contain_text("No daily measurements were returned", timeout=65000)
    expect(page.locator("#csv")).to_be_disabled()
    page.unroute(DAILY)

    def lose_second_page(route):
        query = parse_qs(urlsplit(route.request.url).query)
        if query.get("offset") and query.get("CLIMATE_IDENTIFIER") == [STATIONS[0]]:
            route.fulfill(status=503, json={"error": "Temporary failure"})
        else:
            route.continue_()

    page.route(DAILY, lose_second_page)
    page.get_by_role("button", name="Compare stations").click()
    expect(page.locator("#status")).to_contain_text("Daily download failed", timeout=110000)
    expect(page.locator("#summaries")).to_contain_text("HTTP 503")
    expect(page.locator("#csv")).to_be_disabled()
    print(page.locator("#status").inner_text(), "A successful empty response and a failed second page have distinct states.", flush=True)
    # Changing a date must retire the previous chart and CSV, even during a request.
    page.fill("#end", "2025-06-01")
    expect(page.locator("#results")).to_be_hidden()
    assert "through=" not in page.url
    page.unroute(DAILY)
    page.clock.set_fixed_time("2026-03-15T12:00:00Z")

    def partial_fields(route):
        query = parse_qs(urlsplit(route.request.url).query)
        assert query["datetime"] == ["2026-02-01/2026-02-28"]
        station = query["CLIMATE_IDENTIFIER"][0]
        route.fulfill(json={"features":[{"properties":{"CLIMATE_IDENTIFIER":station,
            "LOCAL_DATE":"2026-02-09","TOTAL_PRECIPITATION":0}}],"links":[],"numberMatched":1})

    page.route(DAILY, partial_fields)
    page.click("#recent")
    expect(page.locator("#results-title")).to_contain_text("2026-02-01 to 2026-02-28", timeout=65000)
    page.select_option("#metric","TOTAL_RAIN")
    expect(page.locator("#coverage")).to_contain_text("0 of 28")
    page.get_by_role("button", name="Total precipitation · 1 day").click()
    expect(page.locator("#coverage")).to_contain_text("1 of 28")
    assert "metric=TOTAL_PRECIPITATION" in page.url
    expect(page.locator("#alternatives")).to_be_hidden()
    assert not errors, errors


if __name__ == "__main__":
    with sync_playwright() as playwright:
        options = {"executable_path": os.environ["COOLCODE_TEST_CHROMIUM"]} if os.environ.get("COOLCODE_TEST_CHROMIUM") else {"channel":"chrome"}
        if os.environ.get("COOLCODE_TEST_PROXY"):
            options["proxy"] = {"server": os.environ["COOLCODE_TEST_PROXY"]}
        browser = playwright.chromium.launch(**options)
        check_stations(browser)
        check_loom(browser)
        check(browser)
        browser.close()
