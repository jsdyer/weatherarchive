"""Check a saved example, date sharing and a live non-Christmas lookup."""

import os
from playwright.sync_api import sync_playwright, expect

url = os.getenv("CHECK_URL", "https://coolcode.ca/weatherarchive/christmas/")
with sync_playwright() as pw:
    proxy = os.getenv("COOLCODE_TEST_PROXY")
    b = pw.chromium.launch(
        executable_path=os.getenv("CHROME_BIN"),
        proxy={"server": proxy, "bypass": "localhost,127.0.0.1"} if proxy else None,
    )
    for width in (390, 1200):
        p = b.new_page(
            viewport=dict(width=width, height=900), ignore_https_errors=bool(proxy)
        )
        p.route(
            "**/assets/tool-*.js",
            lambda r: (
                r.fulfill(body="", content_type="text/javascript")
                if "tool-metrics" in r.request.url or url.startswith("http:")
                else r.continue_()
            ),
        )
        errors = []
        p.on("pageerror", lambda e: errors.append(str(e)))
        p.goto(url, timeout=90000)
        expect(p.locator("#status")).to_contain_text(
            "51 recorded depths", timeout=60000
        )
        p.locator("#year").select_option("1996")
        expect(p.locator("#detail")).to_contain_text("13.1")
        expect(p.locator("#detail")).to_contain_text("7.6")
        p.locator("#year").select_option("2025")
        expect(p.locator("#choices")).to_contain_text("outside")
        p.locator('#choices a[href*="8202251"]').click()
        expect(p.locator("#detail strong")).to_contain_text("2025-12-25", timeout=60000)
        expect(p.locator("#detail")).to_contain_text("Trace")
        expect(p.locator("#detail")).to_contain_text("3.2")
        p.get_by_text("Whitehorse", exact=True).click()
        p.locator("#year").select_option("2025")
        expect(p.locator("#choices")).to_contain_text("38 cm")
        p.get_by_text("Fort Langley", exact=True).click()
        expect(p.locator("#status")).to_contain_text("21 recorded depths")
        p.locator("#years button").first.click()
        stamp = p.locator("#detail strong").inner_text()
        p.reload()
        expect(p.locator("#detail strong")).to_have_text(stamp, timeout=60000)
        assert p.evaluate("document.documentElement.scrollWidth<=innerWidth")
        if os.getenv("CAPTURE_DIR"):
            p.screenshot(
                path=os.environ["CAPTURE_DIR"] + "/weather" + str(width) + ".png"
            )
        p.locator("#month").select_option("2")
        p.locator("#day").select_option("29")
        p.locator("form button").click()
        expect(p.locator("#edition")).to_contain_text("Fetched directly", timeout=60000)
        assert all(
            int(s) % 4 == 0
            for s in p.locator("#years button").evaluate_all(
                "els=>els.map(x=>x.dataset.year)"
            )
        )
        assert not errors, errors
        print(width, "passed", flush=True)
        p.close()
    b.close()
