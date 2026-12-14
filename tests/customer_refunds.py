"""Offline customer receipt checks using synthetic payment statements."""
from pathlib import Path
import os
from playwright.sync_api import sync_playwright


def test_customer_refunds():
    shop = Path(__file__).resolve().parents[1] / "website/shop"
    source = (shop / "subscriber.mjs").read_text()
    render = source[source.index("function receiptCard"):source.index("lookup.onsubmit")]
    element = source[source.index("function element"):].split("\n}")[0] + "\n}"
    with sync_playwright() as engine:
        browser = engine.chromium.launch(executable_path=os.getenv("CHROMIUM_PATH"))
        page = browser.new_page()
        page.set_content('<main><div id="receipts"></div></main>')
        page.add_style_tag(path=shop / "shop.css")
        page.add_script_tag(content=element + "\n" + render + """
        const pounds=p=>'£'+(p/100).toFixed(2)
        window.print=()=>window.printed=document.querySelector('#shopPrint').textContent
        function show(mode){
          const at=1796900000000
          const entry={at,amountMinor:1000}
          const retry=mode==='retry'
          const payment={paid:2000,refunded:retry?0:1000,history:retry?[]:[entry]}
          if(mode==='duplicate')payment.history.push(entry)
          if(mode==='missing')payment.history=null
          if(mode==='wrong')entry.at++
          const order={id:'bc731e09'.repeat(8),createdAt:at-9500000,total:2000,status:'fulfilled',
            lines:[{name:'Hydrating shampoo',price:1000,quantity:2}],payment,
            returnCase:{kind:'return',amount:1000,status:'approved',requestedAt:at-7200000,
              reviewedAt:at-3600000,queuedAt:at-1800000,refundAt:at,refundAttempt:retry?2:3,
              refundStatus:retry?'cancelled':'confirmed',retryRequestedAt:retry?at+10000:null}}
          document.querySelector('#receipts').replaceChildren(receiptCard(order,'Willow Hair Studio','',1))
        }""")
        for width in (390, 768, 1280):
            page.set_viewport_size({"width": width, "height": 950})
            for mode in ("duplicate", "missing", "wrong", "retry", "matched"):
                page.evaluate("mode=>show(mode)", mode)
                expected = {"retry":"Retry awaiting verification", "matched":"Refund reconciled"}.get(
                    mode, "Awaiting statement match")
                assert page.locator(".refundProgress b").inner_text() == expected
                assert page.evaluate("document.documentElement.scrollWidth<=innerWidth")
            if os.getenv("SCREENSHOT_DIR"):
                page.screenshot(path=str(Path(os.environ["SCREENSHOT_DIR"]) / f"receipt-{width}.png"), full_page=True)
        page.get_by_text("Print receipt").click()
        assert "Refund reconciled" in page.evaluate("window.printed")
        with page.expect_download() as download:
            page.get_by_text("Download receipt").click()
        content = download.value.path().read_text()
        assert "Refund reconciled" in content and "Net paid £10.00" in content
        browser.close()


if __name__ == "__main__":
    test_customer_refunds()
