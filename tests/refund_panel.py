"""Exercise the owner refund panel offline with synthetic orders."""
from pathlib import Path
import os
from playwright.sync_api import sync_playwright


def test_refund_panel():
    page_source = (Path(__file__).resolve().parents[1] / "website/business-setup/index.html").read_text()
    css = page_source.split("<style>")[1].split("</style>")[0]
    render = page_source.split("for(const item of shop.returns||[]){")[1].split("for(const order of shop.pending)")[0]
    fixture = """<style>""" + css + """</style><section id="shopTools"><section id="shopReturns">
    <h4>Returns and refund requests</h4><ul id="returnList"></ul></section></section>
    <script>
    const $=id=>document.getElementById(id),slug='fixture',calls=[];
    function loadShop(...args){calls.push(args)}
    function show(status,pending=false){
      $('returnList').replaceChildren();
      const item={id:'a'.repeat(64),kind:'return',status:'approved',requestedAt:1796900000000,
        reviewedAt:1796901000000,restockedAt:1796902000000,queuedAt:1796903000000,
        lines:[{quantity:2,name:'Hydrating shampoo'}],amount:1000,total:2000,
        refundAttempt:2,refundStatus:status,retryRequestedAt:pending?1796905000000:null};
      {""" + render + """}
    </script>"""
    with sync_playwright() as engine:
        browser = engine.chromium.launch(executable_path=os.getenv("CHROMIUM_PATH"))
        page = browser.new_page()
        page.set_content(fixture)
        for width in (390, 768, 1280):
            page.set_viewport_size({"width": width, "height": 800})
            for status in ("failed", "cancelled"):
                page.evaluate("s=>show(s)", status)
                retry = page.get_by_text("Retry simulated refund")
                retry.click(timeout=2000)
                assert "£10.00" in page.locator(".refundPanel").inner_text()
                assert page.evaluate("document.documentElement.scrollWidth<=innerWidth")
                page.get_by_text("Go back").click()
                assert page.evaluate("calls.length") == 0
                if os.getenv("SCREENSHOT_DIR") and status == "failed":
                    page.screenshot(path=str(Path(os.environ["SCREENSHOT_DIR"]) / f"refund-{width}.png"))
                retry.click()
                page.get_by_text("Confirm retry").click()
                assert page.get_by_text("Confirm retry").is_disabled()
                assert page.evaluate("calls.splice(0)") == [["fixture", {
                    "action": "requestRefundRetry", "id": "a"*64, "attempt": 2}]]
            for args in (["confirmed", False], [None, False], ["failed", True]):
                page.evaluate("args=>show(...args)", args)
                assert page.locator(".refundPanel button").count() == 0
        browser.close()


if __name__ == "__main__":
    test_refund_panel()
