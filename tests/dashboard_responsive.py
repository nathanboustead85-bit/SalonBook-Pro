"""Run from the repository root with Python Playwright and Chromium. No network or emulator needed."""
import os
from pathlib import Path
from urllib.parse import urlparse
from playwright.sync_api import sync_playwright, expect

root = Path("website").resolve()
out = Path(os.getenv("SCREENSHOTS", "screenshots"))
out.mkdir(exist_ok=True)
origin = "https://boustio.co.uk"
errors = []


def serve(route):
    url = urlparse(route.request.url)
    if url.netloc != "boustio.co.uk" or route.request.method != "GET":
        errors.append(route.request.url)
        return route.abort()
    if url.path == "/api/catalogue":
        return route.fulfill(json={
            "business": {"slug": "demo-boustio", "acceptingBookings": False, "name": "Demo", "description": "Sample"},
            "services": [{"name": "Cut", "price": 20, "durationMinutes": 30, "id": "cut"}],
            "staff": [{"name": "Sam", "id": "sam", "serviceIds": ["cut"]}]})
    if url.path == "/api/availability":
        return route.fulfill(json={"slug": "demo-boustio", "previewOnly": True,
                                   "acceptingBookings": False, "slots": ["10:00"]})
    file = (root / url.path.lstrip("/")).resolve()
    if file.is_dir():
        file /= "index.html"
    assert root in file.parents and file.is_file(), file
    return route.fulfill(path=file, content_type="text/javascript" if file.suffix == ".mjs" else None)


def layout(page, width):
    problems = page.evaluate("""() => [...document.querySelectorAll('button,a,h1,h2,.card,.row,.schedule,nav,main,header,body')]
        .filter(e=>e.offsetWidth && (e.scrollWidth>e.clientWidth+2 ||
        (e.matches('button,h2') && e.scrollHeight>e.clientHeight+2) ||
        e.getBoundingClientRect().right>innerWidth+1))
        .map(e=>[e.tagName,e.className,e.textContent.slice(0,35)])""")
    assert not problems, (width, problems)
    assert page.evaluate("document.documentElement.scrollWidth <= innerWidth")
    assert page.evaluate("""() => [...document.querySelectorAll('button,a,input,select,progress')]
        .filter(e=>e.offsetWidth).every(e=>e.innerText.trim()||e.getAttribute('aria-label')||e.labels?.length)""")


with sync_playwright() as p:
    browser = p.chromium.launch(executable_path=os.getenv("CHROMIUM"))
    page = browser.new_page(locale="en-GB", timezone_id="Europe/London", service_workers="block")
    page.set_default_timeout(4000)
    page.route("**/*", serve)
    page.on("pageerror", lambda error: errors.append(str(error)))
    page.on("console", lambda msg: errors.append(msg.text) if msg.type == "error" else None)
    page.clock.set_fixed_time("2026-12-11T14:10:00Z")
    for width, height in [(1440, 1000), (1280, 820), (1200, 800), (1024, 820), (971, 880),
                          (768, 1024), (701, 930), (600, 850), (390, 844), (360, 740), (320, 640)]:
        page.set_viewport_size({"width": width, "height": height})
        page.goto(origin + "/dashboard/")
        expect(page.locator("#date")).to_have_text("Fri, 11 Dec 2026")
        layout(page, width)
        cards = page.locator("#metrics button:visible")
        assert cards.count() == (5 if width >= 1200 else 4)
        assert len({round(c.bounding_box()["y"]) for c in cards.all()}) == (2 if width <= 700 else 1)
        assert page.locator(".calendar").is_visible() == (width >= 1200)
        assert page.locator(".list").is_visible() == (width < 1200)
        assert page.locator(".upcoming").is_visible() == (700 < width < 1200)
        if width <= 700:
            create = page.locator(".create").bounding_box()
            assert create["y"] + create["height"] <= page.locator(".chart").bounding_box()["y"]
        if width in [390, 768, 1024, 1280, 1440]:
            page.screenshot(path=out / f"dashboard-{width}.png", full_page=True)
        page.keyboard.press("Tab")
        expect(page.locator(".skip")).to_be_focused()
        page.keyboard.press("Enter")
        expect(page.locator("main")).to_be_focused()
        page.get_by_role("button", name="Next day").click()
        expect(page.locator("#date")).to_have_text("Sat, 12 Dec 2026")
        page.locator("#date").click()
        if width <= 700:
            page.get_by_role("button", name="Open menu").click()
            page.locator("dialog [data-panel=Customers]").click()
        else:
            page.locator("#rail [data-panel=Customers]").click()
        expect(page.locator("#heading")).to_have_text("Customers")
        page.locator("dialog .visit").first.click()
        expect(page.locator("#heading")).to_have_text("Appointment details")
        page.keyboard.press("Escape")
        expect(page.locator("dialog")).to_be_hidden()
        if width > 700:
            expect(page.locator("#rail [data-panel=Customers]")).to_be_focused()
            page.locator(".search").click()
            page.locator("#query").fill("Maya")
            expect(page.locator("#results .visit")).to_have_count(1)
            page.keyboard.press("Escape")
        else:
            page.locator(".tabs [data-panel=Menu]").click()
            page.keyboard.press("Escape")
        if width >= 1200:
            page.locator("[data-view=Week]").click()
            page.locator("[data-shift='1']").click()
            page.locator("[data-view=Staff]").click()
            page.locator("#staff").select_option("Kody")
            expect(page.locator(".schedule strong")).to_have_count(1)
        if width in (390, 1024, 1280):
            for tool in ("Appointments", "Customers", "Employees", "Services", "Financials",
                         "Reports", "Loyalty", "Marketing", "Inventory", "Shop", "Import", "Settings"):
                if width <= 700:
                    page.locator(".tabs [data-panel=Menu]").click()
                nav = "dialog" if width <= 700 else "#rail"
                page.locator(f"{nav} [data-panel={tool}]").click()
                expect(page.locator("dialog")).to_be_visible()
                expect(page.locator("#close")).to_be_focused()
                if tool in ("Shop", "Import", "Loyalty", "Marketing", "Inventory"):
                    expect(page.locator("#details")).to_contain_text("isolated")
                page.locator("#close").click()
        page.locator("#period").select_option("14")
        expect(page.locator(".plot rect")).to_have_count(14)
        layout(page, width)
        if width in (390, 768, 1280):
            page.locator("a[href='/book/']:visible").first.click()
            expect(page.locator("#service")).to_be_enabled()
            page.select_option("#service", "cut")
            page.select_option("#staff", "sam")
            page.fill("#date", "2026-12-15")
            page.select_option("#time", "10:00")
            expect(page.locator("#summary")).to_contain_text("not a confirmed or reserved appointment")
            expect(page.locator(".disabled-action")).to_be_disabled()
            layout(page, width)
        print(width, "passed", flush=True)
    page.goto(origin + "/")
    page.locator("a[href='/dashboard/']").click()
    expect(page.locator("#metrics")).to_be_visible()
    assert not errors, errors
    browser.close()
