"""Run with Python Playwright and Chromium against the X1 web demo.

python -m pip install playwright
python -m playwright install chromium
python scripts/mobile-ride-uat.py http://localhost:3000 auto  # cab, auto, bus or bike
"""
import json
import sys
import time
from urllib.parse import quote

from playwright.sync_api import expect, sync_playwright


def run(base, kind):
    title = {"cab": "X1 Cab", "auto": "X1 Auto", "bus": "X1 Shuttle", "bike": "X1 Bike"}[kind]
    with sync_playwright() as pw:
        browser = pw.chromium.launch()
        context = browser.new_context(
            viewport={"width": 375, "height": 667},
            is_mobile=True, has_touch=True, device_scale_factor=1,
        )
        sample = dict(name="Connaught Place", point=[28.6328, 77.2197], city="Delhi")
        context.add_cookies([dict(name="x1_pickup", value=quote(json.dumps(sample)), url=base)])
        page = context.new_page()
        page.set_default_timeout(20000)
        page.goto(base, wait_until="domcontentloaded")
        page.locator(".city-pulse").wait_for(timeout=46000)
        menu = page.get_by_label("Toggle navigation")
        destination = page.get_by_label("Destination", exact=True)
        for width, height in [(320, 568), (390, 844), (768, 1024), (844, 390), (375, 667)]:
            page.set_viewport_size(dict(width=width, height=height))
            expect(menu).to_be_in_viewport(ratio=.95)
            expect(destination).to_be_in_viewport(ratio=.95)
            assert page.evaluate("document.body.scrollWidth <= innerWidth")
            assert page.locator(".demo-control-panel").evaluate("e => e.scrollWidth <= e.clientWidth + 1")
            print("PASS layout", width, height, flush=True)

        menu.tap()
        page.get_by_label("Close menu").tap()
        sheet = page.locator(".sheet-toggle")
        sheet.tap()
        expect(sheet).to_have_attribute("aria-expanded", "true")
        sheet.tap()
        destination.tap()
        destination.fill("India Gate")
        suggestion = page.locator(".place-suggestions button").first
        expect(suggestion).to_be_in_viewport(timeout=15000)
        suggestion.tap()
        expect(page.get_by_text("All rides · 30s pickup · 30s ride")).to_be_visible()
        page.locator(".vehicle-choice").filter(has_text=title).tap()
        book = page.locator(".mobile-book-bar button")
        expect(book).to_be_in_viewport(ratio=.95, timeout=20000)
        expect(book).to_contain_text(title)
        assert book.bounding_box()["y"] > page.viewport_size["height"] - 90
        book.tap()
        pin = page.locator(".ride-code").inner_text()
        assigned = time.monotonic()
        pin_input = page.get_by_label("Pickup PIN", exact=True)
        expect(pin_input).to_be_in_viewport(timeout=40000)
        pickup_seconds = time.monotonic() - assigned
        pin_input.fill(pin)
        page.get_by_text("Start ride", exact=True).tap()
        page.locator(".ride-camera-toggle").wait_for()
        started = time.monotonic()
        page.get_by_text("Full route", exact=True).tap()
        page.get_by_text("Follow ride", exact=True).tap()
        approve = page.get_by_text("Approve test payment", exact=False)
        expect(approve).to_be_in_viewport(timeout=40000)
        ride_seconds = time.monotonic() - started
        approve.tap()
        page.get_by_text("Book another ride", exact=True).wait_for()
        browser.close()
        print(f"PASS {kind} checkout. Observed pickup {pickup_seconds:.1f}s, trip {ride_seconds:.1f}s")
        # UI observation includes network time. realtime-uat checks exact server timestamps.
        assert 24 < pickup_seconds < 40 and 24 < ride_seconds < 40


if __name__ == "__main__":
    run(sys.argv[1] if len(sys.argv) > 1 else "http://localhost:3000",
        sys.argv[2] if len(sys.argv) > 2 else "cab")
