"""Browser check for the city stream, polling fallback and dispatch comparison."""
import json
import sys
from urllib.parse import quote
from playwright.sync_api import expect, sync_playwright

base = sys.argv[1] if len(sys.argv)>1 else "http://localhost:3000"
with sync_playwright() as pw:
    browser = pw.chromium.launch()
    context = browser.new_context(viewport={"width": 1440, "height": 900})
    sample = dict(name="Connaught Place", point=[28.6328, 77.2197], city="Delhi")
    context.add_cookies([dict(name="x1_pickup", value=quote(json.dumps(sample)), url=base)])
    page = context.new_page()
    page.set_default_timeout(30000)
    # Fail just the first event stream. Automatic fallback should restore the feed.
    page.route("**/api/city?*stream=1", lambda route: route.abort(), times=1)
    page.goto(base, wait_until="domcontentloaded")
    page.locator(".city-pulse").click(timeout=60000)
    panel = page.locator(".city-console")
    expect(panel).to_contain_text("reserved · polling", timeout=15000)
    panel.get_by_text("Outlook", exact=True).click()
    expect(panel).to_contain_text("Mean absolute error", timeout=15000)
    expect(panel).to_contain_text("reserved · stream", timeout=45000)
    print("PASS stream failure, snapshot fallback, pickup accuracy and stream recovery", flush=True)
    page.get_by_label("Return to booking").click()
    destination = page.get_by_label("Destination", exact=True)
    destination.fill("India Gate")
    page.locator(".place-suggestions button").first.click()
    page.locator(".vehicle-choice").filter(has_text="X1 Cab").click()
    page.locator(".automatic-book").click()
    cancel = page.get_by_text("Cancel ride", exact=True)
    cancel.wait_for()
    try:
        page.locator("summary").filter(has_text="Why this driver?").click()
        rows = page.locator(".x1-options tbody tr")
        expect(rows.first).to_be_visible()
        expect(page.locator(".x1-options tr.winner")).to_have_count(1)
        expect(page.locator('path[stroke="#21dd96"]')).to_have_count(1)
        expect(page.locator('path[stroke="#56abff"]')).to_have_count(rows.count()-1)
        print("PASS inspector, table and candidate routes", rows.count(), flush=True)
    finally:
        with page.expect_response(lambda response: "/api/journeys" in response.url and
                                  '"action":"cancel"' in (response.request.post_data or "")) as cancelled:
            cancel.click()
        assert cancelled.value.ok
        browser.close()
