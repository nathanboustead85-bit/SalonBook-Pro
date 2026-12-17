"""Run offline with Playwright Chromium and WebKit. Set AXE_CORE to axe-core 4.10.3 axe.min.js."""
import os
from pathlib import Path
from urllib.parse import urlsplit
from playwright.sync_api import sync_playwright, expect

root = Path(__file__).resolve().parents[1] / "campaign/public"
out = Path(os.environ.get("SCREENSHOTS", "campaign-review"))
out.mkdir(exist_ok=True)
origin = "https://campaign.test"
insta = "https://www.instagram.com/boustio.uk/"
assets = {"/index.html", "/signature.css", "/overview.jpg", "/chart.jpg", "/share.jpg"}
sizes = [(320, 640), (360, 800), (390, 844), (412, 915), (740, 360),
         (768, 1024), (1024, 768), (1440, 900)]
axe = Path(os.environ["AXE_CORE"]).read_text()


def verify(browser, width, height):
    engine = browser.browser_type.name
    page = browser.new_page(viewport=dict(width=width, height=height),
                            is_mobile=width < 1100, has_touch=width < 1100,
                            service_workers="block")
    page.set_default_timeout(4000)
    social, errors = [], []
    page.on("pageerror", lambda error: errors.append(str(error)))

    def serve(route):
        request = route.request
        if request.url == insta and request.is_navigation_request():
            social.append(request.url)
            return route.fulfill(status=204)
        path = urlsplit(request.url).path
        if request.method != "GET" or request.url != origin + path:
            errors.append(request.url)
            return route.abort()
        if path == "/":
            path = "/index.html"
        if not (root / path[1:]).is_file():
            return route.fulfill(status=404, content_type="text/plain", body="Not found")
        assert path in assets
        return route.fulfill(path=root / path[1:])

    page.route("**/*", serve)
    page.goto(origin + "/")
    expect(page.locator("h1")).to_have_text("A booking platform with a difference.")
    for phrase in ["COMING SOON", "£24.99 per month", "Planned 30-day free trial.",
                   "Commission-free direct bookings.", "Freedom to choose your payment provider."]:
        expect(page.get_by_text(phrase, exact=True)).to_be_visible()
    assert page.evaluate("""() => document.documentElement.scrollWidth <= innerWidth &&
        [...document.images].every(i => i.complete && i.naturalWidth === +i.getAttribute('width')) &&
        [...document.querySelectorAll('a:not(.skip),img,h1,h2,h3,p')].every(e => {
          const r=e.getBoundingClientRect();
          return r.left>=-1 && r.right<=innerWidth+1 && e.scrollWidth<=e.clientWidth+1
        })"""), (engine, width)
    for key in ("og:image", "twitter:image"):
        assert page.locator(f'meta[property="{key}"],meta[name="{key}"]').get_attribute("content") == "https://boustio.co.uk/share.jpg"
    assert page.locator("link[rel=canonical]").get_attribute("href") == "https://boustio.co.uk/"
    page.screenshot(path=out / f"{engine}-{width}.png", full_page=True)
    if width in (320, 390, 768, 1440):
        page.evaluate(axe)
        violations = page.evaluate("""async () => (await axe.run(document, {
            runOnly:{type:'tag',values:['wcag2a','wcag2aa','wcag21a','wcag21aa','wcag22aa']}
        })).violations.map(v=>[v.id,v.nodes.map(n=>n.target)])""")
        assert not violations, (width, violations)
    if engine == "chromium":
        page.keyboard.press("Tab")
        expect(page.locator(".skip")).to_be_focused()
        page.keyboard.press("Enter")
        expect(page.locator("main")).to_be_focused()
    for target in ("preview", "pricing", "top"):
        page.locator(f'nav a[href="#{target}"]').click()
        expect(page.locator("#" + target)).to_be_in_viewport()
    links = page.locator(f'a[href="{insta}"]:visible')
    count = links.count()
    assert count == (2 if width <= 740 else 3)
    for link in links.all():
        assert link.get_attribute("rel") == "noreferrer"
        assert link.bounding_box()["height"] >= 44
        with page.expect_request(insta):
            link.click()
    assert len(social) == count and not errors, errors
    for path in ("/dashboard/", "/book/demo", "/shop/", "/api/catalogue", "/manage/", "/.git/config"):
        assert page.goto(origin + path).status == 404
    page.close()
    print(engine, width, "passed", flush=True)


with sync_playwright() as pw:
    for engine in (pw.chromium, pw.webkit):
        browser = engine.launch(executable_path=os.getenv("CHROMIUM") if engine == pw.chromium else None)
        for size in sizes:
            verify(browser, *size)
        browser.close()
