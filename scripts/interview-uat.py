"""Use Playwright Chromium to verify the deployed control room and interview tour."""
import sys
from playwright.sync_api import sync_playwright, expect

base = sys.argv[1] if len(sys.argv) > 1 else "http://localhost:3000"
with sync_playwright() as pw:
    browser = pw.chromium.launch()
    page = browser.new_page(viewport={"width": 375, "height": 667}, has_touch=True, is_mobile=True)
    page.set_default_timeout(20000)
    page.goto(base + "/engineering", wait_until="domcontentloaded", timeout=90000)
    expect(page.get_by_text("Measured · city API instance").or_(page.get_by_text("Measured · shared snapshots"))).to_be_visible(timeout=25000)
    assert page.evaluate("document.body.scrollWidth <= innerWidth")
    for name, outcome in [
        ("Disconnect driver", "Driver rejoined"),
        ("Duplicate payment", "1 charge recorded"),
        ("Delay GPS by 30s", "late fix rejected"),
        ("Disconnect passenger", "Reconnected from snapshot 12"),
        ("Redis outage", "Restored"),
        ("10,000 requests", "in-memory requests accepted"),
    ]:
        page.get_by_role("button", name=name).tap()
        expect(page.get_by_text(outcome)).to_be_visible(timeout=15000)
    print("PASS measured city feed panel and all six isolated exercises", flush=True)
    page.get_by_role("link", name="Watch X1 in action").tap()
    page.get_by_label("Pause", exact=True).tap()
    slider = page.get_by_label("Tour position")
    position = slider.input_value()
    page.wait_for_timeout(350)
    assert slider.input_value() == position
    steps = page.locator(".steps button")
    expect(steps).to_have_count(8)
    for index in range(8):
        steps.nth(index).tap()
        expect(steps.nth(index)).to_have_attribute("aria-current", "true")
        assert page.evaluate("document.body.scrollWidth <= innerWidth")
    expect(page.get_by_text("Event timeline · local replay")).to_be_visible()
    page.get_by_label("Restart", exact=True).tap()
    expect(page.get_by_label("Pause", exact=True)).to_be_visible()
    assert float(slider.input_value()) < 5
    print("PASS mobile tour navigation, eight stages, timeline, pause and restart")
    browser.close()
