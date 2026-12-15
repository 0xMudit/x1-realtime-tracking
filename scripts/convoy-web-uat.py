"""Two independent browser contexts, simulated GPS only."""
import sys
from playwright.sync_api import expect, sync_playwright

base = sys.argv[1] if len(sys.argv)>1 else "http://localhost:3476"
with sync_playwright() as pw:
    browser = pw.chromium.launch()
    lead = browser.new_page(viewport={"width":1366,"height":850},
        geolocation={"latitude":23.16,"longitude":79.94,"accuracy":6},permissions=["geolocation"])
    guest = browser.new_page(viewport={"width":360,"height":740}, is_mobile=True, has_touch=True)
    errors = []
    for p in (lead, guest):
        p.on("pageerror", lambda error:errors.append(type(error).__name__))
        p.set_default_timeout(25000)
    lead.goto(base+"/convoy",wait_until="domcontentloaded",timeout=60000)
    create = lead.get_by_role("button",name="Create convoy",exact=True)
    expect(create).to_be_in_viewport()
    assert not lead.locator("input:visible,select:visible").count()
    create.click()
    try:
        url = lead.get_by_label("Invitation link").input_value()
        assert url.startswith(base+"/convoy#")
        guest.goto(url,wait_until="domcontentloaded")
        guest.get_by_role("heading",name="Join a convoy.").wait_for()
        assert not guest.locator("input:visible,select:visible").count()
        expect(guest.get_by_role("button",name="Join convoy",exact=True)).to_be_in_viewport()
        guest.get_by_role("button",name="Join convoy",exact=True).tap()
        expect(guest.get_by_text("Viewer mode",exact=False)).to_be_visible(timeout=20000)
        assert not guest.get_by_role("button",name="Share my location").count()
        assert not guest.locator(".cv-dot").count()
        lead.get_by_role("button",name="Share my location").click()
        expect(guest.locator(".cv-dot")).to_have_count(1,timeout=30000)
        assert guest.evaluate("document.body.scrollWidth<=innerWidth")
        lead.get_by_role("button",name="Ask everyone to regroup").click()
        expect(guest.get_by_text("Regroup requested by the lead")).to_be_visible(timeout=18000)
        guest.reload(wait_until="domcontentloaded")
        expect(guest.locator(".cv-dot")).to_have_count(1,timeout=20000)
        lead.get_by_role("button",name="Stop sharing").click()
        expect(guest.locator(".cv-dot")).to_have_count(0,timeout=18000)
        print("PASS guest link, revocable opt-in GPS, regroup, refresh and 360px layout")
    finally:
        lead.on("dialog",lambda d:d.accept())
        lead.get_by_role("button",name="End convoy").click()
        expect(create).to_be_visible(timeout=18000)
    expect(guest.get_by_role("alert").filter(has_text="ended")).to_be_visible(timeout=18000)
    assert not errors,errors
    print("PASS ended room removed from both clients")
    browser.close()
