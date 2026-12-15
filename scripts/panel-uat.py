"""Exercise panel sizing and shared city recovery in Chromium."""
from playwright.sync_api import sync_playwright, expect
from urllib.parse import quote
import sys
import json

base = sys.argv[1] if len(sys.argv)>1 else "http://localhost:3000"
with sync_playwright() as pw:
    browser = pw.chromium.launch()
    sample = dict(name="Connaught Place", point=[28.6328,77.2197],city="Delhi")
    context = browser.new_context(has_touch=True,viewport={"width":1440,"height":900})
    context.add_cookies([dict(name="x1_pickup",value=quote(json.dumps(sample)),url=base)])
    page = context.new_page()
    page.set_default_timeout(15000)
    errors=[]
    page.on("pageerror",lambda e:errors.append(str(e)))
    page.goto(base,wait_until="domcontentloaded")
    field=page.get_by_label("Destination",exact=True)
    toggle=page.locator(".ride-panel-toggle")
    panel=page.locator("#ride-controls")
    field.fill("India Gate")
    field.blur()
    for width,height in [(1440,900),(768,1024),(844,390),(390,844),(320,568)]:
        page.set_viewport_size({"width":width,"height":height})
        page.wait_for_timeout(350)
        expect(toggle).to_be_in_viewport(ratio=.95)
        toggle.tap()
        expect(panel).to_be_hidden()
        expect(toggle).to_have_attribute("aria-expanded","false")
        expect(toggle).to_be_in_viewport(ratio=.95)
        assert page.evaluate("""()=>{
          const box=s=>document.querySelector(s).getBoundingClientRect();
          const map=box('.demo-map-panel'),body=box('.demo-body');
          return Math.abs(map.width-body.width)<2 && Math.abs(map.height-body.height)<2 && document.body.scrollWidth<=innerWidth;
        }"""),width
        toggle.tap()
        expect(panel).to_be_visible()
        expect(field).to_have_value("India Gate")
        print("PASS hide, full map, restore draft",width,height,flush=True)
    page.set_viewport_size({"width":1440,"height":900})
    page.locator(".city-pulse").click(timeout=80000)
    expect(page.locator(".city-console")).to_contain_text("Synchronized city",timeout=70000)
    # Drive the browser's visibility handler, then exercise a lost refresh.
    page.evaluate("""() => {
        Object.defineProperty(document,'hidden',{configurable:true,value:true});
        document.dispatchEvent(new Event('visibilitychange'));
    }""")
    page.route("**/api/city/world?*",lambda route:route.abort(),times=1)
    page.evaluate("""() => {
        delete document.hidden;
        document.dispatchEvent(new Event('visibilitychange'));
    }""")
    expect(page.locator(".city-console")).to_contain_text("Local playback",timeout=5000)
    expect(page.locator(".city-console")).to_contain_text("Synchronized city",timeout=30000)
    print("PASS visibility handler, missed checkpoint and recovery")
    assert not errors,errors[:2]
    print("PASS shared world in browser")
    browser.close()
