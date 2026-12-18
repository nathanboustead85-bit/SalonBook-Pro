"""Run from the repository root with Python Playwright and Chromium. No network or emulator needed."""
import os
from pathlib import Path
from urllib.parse import urlparse, parse_qs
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
    if url.path.startswith("/book/") and url.path != "/book/":
        return route.fulfill(path=root / "book" / "index.html")
    if url.path == "/api/catalogue":
        return route.fulfill(json={
            "business": {"slug": parse_qs(url.query)["slug"][0], "acceptingBookings": False, "name": "Demo", "description": "Sample"},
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
        .filter(e=>e.offsetWidth).every(e=>e.innerText.trim()||e.getAttribute('aria-label')||e.labels?.length)"""), page.evaluate("""() => [...document.querySelectorAll('button,a,input,select,progress')]
        .filter(e=>e.offsetWidth&&!e.innerText.trim()&&!e.getAttribute('aria-label')&&!e.labels?.length)
        .map(e=>[e.tagName,e.id])""")


def management(page, width):
    def panel(key):
        if width <= 700:
            page.locator(".tabs [data-panel=Menu]").click()
        nav = "dialog" if width <= 700 else "#rail"
        page.locator(f"{nav} [data-panel={key}]").click()

    def save():
        page.locator("form [type=submit]").click()

    def close():
        page.locator("#close").click()

    page.locator("#date").click()
    for key, name in [("Customers", "Jane & Jo"), ("Employees", "Chris"), ("Services", "Colour & cut")]:
        panel(key)
        page.locator(f"dialog [data-edit={key}].primary").click()
        page.fill("[name=name]", name)
        if key == "Employees":
            page.fill("[name=role]", "Colourist")
        if key == "Services":
            page.fill("[name=price]", "45.125")
            save()
            expect(page.locator("[role=alert]")).to_contain_text("GBP")
            page.fill("[name=price]", "45.25")
            page.fill("[name=duration]", "60")
        save()
        expect(page.locator("#details")).to_contain_text(name)
        if key == "Customers":
            page.locator("dialog [data-edit=Customers].primary").click()
            page.fill("[name=name]", " jane & jo ")
            save()
            expect(page.locator("[role=alert]")).to_contain_text("already")
        close()

    panel("Appointments")
    page.locator("dialog [data-edit=Appointments]").click()
    page.select_option("[name=customer]", label="Jane & Jo")
    page.select_option("[name=employee]", label="Chris")
    page.select_option("[name=serviceId]", label="Colour & cut · £45.25 · 60 min")
    page.select_option("[name=slot]", label="16:30")
    save()
    expect(page.locator("[role=alert]")).to_contain_text("17:00")
    page.select_option("[name=slot]", label="15:30")
    layout(page, width)
    page.screenshot(path=out / f"appointment-{width}.png")
    save()
    booked = page.locator("dialog .visit").filter(has_text="Jane & Jo")
    expect(booked).to_have_count(1)
    page.locator("dialog [data-edit=Appointments]").click()
    page.select_option("[name=customer]", label="Jane & Jo")
    page.select_option("[name=employee]", label="Kody")
    page.select_option("[name=serviceId]", index=1)
    page.select_option("[name=slot]", label="16:00")
    save()
    expect(page.locator("[role=alert]")).to_contain_text("already")
    page.select_option("[name=customer]", index=1)
    page.select_option("[name=employee]", label="Chris")
    save()
    expect(page.locator("[role=alert]")).to_contain_text("already")
    close()
    panel("Services")
    page.locator("dialog .row").filter(has_text="Colour & cut").get_by_text("Edit").click()
    page.fill("[name=price]", "60.00")
    save()
    close()
    page.get_by_role("button", name="Next day").click()
    page.get_by_role("button", name="Previous day").click()
    panel("Appointments")
    booked.click()
    expect(page.locator("#details")).to_contain_text("£45.25")
    page.get_by_text("Edit appointment", exact=True).click()
    page.fill("[name=date]", "2026-12-15")
    page.select_option("[name=employee]", label="Kody")
    page.select_option("[name=slot]", label="09:00")
    save()
    expect(page.locator("[role=alert]")).to_contain_text("already")
    close()
    panel("Appointments")
    expect(booked).to_contain_text("15:30")
    booked.click()
    page.get_by_text("Edit appointment", exact=True).click()
    page.fill("[name=date]", "2026-12-15")
    page.select_option("[name=slot]", label="16:00")
    save()
    expect(page.locator("#date")).to_have_text("Tue, 15 Dec 2026")
    expect(booked).to_contain_text("16:00")
    booked.click()
    page.get_by_text("Cancel appointment", exact=True).click()
    save()
    expect(booked).to_have_count(0)
    close()
    page.reload()
    panel("Customers")
    expect(page.locator("#details")).not_to_contain_text("Jane & Jo")
    close()


def reports_and_recovery(page, width):
    def panel(key):
        if width <= 700:
            page.locator(".tabs [data-panel=Menu]").click()
        nav = "dialog" if width <= 700 else "#rail"
        page.locator(f"{nav} [data-panel={key}]").click()

    panel("Financials")
    expect(page.locator("#earned")).to_have_text("£144.00")
    page.select_option("#treatment", label="Haircut")
    page.select_option("#employee", label="Kody")
    amount = page.locator("#earned").inner_text()
    assert amount != "£144.00"
    with page.expect_download() as downloaded:
        page.locator("#download").click()
    contents = downloaded.value.path().read_text()
    assert len(contents.splitlines()) == 2
    assert "Kody" not in contents and "Maya" not in contents
    assert "£" + contents.splitlines()[1].split(",")[4] == amount
    page.locator("#close").click()
    panel("Reports")
    page.select_option("#range", "30")
    expect(page.locator(".daily")).to_have_count(30)
    page.select_option("#range", "7")
    layout(page, width)
    page.mouse.move(0, 0)
    page.screenshot(path=out / f"reports-{width}.png")
    page.locator("#close").click()
    panel("Settings")
    page.locator("#sessionToggle").click()
    expect(page.locator("#sessionToggle")).to_have_text("Clear saved copy")
    page.locator("#close").click()
    panel("Customers")
    page.locator("dialog [data-edit=Customers].primary").click()
    page.fill("[name=name]", "Sample & Test")
    page.locator("form [type=submit]").click()
    page.locator("#close").click()
    panel("Appointments")
    page.locator("dialog [data-edit=Appointments]").click()
    page.select_option("[name=customer]", label="Sample & Test")
    page.select_option("[name=employee]", label="Kody")
    page.select_option("[name=serviceId]", index=1)
    page.select_option("[name=slot]", label="16:30")
    page.locator("form [type=submit]").click()
    page.reload()
    panel("Appointments")
    expect(page.locator("dialog .visit").filter(has_text="Sample & Test")).to_have_count(1)
    page.locator("#close").click()
    panel("Settings")
    page.locator("#sessionToggle").click()
    page.reload()
    panel("Customers")
    expect(page.locator("#details")).not_to_contain_text("Sample & Test")
    page.evaluate("sessionStorage.setItem('boustio.dashboard.practice.v1','{}')")
    page.reload()
    panel("Settings")
    expect(page.locator("dialog [role=alert]")).to_contain_text("could not be restored")
    page.locator("#sessionToggle").click()
    page.reload()
    expect(page.locator(".intro p")).to_contain_text("reset on reload")


def storefront(browser, width, height):
    page = browser.new_page(viewport={"width": width, "height": height}, locale="en-GB", service_workers="block")
    page.route("**/*", serve)
    page.on("pageerror", lambda error: errors.append(str(error)))
    page.on("console", lambda msg: errors.append(msg.text) if msg.type == "error" else None)
    page.set_default_timeout(5000)

    def panel(key):
        if width <= 700:
            page.locator(".tabs [data-panel=Menu]").click()
        nav = "dialog" if width <= 700 else "#rail"
        page.locator(f"{nav} [data-panel={key}]").click()

    kody = origin + "/shop/kody-blends/"
    salon = origin + "/shop/demo-boustio/"
    page.goto(origin + "/book/kody-blends/")
    page.locator("#businessShop").click()
    expect(page).to_have_url(kody)
    expect(page.locator("h1")).to_have_text("Kody Blends")
    expect(page.get_by_role("button", name="Add Finishing cream")).to_be_disabled()
    page.locator("#products button").first.click()
    expect(page.locator("#total")).to_have_text("£12.50")
    page.goto(salon)
    expect(page.locator("#count")).to_have_text("Basket (0)")
    expect(page.locator("body")).not_to_contain_text("Matte styling clay")
    page.locator("#products button").first.click()
    page.locator("#place").click()
    expect(page.locator("#orders")).to_contain_text("£18.50")
    expect(page.locator("#products")).to_contain_text("2 in stock")
    layout(page, width)
    page.screenshot(path=out / f"salon-shop-{width}.png", full_page=True)
    page.goto(kody + "?business=demo-boustio")
    expect(page.locator("#orders")).to_be_empty()
    expect(page.locator("#count")).to_have_text("Basket (1)")
    page.locator("[value=Delivery]").check()
    expect(page.locator("#total")).to_have_text("£16.00")
    layout(page, width)
    page.mouse.move(0, 0)
    page.screenshot(path=out / f"kody-shop-{width}.png", full_page=True)
    page.locator("#place").click()
    expect(page.locator("#orders")).to_contain_text("£16.00")
    page.goto(origin + "/dashboard/?business=demo-boustio")
    panel("Shop")
    expect(page.locator("#details")).not_to_contain_text("Hydrating shampoo")
    page.get_by_text("Mark ready", exact=True).click()
    page.get_by_text("Complete order", exact=True).click()
    expect(page.locator("#details")).to_contain_text("£16.00 including delivery")
    page.locator("#close").click()
    panel("Inventory")
    page.locator("[data-product='0']").click()
    page.fill("[name=offer]", "20")
    page.get_by_text("Save product", exact=True).click()
    expect(page.locator("[role=alert]")).to_contain_text("below")
    page.fill("[name=offer]", "10")
    page.select_option("[name=visible]", "hidden")
    page.get_by_text("Save product", exact=True).click()
    page.locator("#details a.primary").click()
    expect(page.locator("#products")).not_to_contain_text("Matte styling clay")
    expect(page.locator("#orders")).to_contain_text("£16.00")
    page.goto(salon)
    expect(page.locator("#orders")).to_contain_text("Placed")
    expect(page.locator("#products")).to_contain_text("2 in stock")
    assert page.evaluate("""async () => {
        const {business,openShop}=await import('/shop/catalogue.mjs')
        if (business('unknown') || business('__proto__')) return false
        const first=openShop('kody-blends'), second=openShop('demo-boustio')
        const a=first.read(), b=second.read()
        let blocked=0
        for (const attempt of [()=>first.adjust(a,0,1),()=>second.checkout(a,'Collection'),
          ()=>first.progress(a,1,'Cancelled'),()=>second.adjust(b,0,99)]) {
          try { attempt() } catch { blocked++ }
        }
        if(blocked!==4 || first.read().revision!==a.revision || second.read().revision!==b.revision)return false
        const basket=second.adjust(b,0,1)
        const placed=second.checkout(basket,'Collection')
        try {second.checkout(basket,'Collection');return false} catch {}
        if(placed.products[0].stock!==1 || placed.orders.length!==2)return false
        const cancelled=second.progress(placed,2,'Cancelled')
        try {second.progress(cancelled,2,'Cancelled');return false} catch {}
        if(cancelled.products[0].stock!==2 || first.read().revision!==a.revision)return false
        const key='boustio.practice.shop.v1.demo-boustio'
        sessionStorage.setItem(key,JSON.stringify(a))
        try {second.read();return false} catch {}
        return first.read().revision===a.revision
    }""")
    page.close()


def premium_controls(browser, width, height):
    page = browser.new_page(viewport={"width": width, "height": height})
    base = "http://127.0.0.1:5000"
    slug = "test-" + "b"*32
    product_requests=[]
    listed_preview=True
    actions = []
    billing_faults = []
    overheads = []
    statements_complete = True
    state = dict(synthetic=True, liveBillingEnabled=False, slug=slug, amountMinor=2499,
                 currency="GBP", state="trial", endsAt=1800000000000, cancelAtEnd=False,
                 invoiceStatus="failed", recoveryRequested=False, version="a"*64,
                 history=[dict(cycle=2, periodStart=1799000000000, at=1799000000000, amountMinor=2499, status="failed", reference="ab13ab13ab13"),
                          dict(cycle=1, periodStart=1796321600000, at=1796321700000, amountMinor=2499, status="paid", reference="ab12ab12ab12"),
                          dict(cycle=1, periodStart=1796321600000, at=1796321600000, amountMinor=2499, status="pending", reference="ab12ab12ab12")])
    state["history"][0].update(attemptCount=2,at=1799003600000)
    state["invoices"] = state["history"][:2]
    state["history"].insert(1,dict(state["history"][0],at=1799000000000,attemptCount=1))
    imports = []
    templates = []
    batches = []
    calendar_reads = []
    calendar_reply = dict(slug=slug, appointments=[], synthetic=True, acceptingBookings=False)
    delayed_undos = []
    history_faults, pending_history, undo_attempts = [], [], []

    def fixture(route):
        url = route.request.url
        if url == base + "/business-setup/":
            return route.fulfill(path=root / "business-setup" / "index.html")
        if url == "http://127.0.0.1:9099/identitytoolkit.googleapis.com/v1/accounts:signInWithPassword?key=demo-key":
            return route.fulfill(headers={"Access-Control-Allow-Origin": base,
                "Access-Control-Allow-Methods": "POST", "Access-Control-Allow-Headers": "content-type"},
                json={"idToken": "practice", "expiresIn": "3600"})
        if url.startswith(base + "/api/"):
            assert route.request.headers["authorization"] == "Bearer practice"
        if url == base + "/api/business-setup":
            return route.fulfill(json=dict(synthetic=True, acceptingBookings=False,
                setup=dict(name="Sample Cuts", slug=slug, details=dict(service="Cut", duration=30, hours=["09:00", "17:00"]))))
        if url.endswith("/api/business-setup?calendar=1"):
            calendar_reads.append(url)
            return route.fulfill(json=calendar_reply)
        if url == base + "/shop/thumbnail.mjs":
            return route.fulfill(path=root / "shop" / "thumbnail.mjs")
        if url in (base+"/api/business-shop",base+"/api/business-shop?slug="+slug):
            tin=dict(id="tin",name="Test tin",price=600,salePrice=450,stock=1,visible=True)
            revision=len(product_requests) if listed_preview else 0
            if revision:
                tin=product_requests[-1]["product"]
            if route.request.method=="POST":
                body=route.request.post_data_json
                assert body["slug"]==slug and body["action"]=="product"
                assert body["revision"]==revision and body["threshold"]==0
                expected=dict(tin,salePrice=425,description="")
                if revision==1:
                    del expected["salePrice"]
                assert body["product"]==expected
                product_requests.append(body)
                revision+=1
                if listed_preview:
                    tin=body["product"]
                # Private preview simulates a newer revision with the old price.
            return route.fulfill(json=dict(slug=slug, synthetic=True, acceptingOrders=False, owner=True,
                name="Sample Cuts",headerStyle="lagoon",collectionTitle="Salon favourites", recentOrders=[dict(id="b"*64,status="fulfilled",method="delivery",total=900,resolvedAt=1797000900000)], pending=[dict(id="c"*64,method="delivery",preparingAt=1797000300000,total=1200,lines=[dict(name="Practice shampoo",quantity=1)])], products=[dict(id="care", name="Practice shampoo", price=1200, stock=2, visible=True),
                    dict(id="oil", name="Test oil", price=900, stock=4, visible=True),
                    tin],
                comparison=dict(buckets=[dict(end=1797000000000-(11-i)*432000000,gross=n*2500,orders=n)
                                         for i,n in enumerate([0,1,0,1,2,0,1,0,1,1,0,2])],current=dict(orders=5,matched=5,gross=12500,refunds=1250,net=11250,profit=None),
                                previous=dict(orders=4,matched=4,gross=10000,refunds=0,net=10000,profit=4000)),
                analytics=dict(count=5,sales=12500,timed=4,minutes=38,rows=[
                    dict(name="Practice shampoo",sales=10000,profit=4500),dict(name="Test oil",sales=2500,profit=None)]),
                performance=[dict(name="Practice shampoo",sold=12,available=2,held=1,suggest=4,rate=80,slow=False),
                             dict(name="Test oil",sold=0,available=4,held=0,suggest=0,rate=0,slow=True)],
                thresholds=dict(p_oil=4,p_tin=0), reserved=dict(care=1),
                valuation=dict(available=7,reserved=1,availableCost=1000,reservedCost=500,missing=5),
                movements=[dict(at=1797000000000,reason="Damaged",changes=[dict(name="Practice shampoo",before=3,after=2,quantity=1)])],
                revision=revision, listed=listed_preview,
                report=dict(sales=0, units=0, fulfilled=0, pending=0, cancelled=0)))
        if url == base + "/api/manual-payments":
            body = route.request.post_data_json
            assert body["slug"] == slug
            action = body["action"]
            if action in ("depositPolicy","setDeposit"):
                if action == "setDeposit":
                    assert body["percent"] == 40
                    if body["version"] == 0:
                        assert body["rules"] == []
                    else:
                        assert body["version"] == 1
                        assert body["rules"] == [dict(scope="default",mode="fixed",value=1250),
                            dict(scope="returning",mode="percent",value=0),dict(scope="service:cut",mode="fixed",value=1500)]
                return route.fulfill(json=dict(slug=slug,synthetic=True,percent=body.get("percent",25),version=body.get("version",-1)+1,rules=body.get("rules",[]),services=[dict(id="cut",name="Haircut")]))
            if action in ("loyalty","redeem","setRewards"):
                if action == "setRewards":
                    assert body["revision"] == 0 and body["reward"] == 6 and body["vipAt"] == 12
                    return route.fulfill(json=dict(slug=slug,synthetic=True,reward=6,vipAt=12,revision=1,
                        members=[dict(id="e"*64,earned=10,redeemed=5,balance=5,vip=False,lastVisit="2026-12-10")],
                        history=[dict(member="e"*64,at=1797000000000,points=5)]))
                spent = 5 if action == "redeem" else 0
                if spent:
                    assert body["member"] == "e"*64 and body["version"] == 0 and len(body["key"]) == 36
                return route.fulfill(json=dict(slug=slug,synthetic=True,reward=5,vipAt=10,revision=0,
                    members=[dict(id="e"*64,earned=10,redeemed=spent,balance=10-spent,vip=True,lastVisit="2026-12-10"),
                        dict(id="d"*64,earned=3,redeemed=0,balance=3,vip=False,lastVisit="2026-12-05")],
                    history=[dict(member="e"*64,at=1797000000000,points=5)] if spent else []))
            if action in ("expense", "voidExpense"):
                if action == "expense":
                    assert body["amount"] == 1200 and body["input"] == 200
                    overheads.append(body)
                else:
                    assert body["reason"] == "incorrect" and body["key"] == overheads[0]["key"]
                    overheads.clear()
                return route.fulfill(json={**body, "synthetic": True, "verified": False})
            if action == "report":
                assert body["vat"] == "20"
                monthly = dict(month="2026-12", income=8150, cost=4440, expenses=1200 if overheads else 0,
                               input=200 if overheads else 0, output=1358, balance=1158 if overheads else 1358,
                               net=1352 if overheads else 2352)
                assert body["from"] == "2026-12-01" and body["to"] == "2026-12-13"
                return route.fulfill(json={**body, "synthetic": True, "verified": False, "currency": "GBP",
                    "customers":dict(visitors=3,firstTime=2,returning=1,unlinkedVisits=0,prior=2,retained=1,
                        retention=50,rebooked=2,rebooking=66.7,paying=2,averageLifetime=5075,unlinkedAmount=0),
                    "activity":dict(rows=[dict(name="Sam",total=4,cancelled=1,cancellationRate=25,
                        attended=1,missed=1,unknown=1,noShowRate=50,booked=120,available=480,utilisation=25)],
                        register=[dict(date="2026-12-09",start="10:00",staff="Sam",service="Cut",key="c"*64,version=0,outcome="unknown")]),
                    "services":[dict(name="=Cut",count=1,amount=2550,average=2550,cost=550,contribution=2000,prior=2520)],
                    "professionals":[dict(name="Sam",count=1,amount=2550,average=2550,cost=550,contribution=2000,prior=2520)],
                    "performance": dict(appointmentCount=1, orderCount=2, appointmentAverage=2550, orderAverage=2800, average=2717, appointmentShare=31.29, shopShare=68.71, shopMargin=20.71, netMargin=16.59 if overheads else 28.86),
                    "summary": monthly, "monthly": [monthly], "overheads": overheads,
                    "expenseCategories":[dict(category="Rent",count=1,amount=1200,share=100,prior=1000,change=200)] if overheads else [],
                    "comparison": {"from":"2026-11-18","to":"2026-11-30",
                        "previousPerformance":dict(appointmentCount=1,orderCount=1,appointmentAverage=2520,
                            orderAverage=4000,shopMargin=15.25,netMargin=None),
                        "changes":[dict(key="average",value=2717,prior=3260,difference=-543,percent=-16.7),
                                   dict(key="income",value=8150,prior=6520,difference=1630,percent=25),
                                   dict(key="appointments",value=2550,prior=2520,difference=30,percent=1.2),
                                   dict(key="sales",value=5600,prior=4000,difference=1600,percent=40),
                                   dict(key="profit",value=1160,prior=610,difference=550,percent=90.2),
                                   dict(key="expenses",value=monthly["expenses"],prior=1000 if overheads else 0,difference=200 if overheads else 0,percent=20 if overheads else None),
                                   dict(key="net",value=monthly["net"],prior=None,difference=None,percent=None)],
                        "trend":[{"from":f"2026-12-{i+1:02}","to":f"2026-12-{min(i+2,13):02}",
                                  "priorFrom":f"2026-11-{18+i}","priorTo":f"2026-11-{min(19+i,30)}",
                                  "sales":5600 if i==12 else 0,"prior":4000 if i==6 else 0}
                                 for i in range(0,13,2)]},
                    "combinedPayments":dict(status="review"),
                    "paymentComparison":dict(status="empty",changes=[],**{"from":"2026-11-01","to":"2026-11-30"}),
                    "appointmentPayments":dict(bookings=3,matched=2,review=1,feeChecks=[dict(date="2026-12-03",time="11:30",ref="fedcba9876543210")],deposit=3000,balance=5000,refunds=500,
                        exceptions=[dict(date="2026-12-02",time="09:30",ref="abcdef0123456789",reason="missing"),
                          dict(date="2026-12-03",time="11:30",ref="fedcba9876543210",reason="flagged",net=6200,refunds=500,outstanding=0)],
                        missing=1,depositRefunds=200,balanceRefunds=300,tipRefunds=100,netService=7500,netReceived=8200,tips=700,outstanding=5000,oldest=1797163200000) if statements_complete else dict(bookings=3,matched=0,review=0),
                    "settlements":dict(products=[dict(name="Care oil",refunds=500,revenue=1500,recovered=200,cost=600,profit=900,margin=60),
                          dict(name="Shampoo",refunds=0,revenue=3600,recovered=0,cost=None,profit=None,margin=None)],returns=dict(requested=4100,reconciled=500,restocked=1,unresolved=1,
                          details=[dict(ref="abcdef01",kind="return",amount=500,status="reconciled",requestedAt=1797000000000,
                            restockedAt=1797000600000,refundAt=1797000700000,lines=[dict(name="Care oil",quantity=1)]),
                            dict(ref="12345678",day="2026-12-01",kind="refund",status="cancelled",amount=3600,requestedAt=1797000000000,refundAt=1797000700000,lines=[dict(name="Shampoo",quantity=1)])]),details=[
                          dict(day="2026-12-02",ref="abcdef01",status="partially_refunded",gross=2000,refunds=500,fees=40,net=1460),
                          dict(day="2026-12-01",ref="12345678",status="paid",gross=3600,refunds=0,fees=74,net=3526)],
                        orders=2,matched=2,gross=5600,refunds=500,netSales=5100,fees=114,net=4986,oldest=1797163200000)
                        if statements_complete else dict(outstanding=[dict(status="refund_pending",count=1,orderValue=2000)],details=[
                          dict(day="2026-12-02",ref="abcdef01",status="refund_pending"),
                          dict(day="2026-12-01",ref="12345678",status="paid",gross=3600,refunds=0,fees=74,net=3526)],
                        orders=2,matched=1,gross=None,refunds=None,fees=None,net=None,oldest=None),
                    "appointments": 2550, "shopReceipts": 3600, "receipts": 6150, "sales": 5600,
                    "matched": 3600, "profit": 1160, "methods": {"cash": 2550, "square": 3600},
                    "unmatched": [{"day":"2026-12-13","ref":"c224ea1b","amount":2000}],
                    "items": [{"name":"=Oil","units":2,"sales":2000,"cost":840,"profit":1160,"missing":0},
                              {"name":"Care","units":3,"sales":3600,"cost":3600,"profit":0,"missing":0}],
                    "days": [{"day":"2026-12-13","sales":5600,"receipts":6150}]})
            sale = dict(source="a"*64, label="Order 4231abcd", kind="shop", amount=3600, version=0)
            if action == "record":
                assert body["amount"] == 3600 and body["method"] == "square" and body["version"] == 0
            if action == "void":
                assert body["reason"] == "wrong_method" and body["version"] == 1
            active = action == "record"
            total = 3600 if active else 0
            row = {**sale, "active": active, "version": 1 if active else 2, "method": "square",
                   "at": 1799000000000, "reason": "wrong_method"}
            return route.fulfill(json=dict(slug=slug, synthetic=True, verified=False, currency="GBP",
                owner=True, write=True, choices=[] if active else [sale,dict(source='b'*64,label='Visit',kind='appointment',amount=None,version=0)], total=total,
                rows=[] if action == "read" else [row], byKind=dict(appointment=0, shop=total),
                byMethod={"square": total} if active else {}))
        if url == base + "/business-setup/import.mjs":
            return route.fulfill(path=root / "business-setup" / "import.mjs")
        if url == base + "/api/smart-import":
            body = route.request.post_data_json
            assert body["slug"] == slug
            if body["action"] == "history":
                assert body["paged"] is True
                cursor = body.get("cursor")
                if cursor:
                    assert cursor == batches[49]["token"]
                if history_faults:
                    fault = history_faults.pop(0)
                    if fault in ("exhausted", "invalid-end"):
                        assert cursor
                        return route.fulfill(json=dict(slug=slug, synthetic=True, history=[],
                                                       nextCursor=None if fault == "exhausted" else cursor))
                    if fault == "hold":
                        pending_history.append(route)
                        return
                    if isinstance(fault,dict):
                        return route.fulfill(json=dict(slug=slug,synthetic=True,history=[batches[0],fault],nextCursor=None))
                    return route.fulfill(status=fault,json={"error":"Unavailable"})
                start = 50 if cursor else 0
                rows = batches[start:start+50]
                more = rows[-1]["token"] if len(batches)>start+50 else None
                return route.fulfill(json=dict(slug=slug, synthetic=True, history=rows, nextCursor=more))
            if body["action"] == "undo":
                undo_attempts.append(body["token"])
                if len(batches)==51 and body["token"] in (batches[1]["token"], batches[2]["token"]):
                    delayed_undos.append(route)
                    return
                if len(batches)==51:
                    assert body["token"] == batches[-1]["token"]
                    batches[-1].update(canUndo=False,undone=True,undoneAt=1799003600000)
                    return route.abort()
                assert body["token"] == "aaaaaaaa-0000-4000-8000-000000000001"
                batches[0].update(canUndo=False, undone=True, undoneAt=1799003600000)
                return route.fulfill(json=dict(slug=slug, synthetic=True, undone=True))
            if body["action"] in ("catalogPreview", "catalogApprove"):
                assert body["rows"] == [dict(service="Practice styling",duration="45",price="32.50",staff="Test Stylist")]
                approved = body["action"] == "catalogApprove"
                if "missing-profile" not in imports:
                    imports.append("missing-profile")
                    return route.fulfill(json=dict(slug=slug,synthetic=True,services=1,staff=0,
                                                  issues=[],token="bad-preview"))
                if approved and "changed-services" not in imports:
                    imports.append("changed-services")
                    return route.fulfill(json=dict(slug=slug,synthetic=True,services=0,staff=1,
                                                  issues=[],approved=True))
                if approved:
                    assert body["token"] == "aaaaaaaa-0000-4000-8000-000000000001"
                    batches.append(dict(token="aaaaaaaa-0000-4000-8000-000000000001",approvedAt=1799000000000,services=1,staff=1,canUndo=True,customers=0,appointments=0,undone=False,undoneAt=None))
                return route.fulfill(json=dict(slug=slug, synthetic=True, approved=approved, services=1, staff=1,
                                               issues=[],token="aaaaaaaa-0000-4000-8000-000000000001"))
            if body["action"] == "contacts":
                return route.fulfill(json=dict(slug=slug, synthetic=True,
                    contacts=[dict(name="Test Client",email="client@example.test")]))
            if body["action"] in ("appointmentChoices","saveMatches","loadMatches","deleteMatches"):
                entries=[]
                if body["action"]=="appointmentChoices":
                    assert set(body)=={"slug","action"}
                elif body["action"]=="saveMatches":
                    assert set(body)=={"slug","action","name","entries"}
                    assert len(body["entries"])==2 and all(len(e["source"])==64 for e in body["entries"])
                    assert all(x not in str(body) for x in ["Alex","Trim","client@example.test"])
                    templates.append(dict(id="sample",name=body["name"],entries=body["entries"]))
                else:
                    assert body["id"]=="sample"
                    if body["action"]=="deleteMatches":
                        templates.clear()
                    else:
                        entries=templates[0]["entries"]
                return route.fulfill(json=dict(slug=slug,synthetic=True,services=["Cut","Colour"],entries=entries,
                    templates=[dict(id=t["id"],name=t["name"]) for t in templates],
                    staff=[dict(name="Test professional",services=["Cut"]),dict(name="Other",services=["Colour"])]))
            if body["action"]=="appointmentDurations":
                assert set(body)=={"slug","action"}
                return route.fulfill(json=dict(slug=slug,synthetic=True,services=[dict(name="Cut",durationMinutes=45)]))
            if body["action"]=="checkAvailability":
                assert body["appointmentBatch"]==1 and len(body["rows"])==1
                blocked=body["rows"][0]["start"]=="11:15"
                return route.fulfill(json=dict(slug=slug,synthetic=True,
                    issues=[dict(row=2,issue="Appointment or break conflict")] if blocked else []))
            if "appointmentBatch" in body:
                index=body["appointmentBatch"]
                assert len(body["rows"])==[150,1][index]
                assert body["rows"][0]["email"]==f"visit{index*150}@example.test"
                if body["action"]=="recover":
                    attempts_by_batch.append(index)
                    visits=len(body["rows"])
                    customers=visits if len(attempts_by_batch)==1 else len({r["email"].strip().lower() for r in body["rows"]})
                    return route.fulfill(json=dict(slug=slug,synthetic=True,customers=customers,
                        appointments=visits,issues=[],approved=True))
                if body["action"]=="approve":
                    assert body["token"]==f"diary{index}"
                return route.fulfill(json=dict(slug=slug,synthetic=True,customers=len(body["rows"]),
                    appointments=len(body["rows"]),issues=[],token=f"diary{index}",approved=body["action"]=="approve"))
            if body.get("skipExact") and "stage" in body:
                assert body["stage"]==2 and body["action"]=="preview"
                assert [r["email"].lower() for r in body["rows"]]==["s0@example.test"]
                if "wrong-skip" not in imports:
                    imports.append("wrong-skip")
                    return route.fulfill(json=dict(synthetic=True,slug=slug,customers=0,appointments=0,issues=[],skipped=[3]))
                return route.fulfill(json=dict(synthetic=True,slug=slug,customers=0,appointments=0,issues=[],skipped=[2]))
            if body.get("skipExact"):
                assert body["action"]=="preview" and body["version"]==2
                if len(body["rows"])==1:
                    return route.fulfill(json=dict(synthetic=True,slug=slug,customers=0,appointments=0,issues=[],skipped=[2]))
                return route.fulfill(json=dict(synthetic=True,slug=slug,customers=1,appointments=0,issues=[],skipped=[3],token="checked"))
            if body.get("rows", [{}])[0].get("name") == "Conflict Test":
                assert body["action"] == "preview"
                return route.fulfill(json=dict(synthetic=True,slug=slug,customers=1,appointments=1,
                    issues=[dict(row=3,related=2,issue="Appointment or break conflict")]))
            if body.get("rows", [{}])[0].get("name") == "Stage Test":
                start = int(body["rows"][0]["email"].split("@")[0][1:])
                if start==250:
                    assert body["action"]=="recover"
                    if "scan-interrupted" not in imports:
                        imports.append("scan-interrupted")
                        return route.abort()
                    if "incomplete-scan" not in imports:
                        imports.append("incomplete-scan")
                        return route.fulfill(json=dict(synthetic=True,slug=slug))
                    imports.append("no-approval")
                    return route.fulfill(status=409,json={})
                assert start in (0, 500)
                assert [r["email"] for r in body["rows"]] == [f"s{i}@example.test" for i in range(start,min(501,start+250))]
                if body["action"] == "approve":
                    if start==500:
                        assert body["token"]=="stage500"
                        imports.append("last-save")
                        return route.abort()
                    assert body["token"] == "stage0"
                if start==500 and body["action"]=="recover" and "last-save" in imports:
                    invalid=[{},dict(customers=2),dict(customers=1,skipped=[2,2]),dict(customers=0,appointments=1)]
                    attempt=imports.count("invalid-receipt")
                    if attempt<len(invalid):
                        imports.append("invalid-receipt")
                        return route.fulfill(json=dict(synthetic=True,slug=slug,issues=[],approved=True,
                                                       **{"appointments":0,**invalid[attempt]}))
                imports.append("stage-" + body["action"])
                return route.fulfill(json=dict(synthetic=True,slug=slug,customers=len(body["rows"]),appointments=0,
                    issues=[],token=f"stage{start}",approved=body["action"] == "approve" or (body["action"]=="recover" and (start==0 or "last-save" in imports))))
            if body.get("rows", [{}])[0].get("preferredName") == "Sam":
                assert body["version"] == 2
                assert body["rows"][0] == dict(name="Sam Test",email="sam@example.test",date="",start="",
                    service="",staff="",phone="07700900042",preferredName="Sam",notes="Practice, note")
                if body["action"] == "approve":
                    assert body["token"] == "resume"
                    imports.append("saved")
                    return route.abort()
                return route.fulfill(json=dict(synthetic=True,slug=slug,customers=1,appointments=0,
                    issues=[],token="resume",expiresAt=1800000000000,approved="saved" in imports))
            assert body["rows"] == [dict(name="Test Client", email="client@example.test", date="2030-01-15",
                                         start="10:00", service="Cut", staff="Test professional")]
            imports.append(body["action"])
            if body["action"] == "approve":
                assert body["token"] == "test-preview"
            return route.fulfill(json=dict(synthetic=True, slug=slug, issues=[], customers=1, appointments=1,
                                           token="test-preview", approved=body["action"] == "approve"))
        if url == base + "/api/premium-billing":
            body = route.request.post_data_json
            action = body["action"]
            assert body["slug"] == slug
            fault = billing_faults.pop(0) if billing_faults else None
            if fault in ("conflict", "denied", "offline"):
                actions.append(action)
                if fault == "offline":
                    return route.abort()
                if fault == "conflict":
                    assert body["version"] != state["version"]
                return route.fulfill(status=409 if fault == "conflict" else 403, json={})
            if action != "overview":
                assert body["version"] == state["version"]
                state["version"] = f"{len(actions):064x}"
            actions.append(action)
            if action == "recover":
                state["recoveryRequested"] = True
            if action in ("cancel", "resume"):
                state["cancelAtEnd"] = action == "cancel"
            if fault == "lost":
                return route.abort()
            return route.fulfill(json=state)
        errors.append(url)
        return route.abort()

    page.route("**/*", fixture)
    page.goto(base + "/business-setup/")
    page.click("#login")
    status = page.locator("#calendarStatus")
    entries = page.locator("#calendar li")
    expect(status).to_have_text("0 test appointments")
    visit = dict(id="synthetic-visit",date="2030-02-28",start="09:00",end="09:30",
                 revision=0,staff="Test professional",service="Cut",status="confirmed")
    def refresh_visits(scope, rows, expected):
        calendar_reply.update(slug=scope,appointments=rows)
        page.click("#refreshCalendar")
        expect(status).to_have_text(expected)
        expect(entries).to_have_count(len(rows) if expected[0].isdigit() else 0)
    unavailable = "Appointments unavailable — refresh when connected"
    second = dict(visit,id="synthetic-second",start="10:00",end="10:30")
    refresh_visits(slug,[visit,second],"2 test appointments")
    refresh_visits("test-"+"a"*32,[visit],unavailable)
    refresh_visits(slug,[dict(visit,id=f"synthetic-{i}") for i in range(501)],unavailable)
    for extra in [dict(date="2030-02-29"),dict(status="other"),dict(revision=True),
                  dict(end="08:30"),dict(notes="unexpected"),dict(id=visit["id"])]:
        refresh_visits(slug,[visit,dict(second,**extra)],unavailable)
    refresh_visits(slug,[dict(visit,status="cancelled",revision=1),second],"2 test appointments")
    expect(entries.first).to_contain_text("cancelled")
    layout(page,width)
    page.locator("#calendar").screenshot(path=out / f"calendar-recovered-{width}.png")
    refresh_visits(slug,[],"0 test appointments")
    import io
    import zipfile
    values = [["Email", "Customer", "Date", "Time", "Treatment", "Staff"],
              ["client@example.test", "Test Client", "2030-01-15", "10:00", "Cut", "Test professional"]]
    import base64
    expect(page.locator("#stockAlert")).to_contain_text("Practice shampoo (2)")
    expect(page.locator("#stockAlert")).to_contain_text("Test oil (4)")
    expect(page.locator("#stockAlert")).not_to_contain_text("Test tin")
    expect(page.locator("#stockValue")).to_contain_text("Known cost subtotal £15.00")
    page.select_option("#orderFilter","ready")
    expect(page.locator("#orders li:visible")).to_have_count(0)
    page.select_option("#orderFilter","preparing")
    expect(page.locator("#orders li:visible")).to_have_count(1)
    page.click("#orderArchive summary")
    expect(page.locator("#pastOrders")).to_contain_text("Fulfilled")
    expect(page.locator("#orders")).to_contain_text("Preparing")
    expect(page.locator("#orders")).to_contain_text("Mark ready")
    expect(page.locator("#shopHeader")).to_have_value("lagoon")
    expect(page.locator("#collectionTitle")).to_have_value("Salon favourites")
    expect(page.locator("#collectionTitle")).to_have_attribute("maxlength","48")
    links=page.locator("#shopLinks")
    expect(links).to_be_visible()
    expect(page.locator("#linkAddress")).to_have_value(base+"/shop/"+slug)
    page.select_option("#linkTarget","care")
    preview_url=base+"/shop/"+slug+"#product=care"
    expect(page.locator("#openPreview")).to_have_attribute("href",preview_url)
    page.evaluate("Object.defineProperty(navigator,'clipboard',{value:{writeText:async t=>{window.copied=t}}})")
    page.click("#copyShop")
    expect(page.locator("#copyStatus")).to_have_text("Preview link copied.")
    assert page.evaluate("window.copied")==preview_url
    layout(page,width)
    assert page.locator("#linkAddress").evaluate("e=>e.scrollHeight<=e.clientHeight+1")
    links.screenshot(path=out / f"shop-links-{width}.png")
    page.locator("#welcomeForm").screenshot(path=out / f"owner-collection-{width}.png")
    page.locator("#shopProducts button").last.click()
    expect(page.locator("#productThreshold")).to_have_value("0")
    expect(page.locator("#productInfo")).to_have_value("")
    expect(page.locator("#productSale")).to_have_value("4.50")
    expect(page.locator("#saleHint")).to_contain_text("save £1.50")
    page.fill("#productSale","6")
    assert not page.locator("#productSale").evaluate("e=>e.checkValidity()")
    page.fill("#productSale","4.25")
    expect(page.locator("#saleHint")).to_contain_text("save £1.75")
    layout(page,width)
    page.locator("#productForm").screenshot(path=out / f"price-editor-{width}.png")
    page.click("#productForm button[type=reset]")
    expect(page.locator("#productSale")).to_have_value("")
    page.locator("#shopProducts button").last.click()
    page.fill("#productSale","4.25")
    page.click("#productForm button[type=submit]")
    expect(page.locator("#shopProducts")).to_contain_text("Sale £4.25")
    assert len(product_requests)==1
    page.locator("#shopProducts button").last.click()
    expect(page.locator("#productSale")).to_have_value("4.25")
    page.fill("#productSale","")
    page.click("#productForm button[type=submit]")
    expect(page.locator("#shopProducts")).not_to_contain_text("Sale £4.25")
    with page.expect_response("**/api/business-shop?slug=*"):
        page.click("#reloadOrders")
    page.locator("#shopProducts button").last.click()
    expect(page.locator("#productSale")).to_have_value("")
    expect(page.locator("#productPrice")).to_have_value("6.00")
    expect(page.locator("#saleHint")).to_contain_text("regular price")
    assert len(product_requests)==2
    page.click("#productForm button[type=reset]")
    page.click("#adjustPanel summary")
    page.select_option("#adjustItem", "care")
    page.select_option("#adjustReason", "Damaged")
    page.fill("#stockDelta", "-3")
    expect(page.locator("#saveStock")).to_be_disabled()
    page.fill("#stockDelta", "-1")
    expect(page.locator("#saveStock")).to_be_enabled()
    expect(page.locator("#stockCheck")).to_contain_text("2 → 1")
    page.click("#movementPanel summary")
    expect(page.locator("#stockHistory")).to_contain_text("3 → 2")
    layout(page, width)
    page.click("#stockTrends summary")
    for value in ["£125.00 gross sales","38 min (4 timed)","£45.00 gross profit","45.0% margin","Missing cost"]:
        expect(page.locator("#shopInsights")).to_contain_text(value)
    for value in ["£112.50 now","Change +£12.50","Unavailable now · £40.00 previously","5 of 5"]:
        expect(page.locator("#shopComparison")).to_contain_text(value)
    layout(page,width)
    expect(page.locator("#shopComparison")).to_contain_text("Change +£25.00 · +25%")
    expect(page.locator("#shopComparison")).not_to_contain_text("Infinity")
    expect(page.locator("#shopTrend meter")).to_have_count(12)
    expect(page.locator("#shopTrend")).to_contain_text("£50.00")
    page.locator("#shopTrend").screenshot(path=out / f"shop-trend-{width}.png")
    selector=page.get_by_label("Five-day trends")
    selector.select_option("orders")
    expect(page.locator("#shopTrend")).to_contain_text("2 orders")
    layout(page,width)
    selector.select_option("gross")
    with page.expect_download() as saved:
        page.get_by_text("Download Shop CSV",exact=True).click()
    shop_csv=saved.value.path().read_text()
    assert '"Gross sales",125,100,25,25' in shop_csv
    assert '"Refunds",12.5,0,12.5,""' in shop_csv
    assert '"Adjusted gross profit","Unavailable",40,"",""' in shop_csv
    assert shop_csv.count("Z\",")==12 and "@" not in shop_csv
    page.locator("#shopComparison").screenshot(path=out / f"shop-comparison-{width}.png")
    page.locator("#stockTrends").screenshot(path=out / f"shop-analytics-{width}.png")
    for value in ["Best seller","Sell-through 80%","Suggested restock · 4 units","No net sales"]:
        expect(page.locator("#stockRanks")).to_contain_text(value)
    layout(page,width)
    page.locator("#inventory").screenshot(path=out / f"inventory-{width}.png")
    page.click("#adjustPanel summary")
    page.click("#movementPanel summary")
    photo = page.locator("#productPhoto")
    expect(photo).to_be_visible()
    photo.set_input_files(dict(name="fake.png", mimeType="image/png", buffer=b"<svg/>"))
    expect(page.locator("#photoStatus")).to_contain_text("unchanged")
    for kind in ("jpeg", "png"):
        data = page.evaluate("""kind => {
            const c=document.createElement('canvas')
            c.width=48; c.height=24
            const ctx=c.getContext('2d')
            ctx.fillStyle='#00756e'; ctx.fillRect(0,0,48,24)
            return c.toDataURL('image/'+kind).split(',')[1]
        }""", kind)
        photo.set_input_files(dict(name="care."+kind, mimeType="image/"+kind, buffer=base64.b64decode(data)))
        expect(page.locator("#photoStatus")).to_have_text("Ready to save")
        assert page.locator("#photoPreview").evaluate("c => c.getContext('2d').getImageData(64,64,1,1).data[1]") in range(113,122)
        page.click("#removePhoto")
        expect(page.locator("#photoPreview")).to_be_hidden()
    page.click("#productForm button[type=reset]")
    logo=page.locator("#shopLogo")
    logo.set_input_files(dict(name="fake.png",mimeType="image/png",buffer=b"<svg/>"))
    expect(page.locator("#logoStatus")).to_contain_text("unchanged")
    expect(page.locator("#brandInitials")).to_have_text("SC")
    logo_png=page.evaluate("""() => {
        const c=document.createElement('canvas'); c.width=c.height=128
        const ctx=c.getContext('2d')
        ctx.fillStyle='#00685f'
        for(const [x,y] of [[64,36],[37,72],[91,72]]){
            ctx.beginPath();ctx.arc(x,y,18,0,2*Math.PI);ctx.fill()
        }
        return c.toDataURL().split(',')[1]
    }""")
    logo.set_input_files(dict(name="sample.png",mimeType="image/png",buffer=base64.b64decode(logo_png)))
    expect(page.locator("#logoStatus")).to_have_text("Logo ready to save.")
    expect(page.locator("#logoCanvas")).to_be_visible()
    page.fill("#welcomeText","Our salon favourites")
    expect(page.locator("#brandGreeting")).to_have_text("Our salon favourites")
    layout(page,width)
    page.locator("#welcomeForm").screenshot(path=out / f"logo-editor-{width}.png")
    page.click("#removeLogo")
    expect(page.locator("#brandInitials")).to_be_visible()
    expect(page.locator("#logoCanvas")).to_be_hidden()
    upload = page.locator("#smartFile")
    expect(upload).to_be_visible()
    def upload_file(name, data):
        upload.set_input_files({"name": name, "mimeType": "application/octet-stream", "buffer": data})
    upload_file("bad.csv", b"Name,Email\n=BAD,client@example.test")
    expect(page.locator("#smartStatus")).to_contain_text("Unsupported")
    upload_file("customers.csv", "\r\n".join(",".join(row) for row in values).encode())
    page.click("#smartPreview")
    expect(page.locator("#smartApprove")).to_be_visible()
    expect(page.locator("#smartRows")).to_contain_text("Test Client")
    assert imports == ["preview"]
    page.locator("#mapFields select").first.select_option("-1")
    expect(page.locator("#smartApprove")).to_be_hidden()
    def workbook(formula):
        data = io.BytesIO()
        with zipfile.ZipFile(data, "w", zipfile.ZIP_DEFLATED) as z:
            z.writestr("xl/workbook.xml", '<workbook><sheets><sheet name="Practice"/></sheets></workbook>')
            sheet = "<worksheet><sheetData>"
            for number, row in enumerate(values, 1):
                sheet += "<row>"
                for col, value in zip("ABCDEF", row):
                    sheet += f'<c r="{col}{number}" t="inlineStr"><is><t>{value}</t></is>{formula}</c>'
                sheet += "</row>"
            z.writestr("xl/worksheets/sheet1.xml", sheet + "</sheetData></worksheet>")
        return data.getvalue()
    upload_file("formula.xlsx", workbook("<f>1+2</f>"))
    expect(page.locator("#smartStatus")).to_contain_text("Unsupported")
    upload_file("practice.xlsx", workbook(""))
    page.click("#smartPreview")
    expect(page.locator("#smartApprove")).to_be_visible()
    layout(page, width)
    page.locator("#smart").screenshot(path=out / f"import-{width}.png")
    page.click("#smartApprove")
    expect(page.locator("#smartStatus")).to_contain_text("Imported")
    expect(page.locator("#migrationCount")).to_have_text("1 of 1 source row confirmed")
    expect(page.locator("#migrationStep")).to_contain_text("Import complete")
    assert imports == ["preview", "preview", "approve"]
    page.click("#smartContacts summary")
    expect(page.locator("#contactList")).to_contain_text("client@example.test")
    page.click("#smartContacts summary")
    expect(page.locator("#contactList")).to_be_empty()
    with page.expect_download() as customers:
        page.click("#templateFile")
    assert "Name,Email,Date,Start,Service,Staff" in customers.value.path().read_text()
    assert "Phone,Preferred name,Notes" in customers.value.path().read_text()
    for fmt, date in [("dmy","15/01/2030"),("mdy","01/15/2030"),("dmy","15 Jan 2030"),("mdy",'"January 15, 2030"')]:
        upload_file(fmt+".csv",("Customer,Email,Visit date,Appointment time,Treatment,Staff\nTest Client,client@example.test,"+date+",10:00 AM,Cut,Test professional").encode())
        expect(page.locator("#importDateOrder")).to_have_value("iso")
        page.click("#smartPreview")
        expect(page.locator("#smartStatus")).to_contain_text("Choose day first")
        expect(page.locator("#smartApprove")).to_be_hidden()
        page.select_option("#importDateOrder",fmt)
        page.click("#smartPreview")
        expect(page.locator("#smartApprove")).to_be_visible()
        expect(page.locator("#smartRows")).to_contain_text("2030-01-15 · 10:00")
        layout(page,width)
        if date=="15 Jan 2030":
            page.locator("#dateChoice").screenshot(path=out / f"written-dates-{width}.png")
        page.select_option("#importDateOrder","iso")
        expect(page.locator("#smartApprove")).to_be_hidden()
        expect(page.locator("#smartRows")).to_be_empty()
    upload_file("invalid-date.csv",b"Customer,Email,Date,Time,Treatment,Staff\nTest Client,client@example.test,2030-02-29,10:00,Cut,Test professional")
    page.click("#smartPreview")
    expect(page.locator("#smartStatus")).to_contain_text("Check date in record 1")
    extra = b'First name,Surname,Email,Phone,Nickname,Notes\nSam,Test,sam@example.test,+44 7700 900042,Sam,"Practice, note"'
    upload_file("unsafe.tsv", b"Name\tEmail\tUnused\nSam\tsam@example.test\t=BAD")
    expect(page.locator("#smartStatus")).to_contain_text("Unsupported")
    upload_file("extended.csv", extra)
    expect(page.locator("#smartPreview")).to_be_visible()
    upload_file("mixed.csv", b"Name;Email,Phone\nSam;sam@example.test,07700900042")
    expect(page.locator("#smartStatus")).to_contain_text("Unsupported")
    directory = b'First Name;Last Name;Email Address;Phone Number;Nickname;Notes;Reference ID\r\nSam;Test;sam@example.test;07700900042;Sam;"Practice, note";ignored'
    header=b"Name,Email,Date,Time,Service,Staff\n"
    upload_file("incomplete.csv",header+b",bad,2030-01-15,10:05,Cut,")
    page.click("#smartPreview")
    expect(page.locator("#checkList li")).to_have_count(4)
    expect(page.locator("#migrationStep")).to_contain_text("Corrections needed · 4")
    expect(page.locator("#smartApprove")).to_be_hidden()
    upload_file("clash.csv",header+b"Conflict Test,first@example.test,2030-01-15,10:00,Cut,Test professional\nOther Test,other@example.test,2030-01-15,10:15,Cut,Test professional")
    page.click("#smartPreview")
    expect(page.locator("#checkList")).to_contain_text("Record 2 · Reschedule the overlap with record 1")
    expect(page.locator("#smartApprove")).to_be_hidden()
    with page.expect_download() as corrections:
        page.click("#checkDownload")
    report=corrections.value.path().read_text()
    assert "overlap with record 1" in report and "example.test" not in report and "Conflict Test" not in report
    layout(page,width)
    page.locator("#readiness").screenshot(path=out / f"readiness-{width}.png")
    page.select_option("#importDateOrder","dmy")
    expect(page.locator("#readiness")).to_be_hidden()
    contact=b"Name,Email\nTest Client,client@example.test"
    upload_file("matches.csv",contact+b"\nTest Client,client@example.test")
    page.check("#skipExact")
    page.click("#smartPreview")
    expect(page.locator("#smartRows li[data-skipped]")).to_have_count(1)
    expect(page.locator("#smartApprove")).to_be_visible()
    layout(page,width)
    page.locator("#smart").screenshot(path=out / f"duplicates-{width}.png")
    page.uncheck("#skipExact")
    expect(page.locator("#smartApprove")).to_be_hidden()
    expect(page.locator("#smartRows")).to_be_empty()
    upload_file("existing.csv",contact)
    page.check("#skipExact")
    page.click("#smartPreview")
    expect(page.locator("#smartStatus")).to_contain_text("No changes to approve")
    expect(page.locator("#smartApprove")).to_be_hidden()
    upload_file("renamed.csv",header+b"Test Client,client@example.test,2030-01-15,10:00,Trim,Alex")
    page.click("#getMatches")
    services=page.locator("#matchFields [data-kind=service]")
    team=page.locator("#matchFields [data-kind=staff]")
    expect(services).to_have_value("")
    expect(team).to_have_value("")
    page.click("#smartPreview")
    expect(page.locator("#checkList")).to_contain_text("Choose both")
    services.select_option("Cut")
    team.select_option("Other")
    page.click("#smartPreview")
    expect(page.locator("#checkList")).to_contain_text("offers the matched service")
    team.select_option("Test professional")
    page.click("#smartPreview")
    expect(page.locator("#smartApprove")).to_be_visible()
    expect(page.locator("#smartRows")).to_contain_text("Cut · Test professional")
    layout(page,width)
    page.locator("#matchNames").screenshot(path=out / f"matching-{width}.png")
    page.click("#matchTemplates summary")
    page.fill("#matchTitle","Practice salon")
    page.click("#saveMatches")
    expect(page.locator("#matchMessage")).to_have_text("Template saved.")
    services.select_option("Colour")
    team.select_option("Other")
    page.click("#loadMatches")
    expect(page.locator("#matchMessage")).to_contain_text("2 of 2 matches applied")
    expect(services).to_have_value("Cut")
    expect(team).to_have_value("Test professional")
    layout(page,width)
    page.locator("#matchNames").screenshot(path=out / f"templates-{width}.png")
    page.once("dialog",lambda dialog: dialog.accept())
    page.click("#deleteMatches")
    expect(page.locator("#matchMessage")).to_have_text("Template deleted.")
    expect(page.locator("#smartApprove")).to_be_hidden()
    page.click("#smartClear")
    expect(page.locator("#matchFields")).to_be_empty()
    upload_file("salon.csv", b"Client_Full_Name,customerEmailAddress,Appointment Start Date,Appointment-Start-Time,Service Name,Team Member,Reference ID\nTest Client,client@example.test,2030-01-15,10:00,Cut,Test professional,private")
    expect(page.locator("#mappingHelp")).to_contain_text("6 of 7 columns mapped")
    page.click("#smartPreview")
    expect(page.locator("#smartRows")).to_contain_text("Test professional")
    expect(page.locator("#smartRows")).not_to_contain_text("private")
    upload_file("ambiguous.csv", b"Client name,Client email,Customer Email,Client first name\nTest Client,client@example.test,other@example.test,Test")
    expect(page.locator("#mappingHelp")).to_contain_text("Name, Email, First name")
    for key in ["name","email","first"]:
        expect(page.locator(f"#mapFields [data-field={key}]")).to_have_value("")
    page.click("#smartRecover")
    expect(page.locator("#smartStatus")).to_contain_text("Resolve")
    page.locator("#mapFields [data-field=name]").select_option("0")
    page.locator("#mapFields [data-field=first]").select_option("-1")
    page.locator("#mapFields [data-field=email]").select_option("1")
    expect(page.locator("#mappingHelp")).to_contain_text("2 of 4 columns mapped")
    layout(page,width)
    page.click("#smartClear")
    expect(page.locator("#mappingHelp")).to_be_hidden()
    upload_file("directory.csv", directory)
    expect(page.locator("#mapFields [data-field=phone]")).to_have_value("3")
    page.click("#smartClear")
    upload_file("directory.tsv", directory.replace(b";", b"\t"))
    page.click("#smartPreview")
    expect(page.locator("#smartRows")).to_contain_text("07700900042")
    page.click("#smartClear")
    upload_file("extended.csv", extra)
    page.click("#smartRecover")
    expect(page.locator("#smartStatus")).to_contain_text("Preview recovered")
    layout(page, width)
    page.locator("#smart").screenshot(path=out / f"recovery-{width}.png")
    page.click("#smartApprove")
    expect(page.locator("#smartStatus")).to_contain_text("unconfirmed")
    expect(page.locator("#migrationStep")).to_contain_text("Save unconfirmed")
    expect(page.locator("#migrationDownload")).to_be_hidden()
    expect(page.locator("#migrationBar")).to_have_attribute("value","0")
    page.click("#smartRecover")
    expect(page.locator("#smartStatus")).to_contain_text("Already imported")
    expect(page.locator("#migrationStep")).to_contain_text("Recovered approval")
    with page.expect_download() as recovered_report:
        page.click("#migrationDownload")
    assert "1,Recovered,1," in recovered_report.value.path().read_text()
    expect(page.locator("#migrationBar")).to_have_attribute("value","1")
    assert imports.count("saved") == 1
    staged = ("Name,Email\n" + "\n".join(f"Stage Test,s{i}@example.test" for i in range(501))).encode()
    upload_file("duplicate.csv", staged + b"\nStage Test,S0@example.test")
    page.click("#smartPreview")
    expect(page.locator("#smartStatus")).to_contain_text("duplicate emails")
    expect(page.locator("#smartApprove")).to_be_hidden()
    expect(page.locator("#issueList")).to_contain_text("Contact 502 · Duplicate email matches contact 1")
    phones = ("Name,Email,Phone\n" + "\n".join(f"Stage Test,s{i}@example.test," +
        ("07700 900012" if i == 0 else "7700900012" if i == 400 else "") for i in range(401)) +
        "\nStage Test,invalid,123\nStage Test,empty@example.test,()").encode()
    upload_file("phones.csv", phones)
    page.click("#smartRecover")
    expect(page.locator("#issueList")).to_contain_text("Contact 401 · Duplicate phone matches contact 1")
    expect(page.locator("#smartApprove")).to_be_hidden()
    with page.expect_download() as report:
        page.click("#issueDownload")
    assert report.value.path().read_text().splitlines() == [
        "Contact,Issue,First matching contact", "401,Duplicate phone,1",
        "402,Invalid test email,", "402,Invalid fictional phone,", "403,Invalid fictional phone,"]
    layout(page,width)
    page.locator("#smart").screenshot(path=out / f"contact-checks-{width}.png")
    crossed=("Name,Email,Phone\n"+"\n".join(
        f"Stage Test,s{i}@example.test,"+("07700900001" if i==0 else "07700900002" if i==250 else "")
        for i in range(500))+"\nStage Test,S0@example.test,+447700900002").encode()
    upload_file("crossed.csv",crossed)
    page.check("#stageExact")
    page.select_option("#stageNumber","2")
    page.click("#smartRecover")
    summary=page.locator("#issueSummary")
    expect(summary).to_contain_text("1 contact flagged · 3 issues")
    expect(summary).to_contain_text("Batches to review · 1, 2, 3")
    expect(summary).to_contain_text("Recovery paused")
    expect(page.locator("#issueList li").first).to_contain_text("Email matches contact 1 but phone matches contact 251")
    expect(page.locator("#smartApprove")).to_be_hidden()
    with page.expect_download() as report:
        page.click("#issueDownload")
    corrections=report.value.path().read_text()
    assert "501,Email matches contact 1 but phone matches contact 251," in corrections
    assert "@" not in corrections and "7700" not in corrections and "Stage Test" not in corrections
    layout(page,width)
    page.locator("#fileIssues").screenshot(path=out / f"identity-checks-{width}.png")
    page.click("#smartPreview")
    expect(summary).not_to_contain_text("Recovery paused")
    expect(page.locator("#smartApprove")).to_be_hidden()
    shared=staged.rsplit(b"\n",1)[0]+b"\nStage Test,S0@example.test"
    upload_file("shared.csv",shared)
    page.check("#stageExact")
    page.select_option("#stageNumber","2")
    page.click("#smartPreview")
    expect(page.locator("#migrationStep")).to_contain_text("Check the file",timeout=2500)
    expect(page.locator("#migrationBar")).to_have_attribute("value","0")
    expect(page.locator("#smartApprove")).to_be_hidden()
    for _ in range(2):
        page.click("#smartPreview")
        expect(page.locator("#smartStatus")).to_contain_text("No changes to approve")
        expect(page.locator("#migrationCount")).to_have_text("1 of 501 source rows confirmed")
    expect(page.locator("#migrationBatches li").last).to_contain_text("Already matched")
    expect(page.locator("#migrationTotals")).to_contain_text("Exact matches skipped 1")
    expect(page.locator("#smartApprove")).to_be_hidden()
    layout(page,width)
    page.locator("#smart").screenshot(path=out / f"cross-batch-{width}.png")
    page.uncheck("#stageExact")
    expect(page.locator("#migrationBar")).to_have_attribute("value","0")
    page.click("#smartPreview")
    expect(page.locator("#issueList")).to_contain_text("Contact 501 · Duplicate email matches contact 1")
    upload_file("conflicting.csv",shared.replace(b"Stage Test,S0",b"Other Person,S0"))
    page.check("#stageExact")
    page.click("#smartPreview")
    expect(page.locator("#issueList")).to_contain_text("Contact 501 · Duplicate email matches contact 1")
    upload_file("stages.csv", staged)
    expect(page.locator("#stageExact")).not_to_be_checked()
    expect(page.locator("#fileIssues")).to_be_hidden()
    expect(page.locator("#skipExact")).to_be_hidden()
    expect(page.locator("#stageNumber option")).to_have_count(3)
    page.click("#smartPreview")
    expect(page.locator("#smartRows li")).to_have_count(250)
    page.click("#smartApprove")
    expect(page.locator("#stageNumber")).to_have_value("1")
    expect(page.locator("#migrationCount")).to_have_text("250 of 501 source rows confirmed")
    expect(page.locator("#migrationBatches li[data-saved]")).to_have_count(1)
    page.locator("#migration").screenshot(path=out / f"migration-{width}.png")
    expect(page.locator("#smartApprove")).to_be_hidden()
    page.select_option("#stageNumber", "2")
    page.click("#smartPreview")
    expect(page.locator("#smartRows li")).to_have_count(1)
    expect(page.locator("#smartRows")).to_contain_text("s500@example.test")
    layout(page, width)
    page.locator("#smart").screenshot(path=out / f"staged-{width}.png")
    page.select_option("#stageNumber", "0")
    expect(page.locator("#smartApprove")).to_be_hidden()
    assert [x for x in imports if x.startswith("stage-")] == ["stage-preview","stage-approve","stage-preview"]
    for _ in range(2):
        page.select_option("#stageNumber", "0")
        page.click("#smartRecover")
        expect(page.locator("#smartStatus")).to_contain_text("already imported")
        expect(page.locator("#migrationCount")).to_have_text("250 of 501 source rows confirmed")
    page.select_option("#stageNumber","2")
    page.click("#smartPreview")
    page.click("#smartApprove")
    warning=page.locator("#migrationBatches li[data-uncertain]")
    expect(warning).to_contain_text("Save unconfirmed")
    expect(page.locator("#migrationCount")).to_have_text("250 of 501 source rows confirmed")
    page.select_option("#stageNumber","1")
    expect(warning).to_be_visible()
    layout(page,width)
    page.locator("#migration").screenshot(path=out / f"batch-recovery-{width}.png")
    before_jump=list(imports)
    warning.get_by_role("button",name="Review batch 3").press("Enter")
    expect(page.locator("#stageNumber")).to_have_value("2")
    expect(page.locator("#smartRecover")).to_be_focused()
    assert imports==before_jump
    for attempt in range(4):
        with page.expect_response("**/api/smart-import"):
            page.click("#smartRecover")
        expect(page.locator("#migrationStep")).to_contain_text("Recovery unconfirmed",timeout=2500)
        expect(warning).to_be_visible()
        expect(page.locator("#migrationCount")).to_have_text("250 of 501 source rows confirmed")
        assert imports.count("last-save")==1
    page.locator("#migration").screenshot(path=out/f"invalid-receipt-{width}.png")
    page.locator("#smartRecover").focus()
    page.keyboard.press("Enter")
    expect(warning).to_have_count(0)
    expect(page.locator("#migrationCount")).to_have_text("251 of 501 source rows confirmed")
    expect(page.locator("#stageNumber")).to_have_value("1")
    assert imports.count("last-save")==1
    page.locator("#mapFields select").first.select_option("-1")
    expect(page.locator("#migrationBar")).to_have_attribute("value","0")
    page.click("#smartClear")
    expect(page.locator("#migration")).to_be_hidden()
    expect(page.locator("#stageBox")).to_be_hidden()
    page.select_option("#smartType","appointments")
    from datetime import date, timedelta
    visits=["Name,Email,Date,Start,Service,Staff"]+[
        f"Test Client,visit{i}@example.test,{date(2030,1,1)+timedelta(days=i)},10:00,Cut,Alex" for i in range(151)]
    overnight=visits[:-1]+[visits[-1].replace("10:00","23:15")]
    upload_file("midnight.csv","\n".join(overnight).encode())
    expect(page.locator("#stageNumber option")).to_have_count(2)
    page.click("#smartPreview")
    expect(page.locator("#checkList")).to_contain_text("Record 151 · Choose a start time that finishes before midnight")
    expect(page.locator("#smartApprove")).to_be_hidden()
    page.locator("#checkList").screenshot(path=out/f"import-midnight-{width}.png")
    upload_file("overlap.csv",("\n".join(visits[:-1]+["Other Client,other@example.test,2030-01-01,10:30,Cut,Alex"])).encode())
    expect(page.locator("#stageNumber option")).to_have_count(2)
    page.click("#smartPreview")
    expect(page.locator("#checkList")).to_contain_text("Record 151 · Reschedule the staff overlap with record 1")
    expect(page.locator("#smartApprove")).to_be_hidden()
    conflict=visits[:-1]+["Different Client,VISIT0@example.test,2031-01-01,10:00,Cut,Alex"]
    upload_file("identity.csv","\n".join(conflict).encode())
    page.click("#smartPreview")
    expect(page.locator("#checkList")).to_contain_text("Record 151 · Check customer name against record 1")
    expect(page.locator("#smartApprove")).to_be_hidden()
    with page.expect_download() as correction_file:
        page.click("#checkDownload")
    correction_text=correction_file.value.path().read_text()
    assert '151,"Check customer name against record 1"' in correction_text
    assert "example.test" not in correction_text and "Different Client" not in correction_text
    layout(page,width)
    page.locator("#readiness").screenshot(path=out / f"import-identity-{width}.png")
    blocked_rows=visits[:-1]+[visits[-1].replace("10:00","11:15")]
    upload_file("busy.csv","\n".join(blocked_rows).encode())
    page.click("#smartPreview")
    expect(page.locator("#checkList")).to_contain_text("Record 151 · Check the diary, staff breaks and time off")
    expect(page.locator("#smartApprove")).to_be_hidden()
    layout(page,width)
    page.locator("#readiness").screenshot(path=out / f"import-availability-{width}.png")
    # A repeat visitor can create two appointments but only one new customer.
    attempts_by_batch=[]
    repeated=visits.copy()
    repeated[2]=repeated[2].replace("visit1@", "VISIT0@")
    upload_file("repeated.csv","\n".join(repeated).encode())
    expect(page.locator("#stageNumber option")).to_have_count(2)
    page.click("#resumeBatches")
    expect(page.locator("#smartStatus")).to_contain_text("Recovery interrupted",timeout=2500)
    expect(page.locator("#migrationCount")).to_have_text("0 of 151 source rows confirmed")
    expect(page.locator("#smartApprove")).to_be_hidden()
    assert attempts_by_batch==[0]
    page.click("#resumeBatches")
    expect(page.locator("#migrationCount")).to_have_text("151 of 151 source rows confirmed")
    assert attempts_by_batch==[0,0,1]
    with page.expect_download() as repeat_report:
        page.click("#migrationDownload")
    assert "Total,All rows accounted for,151,150,151,0,0,0" in repeat_report.value.path().read_text()
    page.locator("#migration").screenshot(path=out / f"repeat-recovery-{width}.png")
    upload_file("appointments.csv","\n".join(visits).encode())
    page.click("#smartPreview")
    expect(page.locator("#smartRows li")).to_have_count(150)
    page.click("#smartApprove")
    expect(page.locator("#migrationCount")).to_have_text("150 of 151 source rows confirmed")
    expect(page.locator("#migrationOutcome")).to_have_text("Partial progress · 1 remaining")
    page.click("#smartPreview")
    expect(page.locator("#smartRows")).to_have_attribute("start","151")
    expect(page.locator("#smartRows li")).to_have_count(1)
    layout(page,width)
    page.locator("#smart").screenshot(path=out / f"appointment-batches-{width}.png")
    page.click("#smartApprove")
    expect(page.locator("#migrationOutcome")).to_have_text("All rows accounted for · 0 remaining")
    with page.expect_download() as completed_report:
        page.click("#migrationDownload")
    completed=completed_report.value.path().read_text()
    assert "Total,All rows accounted for,151,151,151,0,0,0" in completed
    assert "example.test" not in completed and "Test Client" not in completed and "diary0" not in completed
    layout(page,width)
    page.locator("#migration").screenshot(path=out / f"import-completion-{width}.png")
    page.select_option("#smartType", "catalogue")
    expect(page.locator("#migrationDownload")).to_be_hidden()
    with page.expect_download() as template:
        page.click("#templateFile")
    upload_file("sterling.csv", "Service;Duration;Price;Staff\r\nPractice styling;45 mins;£32.50;Test Stylist".encode())
    page.click("#smartPreview")
    expect(page.locator("#smartStatus")).to_contain_text("Check mappings",timeout=2500)
    expect(page.locator("#smartApprove")).to_be_hidden()
    page.click("#smartPreview")
    expect(page.locator("#smartRows")).to_contain_text("£32.50")
    layout(page,width)
    page.locator("#smart").screenshot(path=out / f"sterling-{width}.png")
    upload_file("catalogue.csv", template.value.path().read_bytes())
    page.click("#smartPreview")
    expect(page.locator("#smartRows")).to_contain_text("£32.50")
    page.click("#smartApprove")
    expect(page.locator("#smartStatus")).to_contain_text("Import unconfirmed")
    expect(page.locator("#smartApprove")).to_be_visible()
    page.click("#smartApprove")
    expect(page.locator("#smartStatus")).to_contain_text("Imported")
    page.click("#smartHistory summary")
    expect(page.locator("#historyList button")).to_be_disabled()
    layout(page, width)
    page.locator("#smart").screenshot(path=out / f"history-{width}.png")
    page.check("#historyList input")
    expect(page.locator("#historyList strong")).to_contain_text("services · 1 / staff profiles · 1")
    expect(page.locator("#historyTotals")).to_contain_text("1 still approved")
    page.uncheck("#historyList input")
    expect(page.locator("#historyList button")).to_be_disabled()
    expect(page.locator("#historyList strong")).to_be_hidden()
    page.check("#historyList input")
    layout(page,width)
    page.locator("#smartHistory").screenshot(path=out / f"undo-review-{width}.png")
    page.click("#historyList button")
    expect(page.locator("#historyList")).to_contain_text("Undone")
    expect(page.locator("#historyList button")).to_have_count(0)
    expect(page.locator("#historyTotals")).to_contain_text("0 still approved · 1 undone")
    with page.expect_download() as audit:
        page.click("#historyExport")
    audit_csv=audit.value.path().read_text()
    assert '"Undone",' in audit_csv and audit_csv.count('Z"')==2 and audit_csv.endswith(',0,0,1,1')
    assert "aaaaaaaa-0000-4000-8000-000000000001" not in audit_csv and "@" not in audit_csv
    page.locator("#smartHistory").screenshot(path=out / f"import-audit-{width}.png")
    page.click("#smartHistory summary")
    expect(page.locator("#historyList")).to_be_empty()
    batches.extend(dict(token=f"{i:08d}-0000-4000-8000-000000000000",approvedAt=1799000000000-i,
                        customers=i,appointments=0,canUndo=True,services=0,staff=0,undone=False,undoneAt=None) for i in range(1,51))
    page.click("#smartHistory summary")
    expect(page.locator("#historyNewer")).to_be_disabled()
    expect(page.locator("#historyList li")).to_have_count(50)
    page.locator("#historyList input").first.check()
    page.click("#historyOlder")
    expect(page.locator("#historyPage")).to_have_text("Page 2")
    expect(page.locator("#historyOlder")).to_be_disabled()
    expect(page.locator("#historyList li")).to_have_count(1)
    expect(page.locator("#historyList")).to_contain_text("Customers 50")
    expect(page.locator("#historyList button")).to_be_disabled()
    with page.expect_download() as older:
        page.click("#historyExport")
    csv = older.value.path().read_text()
    assert len(csv.splitlines())==2 and csv.endswith(",50,0,0,0")
    layout(page,width)
    page.locator("#smartHistory").screenshot(path=out / f"import-pages-{width}.png")
    page.click("#historyNewer")
    expect(page.locator("#historyPage")).to_have_text("Page 1")
    expect(page.locator("#historyList input").first).not_to_be_checked()
    page.click("#smartHistory summary")
    expect(page.locator("#historyPages")).to_be_hidden()
    history_faults.append("hold")
    page.click("#smartHistory summary")
    expect(page.locator("#historyStatus")).to_contain_text("Loading")
    page.click("#smartHistory summary")
    expect(page.locator("#historyStatus")).to_be_empty()
    page.click("#smartHistory summary")
    expect(page.locator("#historyPage")).to_have_text("Page 1")
    pending_history.pop().fulfill(status=409,json={"error":"Unavailable"})
    history_faults.append(503)
    page.click("#historyOlder")
    expect(page.locator("#historyRetry")).to_have_text("Retry this page")
    expect(page.locator("#historyList")).to_be_empty()
    expect(page.locator("#historyExport")).to_be_hidden()
    layout(page,width)
    page.locator("#smartHistory").screenshot(path=out / f"import-retry-{width}.png")
    page.click("#historyRetry")
    expect(page.locator("#historyPage")).to_have_text("Page 2")
    page.click("#smartContacts summary")
    expect(page.locator("#contactList")).to_contain_text("client@example.test")
    before_undo = len(calendar_reads)
    page.check("#historyList input")
    page.click("#historyList button")
    expect(page.locator("#historyRetry")).to_have_text("Check batch status")
    expect(page.locator("#contactList")).to_be_empty()
    expect(page.locator("#calendarStatus")).to_have_text("0 test appointments")
    assert len(calendar_reads) == before_undo + 1
    layout(page,width)
    page.locator("#smartHistory").screenshot(path=out / f"undo-unconfirmed-{width}.png")
    page.click("#historyRetry")
    expect(page.locator("#historyList")).to_contain_text("Undone")
    assert undo_attempts == ["aaaaaaaa-0000-4000-8000-000000000001",batches[-1]["token"]]
    page.click("#historyNewer")
    expect(page.locator("#historyPage")).to_have_text("Page 1")
    history_faults.extend(["invalid-end", "exhausted"])
    page.click("#historyOlder")
    expect(page.locator("#historyRetry")).to_have_text("Retry this page")
    page.click("#historyRetry")
    expect(page.locator("#historyRetry")).to_have_text("Show latest batches")
    expect(page.locator("#historyStatus")).to_contain_text("No older batches remain")
    expect(page.locator("#historyList")).to_be_empty()
    expect(page.locator("#historyExport")).to_be_hidden()
    expect(page.locator("#historyOlder")).to_be_hidden()
    page.locator("#smartHistory").screenshot(path=out / f"history-exhausted-{width}.png")
    page.click("#historyRetry")
    expect(page.locator("#historyPage")).to_have_text("Page 1")
    expect(page.locator("#historyList li")).to_have_count(50)
    assert len(undo_attempts) == 2 and not history_faults
    history_faults.append(409)
    page.click("#historyOlder")
    expect(page.locator("#historyRetry")).to_have_text("Show latest batches")
    page.click("#historyRetry")
    expect(page.locator("#historyPage")).to_have_text("Page 1")
    page.click("#smartHistory summary")
    expect(page.locator("#historyRetry")).to_be_hidden()
    # A damaged second row must also suppress controls for the valid first row.
    if width == 390:
        for patch in (dict(customers="=1+1"),dict(token=batches[0]["token"]),dict(undone=True),
                      dict(canUndo="yes"),dict(approvedAt=1800000000000),dict(email="private"),
                      dict(customers=401),dict(services=1),dict(token="invalid")):
            history_faults.append({**batches[1],**patch})
            page.click("#smartHistory summary")
            expect(page.locator("#historyRetry")).to_be_visible()
            expect(page.locator("#historyList")).to_be_empty()
            expect(page.locator("#historyExport")).to_be_hidden()
            page.click("#smartHistory summary")
            expect(page.locator("#historyRetry")).to_be_hidden()
    # Closing the history panel cannot cancel a write already sent.
    for index in (1,2):
        page.click("#smartContacts summary")
        expect(page.locator("#contactList")).to_contain_text("client@example.test")
        page.click("#smartHistory summary")
        row = page.locator("#historyList li").nth(index)
        row.locator("input").check()
        row.locator("button").click()
        expect(page.locator("#historyStatus")).to_contain_text("Checking dependencies")
        page.click("#smartHistory summary")
        expect(page.locator("#historyStatus")).to_be_empty()
        before_close_reply = len(calendar_reads)
        batches[index].update(canUndo=False,undone=True,undoneAt=1799003600000)
        with page.expect_request("**/api/business-setup?calendar=1",timeout=5000):
            if index == 1:
                delayed_undos.pop().fulfill(json=dict(slug=slug,synthetic=True,undone=True))
            else:
                delayed_undos.pop().abort()
        expect(page.locator("#contactList")).to_be_empty()
        expect(page.locator("#calendarStatus")).to_have_text("0 test appointments")
        expect(page.locator("#historyList")).to_be_empty()
        expect(page.locator("#historyRetry")).to_be_hidden()
        assert len(calendar_reads) == before_close_reply + 1
        assert len(undo_attempts) == 2 + index
    layout(page,width)
    page.locator("#smartHistory").screenshot(path=out / f"history-closed-{width}.png")
    del batches[1:]
    page.click("#billOpen")
    expect(page.locator("#billHistory")).to_contain_text("£24.99 · failed")
    layout(page, width)
    expect(page.locator("#billHistory li")).to_have_count(2)
    expect(page.locator("#billHistory li").first).to_contain_text("Cycle 2")
    page.locator("#billHistory summary").first.click()
    current=page.locator("#billHistory li").first
    expect(current.locator("p")).to_have_count(2)
    expect(current.locator("p").first).to_contain_text("Attempt 2 · failed",timeout=2000)
    expect(current.locator("p").last).to_contain_text("Attempt 1 · failed")
    assert current.inner_text().count("£24.99")==1
    expect(page.locator("#billHistory li").last).not_to_contain_text("Attempt")
    layout(page,width)
    page.locator("#premium").screenshot(path=out/f"premium-retries-{width}.png")
    page.locator("#billHistory summary").last.click()
    expect(page.locator("#billHistory details").last).to_contain_text("pending")
    expect(page.locator("#billHistory details").last).to_contain_text("paid")
    layout(page, width)
    page.locator("#premium").screenshot(path=out / f"premium-{width}.png")
    page.click("#billRecover")
    expect(page.locator("#billHelp")).to_contain_text("Review requested")
    page.click("#billChange")
    page.click("#billNo")
    assert actions == ["overview", "recover"]
    page.click("#billChange")
    layout(page, width)
    page.click("#billYes")
    expect(page.locator("#billState")).to_have_text("Ending soon")
    page.click("#billChange")
    expect(page.locator("#billState")).to_have_text("Free trial")
    assert actions == ["overview", "recover", "cancel", "resume"]
    # Lost reply after the write. Only a read may follow it.
    billing_faults.append("lost")
    page.click("#billChange")
    page.click("#billYes")
    expect(page.locator("#billState")).to_be_visible()
    expect(page.locator("#billState")).to_have_text("Ending soon")
    expect(page.locator("#billingMessage")).to_contain_text("Latest subscription")
    assert actions[4:] == ["cancel","overview"]
    # Another owner session resumed before this stale undo arrived.
    state.update(cancelAtEnd=False,version="f"*64)
    billing_faults.append("conflict")
    page.click("#billChange")
    expect(page.locator("#billState")).to_have_text("Free trial")
    expect(page.locator("#billingMessage")).to_contain_text("changed elsewhere")
    assert actions[6:] == ["resume","overview"]
    layout(page,width)
    page.locator("#premium").screenshot(path=out/f"premium-recovery-{width}.png")
    for failures, expected in [(["offline","offline"],["cancel","overview"]),(["denied"],["cancel"])]:
        start=len(actions)
        billing_faults.extend(failures)
        page.click("#billChange")
        page.click("#billYes")
        expect(page.locator("#billingMessage")).to_contain_text("unconfirmed")
        expect(page.locator("#billingBody")).to_be_hidden()
        assert actions[start:] == expected
        page.click("#billOpen")
        expect(page.locator("#billChange")).to_be_visible()
    page.click("#loadDeposit")
    expect(page.locator("#depositPercent")).to_have_value("25")
    expect(page.locator("#depositExample")).to_contain_text("£16.25 deposit · £48.75 remaining")
    layout(page,width)
    page.locator("#depositSettings").screenshot(path=out / f"deposits-{width}.png")
    page.fill("#depositPercent","101")
    expect(page.locator("#depositExample")).to_contain_text("whole percentage")
    page.fill("#depositPercent","40")
    page.click("#depositForm button")
    expect(page.locator("#depositStatus")).to_contain_text("Saved · 40%")
    expect(page.locator("#depositExample")).to_contain_text("£26.00 deposit · £39.00 remaining")
    page.select_option("#defaultMode","fixed")
    page.fill("#depositPercent","12.50")
    for scope,mode,value in [("returning","percent","0"),("service:cut","fixed","15")]:
        row = page.locator(f'#rateOverrides [data-scope="{scope}"]')
        row.locator("select").select_option(mode)
        row.locator("input").fill(value)
    page.click("#depositForm button")
    expect(page.locator("#depositStatus")).to_contain_text("Deposit rules saved")
    expect(page.locator("#depositExample")).to_contain_text("£12.50 deposit · £52.50 remaining")
    layout(page,width)
    page.locator("#depositSettings").screenshot(path=out / f"deposit-rules-{width}.png")
    page.click("#rewardOpen")
    expect(page.locator("#rewardStatus")).to_contain_text("2 members · 1 VIP")
    expect(page.locator("#rewardBody")).to_contain_text("2 more points")
    rewards = page.locator("#rewardBody")
    rewards.get_by_text("Redeem practice reward").click()
    rewards.get_by_text("Cancel", exact=True).click()
    expect(rewards).to_contain_text("10 points available")
    rewards.get_by_text("Redeem practice reward").click()
    rewards.get_by_text("Confirm redemption").click()
    expect(rewards).to_contain_text("5 points available")
    rewards.get_by_text("Recent redemptions").click()
    layout(page,width)
    page.locator("#rewards").screenshot(path=out / f"loyalty-{width}.png")
    rewards.get_by_text("Reward rules").click()
    rewards.get_by_label("Points per reward").fill("6")
    rewards.get_by_label("Visits for VIP").fill("12")
    rewards.get_by_text("Save practice rules").click()
    expect(page.locator("#rewardStatus")).to_contain_text("Rules saved. 1 member · 0 VIP")
    expect(rewards).to_contain_text("1 more point to unlock")
    expect(rewards).to_contain_text("VIP at 12 visits")
    rewards.get_by_text("Reward rules").click()
    layout(page,width)
    page.locator("#rewards").screenshot(path=out / f"reward-settings-{width}.png")
    page.click("#manualOpen")
    page.select_option("#manualSale", "b"*64)
    expect(page.locator("#directCost")).to_be_visible()
    page.fill("#directCost", "5.50")
    page.select_option("#manualSale", "a"*64)
    expect(page.locator("#directCost")).to_be_hidden()
    expect(page.locator("#directCost")).to_have_value("")
    page.select_option("#manualMethod", "square")
    expect(page.locator("#manualAmount")).to_have_value("36.00")
    assert page.locator("#manualAmount").evaluate("e => e.readOnly")
    layout(page, width)
    page.locator("#manual").screenshot(path=out / f"manual-{width}.png")
    page.click("#manualForm button")
    expect(page.locator("#manualTotal")).to_have_text("£36.00")
    page.click("#manualRows summary")
    expect(page.locator("#manualRows button")).to_be_disabled()
    page.select_option("#manualRows select", "wrong_method")
    layout(page, width)
    page.click("#manualRows button")
    expect(page.locator("#manualTotal")).to_have_text("£0.00")
    expect(page.locator("#manualRows")).to_contain_text("Voided")
    page.fill("#financialFrom", "2026-12-01")
    page.fill("#financialTo", "2026-11-30")
    page.click("#financeForm button")
    expect(page.locator("#financeStatus")).to_contain_text("end date")
    page.fill("#financialTo", "2026-12-13")
    page.select_option("#vatRate", "20")
    page.click("#financeForm button")
    expect(page.locator("#financeStats")).to_contain_text("£61.50")
    expect(page.locator("#combinedPayments")).to_contain_text("Combined totals unavailable")
    expect(page.locator("#bookingPayments")).to_contain_text("2 of 3 bookings reviewed")
    expect(page.locator("#bookingPayments")).to_contain_text("£7.00")
    for item in ["Missing reviews · 1","£82.00","£75.00","Tip refunds £1.00","Deposit refunds £2.00","Balance refunds £3.00"]:
        expect(page.locator("#bookingPayments")).to_contain_text(item)
    expect(page.locator("#bookingPayments dd").last).to_have_text("£50.00")
    page.locator("#paymentComparison summary").click()
    expect(page.locator("#paymentComparison")).to_contain_text("Both periods need matched payments")
    fees=page.locator("#appointmentFeeChecks")
    fees.locator("summary").click()
    expect(fees).to_contain_text("03/12/2026 · 11:30 · fedcba9876543210")
    checks=page.locator("#bookingPayments details:not(#appointmentFeeChecks)")
    checks.locator("summary").click()
    expect(checks.locator("article")).to_have_count(2)
    expect(checks.locator("article").first).to_contain_text("02/12/2026 · 09:30 · abcdef0123456789")
    expect(checks.locator("article").first).to_contain_text("Excluded from totals")
    expect(checks.locator("article").last).to_contain_text("Net received £62.00")
    layout(page,width)
    page.locator("#bookingPayments").screenshot(path=out / f"booking-payments-{width}.png")
    expect(page.locator("#settlements")).to_contain_text("£49.86")
    expect(page.locator("#settlements")).to_contain_text("£1.14")
    layout(page,width)
    shop=page.locator("#settlements")
    page.locator("#shopMargins summary").click()
    for value in ["Adjusted revenue £15.00","Recovered cost £2.00","Gross profit £9.00","Margin 60%","Margin unavailable"]:
        expect(page.locator("#shopMargins")).to_contain_text(value)
    page.locator("#returnActivity summary").click()
    for value in ["Reconciled refunds £5.00","Units restocked 1","1 × Care oil","Refund confirmed","Restocked"]:
        expect(page.locator("#returnActivity")).to_contain_text(value)
    queue=page.locator("#paymentChecks")
    queue.locator("summary").click()
    expect(queue.locator("button")).to_have_count(4)
    layout(page,width)
    queue.screenshot(path=out / f"payment-checks-{width}.png")
    reason=queue.get_by_label("Reason",exact=True)
    search=queue.get_by_label("Payment reference",exact=True)
    export_checks=queue.get_by_role("button",name="Export visible checks")
    reason.select_option("Missing review")
    search.fill(" ABCdeF ")
    expect(queue.locator("button")).to_have_count(1)
    expect(queue.locator("button")).to_contain_text("abcdef0123456789")
    layout(page,width)
    queue.screenshot(path=out / f"reconciliation-{width}.png")
    with page.expect_download() as filtered:
        export_checks.click()
    exported=filtered.value.path().read_text()
    assert len(exported.splitlines())==2 and "Missing review" in exported
    assert "abcdef0123456789" in exported and "fedcba9876543210" not in exported
    queue.get_by_label("Filter payment checks").select_option("Returns")
    expect(export_checks).to_be_disabled()
    expect(queue.get_by_role("status")).to_contain_text("Showing 0 of 4")
    reason.select_option("")
    search.fill("")
    queue.get_by_label("Filter payment checks").select_option("Returns")
    expect(queue.locator("button")).to_have_count(1)
    page.locator("#returnActivity summary").click()
    queue.locator("button").press("Enter")
    cancelled=page.locator("#returnActivity article").last
    expect(cancelled).to_be_focused()
    expect(cancelled).to_contain_text("Refund cancelled")
    expect(cancelled).not_to_contain_text("Refund confirmed")
    queue.locator("summary").click()
    shop.get_by_text("Matched orders (2)",exact=True).click()
    expect(shop.locator("article").first).to_contain_text("Partially refunded")
    expect(shop.locator("article").first).to_contain_text("Net settlement £14.60")
    layout(page,width)
    page.locator("#settlements").screenshot(path=out / f"settlements-{width}.png")
    expect(page.locator("#financeLines")).to_contain_text("£11.60")
    expect(page.locator("#customerInsights")).to_contain_text("1 of 2 previous visitors returned")
    expect(page.locator("#customerInsights")).to_contain_text("66.7%")
    expect(page.locator("#customerInsights")).to_contain_text("£50.75")
    page.locator("#customerInsights").screenshot(path=out / f"retention-{width}.png")
    expect(page.locator("#appointmentActivity")).to_contain_text("120 of 480 min")
    expect(page.locator("#appointmentActivity")).to_contain_text("No-shows · 1 (50%)")
    page.click("#appointmentActivity summary")
    page.select_option("#appointmentActivity select","attended")
    expect(page.locator("#appointmentActivity button")).to_be_enabled()
    layout(page,width)
    page.locator("#appointmentActivity").screenshot(path=out / f"activity-{width}.png")
    page.select_option("#appointmentActivity select","unknown")
    expect(page.locator("#appointmentActivity button")).to_be_disabled()
    page.click("#appointmentActivity summary")
    expect(page.locator(".appointmentBreakdown")).to_have_count(2)
    expect(page.locator(".appointmentBreakdown").first).to_contain_text("Contribution £20.00")
    expect(page.locator(".appointmentBreakdown").last).to_contain_text("Sam · £25.50")
    expect(page.locator(".appointmentBreakdown").last).to_contain_text("Change +£0.30")
    page.locator(".appointmentBreakdown").first.screenshot(path=out / f"services-{width}.png")
    expect(page.locator("#performance")).to_contain_text("Average transaction · £27.17")
    expect(page.locator("#performance")).to_contain_text("£56.00 · 68.71%")
    expect(page.locator("#performance")).to_contain_text("Shop gross margin · 20.71%")
    expect(page.locator("#comparison")).to_contain_text("-16.7%")
    page.locator("#performance").screenshot(path=out / f"performance-{width}.png")
    expect(page.locator("#comparison")).to_contain_text("18 Nov 2026")
    expect(page.locator("#comparison")).to_contain_text("+£16.00 (+40%)")
    expect(page.locator("#comparison")).to_contain_text("Change unavailable")
    expect(page.locator("#comparison meter")).to_have_count(14)
    expect(page.locator(".activityChange")).to_have_count(7)
    expect(page.locator(".activityChange").filter(has_text="Transactions")).to_contain_text("Previous 2 · +1")
    expect(page.locator(".activityChange").filter(has_text="Average order value")).to_contain_text("Previous £40.00 · -£12.00")
    expect(page.locator(".activityChange").filter(has_text="Shop gross margin")).to_contain_text("+5.46 pp")
    expect(page.locator(".activityChange").filter(has_text="Estimated net margin")).to_contain_text("Change unavailable")
    expect(page.locator("#financeLines")).to_contain_text("Gross margin 58%")
    expect(page.locator("#financeLines")).to_contain_text("Gross margin 0%")
    layout(page, width)
    page.click("#expenses summary")
    page.fill("#expenseDate", "2026-12-10")
    page.fill("#expenseAmount", "12")
    page.fill("#expenseVat", "13")
    page.click("#expenseSave")
    expect(page.locator("#expenseStatus")).to_contain_text("cannot exceed")
    page.fill("#expenseVat", "2")
    page.click("#expenseSave")
    expect(page.locator("#financeStats")).to_contain_text("£13.52")
    expect(page.locator("#finance progress")).to_have_count(2)
    layout(page, width)
    page.locator("#finance").screenshot(path=out / f"finance-{width}.png")
    with page.expect_download() as export:
        page.click("#financeDownload")
    csv = export.value.path().read_text()
    assert "Payment checks" in csv and "Refund cancelled" in csv
    assert "Appointment fee statements to check" in csv
    assert '"Net Shop sales",51,"GBP"' in csv
    assert '"Net settlement",49.86,"GBP"' in csv
    assert '"Care oil",5,15,2,6,9,60' in csv
    assert '"Reconciled refunds",5,"GBP"' in csv and '"Units restocked",1' in csv
    assert '"Net received before fees",82,"GBP"' in csv and '"Tip refunds",1,"GBP"' in csv
    assert '"Net tips",7,"GBP"' in csv and '"Outstanding",50,"GBP"' in csv
    assert '"Average order value","GBP",28,40,-12,"GBP"' in csv
    assert '"Shop gross margin","%",20.71,15.25,5.46,"percentage points"' in csv
    assert "'=Cut" in csv and '"Sam",1,25.5,25.5,5.5,20,25.2,0.3' in csv
    assert '"Sam",4,1,25,1,1,1,50,120,480,25' in csv
    assert '"Average recorded lifetime value",50.75,"GBP"' in csv and '"Retention",50,"%"' in csv
    assert "Income share %" in csv and '"Fulfilled orders",2,56,28,68.71' in csv
    assert "Previous period" in csv and ",56,40,16,40" in csv and "2026-11-30" in csv
    assert "Gross margin %" in csv and ",2,20,8.4,11.6,58" in csv
    assert "'=Oil" in csv and "£61.50" in csv and "c224ea1b" in csv
    assert '",2,20,8.4,11.6' in csv and "13 Dec 2026" in page.locator("#financeStatus").inner_text()
    assert "Monthly comparison" in csv and "Rent" in csv and "13.52" in csv
    assert '"Rent",1,12,100,10,2' in csv
    expect(page.locator("#expenseCategories")).to_contain_text("Previous £10.00 · Change +£2.00")
    expect(page.get_by_role("meter",name="Rent share of expenses")).to_have_count(1)
    expect(page.locator("#expenseMovement strong")).to_have_text(["+£2.00","£0.00","+£2.00"])
    assert '"All categories",2,0,2' in csv
    impact=page.locator("#expenseCategories dl")
    expect(impact.locator("dd")).to_have_text(["14.72%","15.34%","-0.61 pp","£23.52","£10.00","£13.52"])
    expect(page.locator("#expenseCategories article")).to_contain_text("+20%")
    assert '"Expenses after VAT recovery",10,"GBP"' in csv
    assert '"Rent",1,12,100,10,2,20' in csv
    assert '"Share change",-0.61,"percentage points"' in csv
    layout(page,width)
    page.locator("#expenseCategories").screenshot(path=out / f"expense-categories-{width}.png")
    statements_complete = False
    page.select_option(".expenseRow select", "incorrect")
    page.click(".expenseRow button")
    expect(page.locator("#financeStats")).to_contain_text("£23.52")
    expect(page.locator("#expenseCategories")).to_have_count(0)
    expect(page.locator("#settlements")).to_contain_text("Totals unavailable")
    expect(page.locator("#outstandingShop")).to_contain_text("1 order · £20.00")
    expect(page.locator("#settlements dd")).to_have_count(0)
    expect(page.locator("#shopMargins")).to_have_count(0)
    expect(page.locator("#returnActivity")).to_have_count(0)
    expect(page.locator("#paymentChecks summary")).to_contain_text("Payment checks (1)")
    queue.locator("summary").click()
    expect(search).to_have_value("")
    expect(queue.get_by_label("Filter payment checks")).to_have_value("")
    reason.select_option("Refund pending")
    expect(queue.locator("button")).to_contain_text("abcdef01")
    queue.locator("summary").click()
    shop.get_by_text("Orders to check (1)",exact=True).click()
    expect(shop.locator("article").first).to_contain_text("Refund pending")
    expect(shop).not_to_contain_text("£14.60")
    layout(page,width)
    expect(page.locator("#bookingPayments details")).to_have_count(0)
    expect(page.locator("#bookingPayments dd")).to_have_count(0)
    page.fill("#financialTo", "2026-12-15")
    expect(page.locator("#settlements")).to_have_count(0)
    expect(page.locator("#bookingPayments")).to_have_count(0)
    expect(page.locator("#comparison")).to_have_count(0)
    expect(page.locator("#customerInsights")).to_have_count(0)
    expect(page.locator("#performance")).to_have_count(0)
    expect(page.locator("#financeDownload")).to_be_hidden()
    page.click("#logout")
    expect(page.locator("#premium")).to_be_hidden()
    expect(page.locator("#manualRows")).to_be_empty()
    expect(page.locator("#billHistory")).to_be_empty()
    page.close()

    listed_preview=False
    page=browser.new_page(viewport={"width":width,"height":height})
    page.route("**/*",fixture)
    page.goto(base+"/business-setup/")
    page.click("#login")
    page.locator("#shopProducts button").last.click()
    page.fill("#productSale","4.25")
    page.click("#productForm button[type=submit]")
    expect(page.locator("#shopStatus")).to_contain_text("Shop unavailable",timeout=3000)
    expect(page.locator("#shopTools")).to_be_hidden()
    assert len(product_requests)==3
    # Date changes discard report results, but a rejection applies to the login.
    for action,new_login in (("report",True),("report",False),("attendance",True),("attendance",False)):
        page.reload()
        page.click("#login")
        expect(page.locator("#shopTools")).to_be_visible()
        if action=="attendance":
            page.fill("#financialFrom","2026-12-01")
            page.fill("#financialTo","2026-12-13")
            page.select_option("#vatRate","20")
            page.click("#financeForm button")
            page.locator("summary").filter(has_text="Review attendance").click()
            page.locator("#financeBody select").last.select_option("attended")
        page.evaluate("""action => {
            const send=window.fetch
            window.fetch=(url,options)=>{
                if(url!=='/api/manual-payments'||JSON.parse(options.body).action!==action)return send(url,options)
                window.fetch=send
                return new Promise(resolve=>window.rejectReport=()=>resolve(new Response(null,{status:401})))
            }
            window.pendingReport=action==='report'
                ?document.querySelector('#financeForm').onsubmit(new Event('submit'))
                :Array.from(document.querySelectorAll('#financeBody button')).find(b=>b.textContent==='Save attendance').onclick()
        }""",action)
        if new_login:
            page.click("#logout")
            page.click("#login")
            expect(page.locator("#shopTools")).to_be_visible()
        page.fill("#financialFrom","2026-12-02")
        page.evaluate("async()=>{window.rejectReport();await window.pendingReport}")
        if new_login:
            expect(page.locator("#dashboard")).to_be_visible()
            expect(page.locator("#financialFrom")).to_have_value("2026-12-02")
        else:
            expect(page.locator("#dashboard")).to_be_hidden(timeout=1500)
            expect(page.locator("#financeStats")).to_be_empty()
            expect(page.locator("#financialFrom")).to_have_value("")
            expect(page.locator("#status")).to_have_text("Signed out")
    page.screenshot(path=out/f"report-rejection-{width}.png",full_page=True)
    page.close()
    # A fresh browser context has no file, local counters or previous approval tokens.
    page=browser.new_page(viewport={"width":width,"height":height})
    page.route("**/*",fixture)
    page.goto(base+"/business-setup/")
    page.click("#login")
    expect(page.locator("#shopTools")).to_be_visible()
    expect(page.locator("#shopLinks")).to_be_hidden()
    assert page.locator("#shopLink").get_attribute("href") is None
    upload=page.locator("#smartFile")
    expect(upload).to_be_visible()
    expect(upload).to_be_enabled()
    expect(upload).to_have_value("")
    upload_file("stages.csv",staged)
    expect(page.locator("#stageNumber option")).to_have_count(3)
    before=len(imports)
    page.click("#resumeBatches")
    expect(page.locator("#smartStatus")).to_contain_text("Recovery interrupted")
    expect(page.locator("#migrationCount")).to_have_text("250 of 501 source rows confirmed")
    with page.expect_response("**/api/smart-import"):
        page.click("#resumeBatches")
    expect(page.locator("#migrationStep")).to_contain_text("Recovery unconfirmed",timeout=2500)
    expect(page.locator("#migrationCount")).to_have_text("250 of 501 source rows confirmed")
    expect(page.locator("#smartApprove")).to_be_hidden()
    page.locator("#migration").screenshot(path=out/f"incomplete-scan-{width}.png")
    page.click("#resumeBatches")
    expect(page.locator("#smartStatus")).to_contain_text("Recovered 1 batch in this check. Check history and preview batch 2")
    expect(page.locator("#migrationCount")).to_have_text("251 of 501 source rows confirmed")
    expect(page.locator("#migrationBatches li[data-saved]")).to_have_count(2)
    expect(page.locator("#stageNumber")).to_have_value("1")
    expect(page.locator("#smartApprove")).to_be_hidden()
    assert imports[before:]==["stage-recover","scan-interrupted","incomplete-scan","no-approval","stage-recover"]
    layout(page,width)
    page.locator("#migration").screenshot(path=out / f"reopened-{width}.png")
    page.locator("#resumePanel").screenshot(path=out / f"resume-{width}.png")
    # Lose connectivity immediately after the first batch is verified.
    page.reload()
    page.click("#login")
    expect(upload).to_be_visible()
    upload_file("stages.csv",staged)
    expect(page.locator("#stageNumber option")).to_have_count(3)
    before=len(imports)
    page.evaluate("""async () => {
        const decode=Response.prototype.json
        Response.prototype.json=async function(){
            const data=await decode.call(this)
            if(this.url.endsWith('/api/smart-import')){
                Response.prototype.json=decode
                Object.defineProperty(navigator,'onLine',{configurable:true,value:false})
                window.dispatchEvent(new Event('offline'))
            }
            return data
        }
        await sendImport(false,true,true)
    }""")
    assert imports[before:]==["stage-recover"]
    expect(page.locator("#migrationCount")).to_have_text("250 of 501 source rows confirmed")
    expect(page.locator("#smartStatus")).to_contain_text("Recovery interrupted")
    expect(page.locator("#smartApprove")).to_be_hidden()
    page.locator("#migration").screenshot(path=out / f"offline-batch-{width}.png")
    await_scan="() => sendImport(false,true,true)"
    page.evaluate(await_scan)
    assert imports[before:]==["stage-recover"]
    page.evaluate("delete navigator.onLine; window.dispatchEvent(new Event('online'))")
    expect(page.locator("#calendarStatus")).to_have_text("0 test appointments")
    assert imports[before:]==["stage-recover"]
    # Expiry on the next batch's 409 must prevent the final lookup.
    page.evaluate("""async () => {
        const send=window.fetch
        window.fetch=async (url,options)=>{
            const response=await send(url,options)
            if(url==='/api/smart-import'){
                window.fetch=send
                const deadline=expiry
                Date.now=()=>deadline
            }
            return response
        }
        await sendImport(false,true,true)
    }""")
    assert imports[before:]==["stage-recover","no-approval"]
    expect(page.locator("#status")).to_have_text("Signed out")
    expect(page.locator("#dashboard")).to_be_hidden()
    expect(upload).to_have_value("")
    # Shop reads may overlap when the owner checks saved setup again.
    for login_again in (True,False):
        page.reload()
        page.click("#login")
        expect(page.locator("#shopTools")).to_be_visible()
        page.evaluate("""() => {
            const send=window.fetch
            window.fetch=(url,options)=>{
                if(!url.startsWith('/api/business-shop?'))return send(url,options)
                window.fetch=send
                return new Promise(resolve=>window.rejectShop=()=>resolve(new Response(null,{status:401})))
            }
            window.earlierShop=loadShop(billingSlug)
        }""")
        if login_again:
            page.click("#logout")
            page.click("#login")
        else:
            page.click("#resume")
        expect(page.locator("#shopTools")).to_be_visible()
        expect(page.locator("#pastOrders")).to_contain_text("Fulfilled")
        page.evaluate("async()=>{window.rejectShop();await window.earlierShop}")
        if login_again:
            expect(page.locator("#shopTools")).to_be_visible()
            expect(page.locator("#pastOrders")).to_contain_text("Fulfilled")
        else:
            expect(page.locator("#dashboard")).to_be_hidden(timeout=1500)
            for field in ("orders","pastOrders","returnList","shopReport","shopProducts"):
                expect(page.locator("#"+field)).to_be_empty()
            expect(page.locator("#status")).to_have_text("Signed out")
    page.screenshot(path=out/f"shop-rejection-{width}.png",full_page=True)
    # A file can be replaced with different contents under the same filename.
    # Hold a successful first receipt and then a conflicting second lookup.
    for delay in ("body","second"):
        page.reload()
        page.click("#login")
        expect(upload).to_be_visible()
        upload_file("stages.csv",staged)
        expect(page.locator("#stageNumber option")).to_have_count(3)
        before=len(imports)
        page.evaluate("""delay=>{
            const send=window.fetch
            let count=0
            const wait=()=>new Promise(resolve=>{window.releaseOldScan=resolve})
            window.fetch=async (url,options)=>{
                const reply=await send(url,options)
                if(url==='/api/smart-import' && ++count===(delay==='body'?1:2)){
                    window.fetch=send
                    if(delay==='body'){
                        const decode=reply.json.bind(reply)
                        reply.json=async()=>{const data=await decode();await wait();return data}
                    }else await wait()
                }
                return reply
            }
            window.oldScan=sendImport(false,true,true)
        }""",delay)
        page.wait_for_function("typeof window.releaseOldScan==='function'",timeout=5000)
        upload_file("stages.csv",b"Email,Customer,Date,Time,Treatment,Staff\nclient@example.test,Test Client,2030-01-15,10:00,Cut,Test professional")
        page.click("#smartPreview")
        expect(page.locator("#smartApprove")).to_be_visible()
        page.evaluate("async()=>{window.releaseOldScan();await window.oldScan}")
        expect(page.locator("#smartApprove")).to_be_visible()
        expect(page.locator("#smartRows")).to_contain_text("Test Client")
        expect(page.locator("#smartRows")).not_to_contain_text("Stage Test")
        expect(page.locator("#migrationCount")).to_have_text("0 of 1 source row confirmed")
        expect(page.locator("#stageNumber option")).to_have_count(0)
        expected=["stage-recover"] if delay=="body" else ["stage-recover","no-approval"]
        assert imports[before:]==expected+["preview"]
    page.locator("#smart").screenshot(path=out / f"replacement-file-{width}.png")
    # Replacing a file does not replace the login that sent the approval.
    for new_login in (True,False):
        page.reload()
        page.click("#login")
        expect(upload).to_be_visible()
        source=b"Email,Customer,Date,Time,Treatment,Staff\nclient@example.test,Test Client,2030-01-15,10:00,Cut,Test professional"
        upload_file("original.csv",source)
        page.click("#smartPreview")
        expect(page.locator("#smartApprove")).to_be_visible()
        before=len(imports)
        page.evaluate("""() => {
            const send=window.fetch
            window.fetch=async(url,options)=>{
                if(url!=='/api/smart-import')return send(url,options)
                window.fetch=send
                await send(url,options)
                return new Promise(resolve=>window.rejectApproval=()=>resolve(new Response(null,{status:401})))
            }
            window.approval=sendImport(true)
        }""")
        page.wait_for_function("typeof window.rejectApproval==='function'",timeout=5000)
        if new_login:
            page.click("#logout")
            page.click("#login")
            expect(upload).to_be_visible()
        upload_file("replacement.csv",source)
        page.click("#smartPreview")
        expect(page.locator("#smartApprove")).to_be_visible()
        page.evaluate("async()=>{window.rejectApproval();await window.approval}")
        assert imports[before:]==["approve","preview"]
        if new_login:
            expect(page.locator("#smartRows")).to_contain_text("Test Client")
            expect(page.locator("#smartApprove")).to_be_visible()
        else:
            expect(page.locator("#dashboard")).to_be_hidden(timeout=1800)
            expect(page.locator("#smartRows")).to_be_empty()
            assert upload.evaluate("input=>input.files.length")==0
    page.screenshot(path=out/f"import-rejection-{width}.png",full_page=True)
    # Expire the session while decoding an otherwise valid import response.
    for action in ("preview","approve"):
        page.reload()
        page.click("#login")
        expect(page.locator("#smartFile")).to_be_visible()
        upload_file("session.csv", b"Email,Customer,Date,Time,Treatment,Staff\nclient@example.test,Test Client,2030-01-15,10:00,Cut,Test professional")
        expect(page.locator("#smartPreview")).to_be_visible()
        if action=="approve":
            page.click("#smartPreview")
            expect(page.locator("#smartApprove")).to_be_visible()
        before = len(imports)
        page.evaluate("""() => {
            const original=Response.prototype.json
            Response.prototype.json=async function(){
                const data=await original.call(this)
                if(this.url.endsWith('/api/smart-import')){
                    Response.prototype.json=original
                    Date.now=()=>expiry
                }
                return data
            }
        }""")
        page.click("#smartApprove" if action=="approve" else "#smartPreview")
        expect(page.locator("#status")).to_have_text("Signed out",timeout=2500)
        expect(page.locator("#dashboard")).to_be_hidden()
        expect(page.locator("#smartRows")).to_be_empty()
        expect(page.locator("#smartApprove")).to_be_hidden()
        assert page.locator("#smartFile").evaluate("input => input.files.length")==0
        assert imports[before:]==[action]
    page.screenshot(path=out / f"import-expired-{width}.png",full_page=True)
    entries=page.locator("#calendar li")
    # A refresh supersedes the rows, not a session rejection.
    for login_again in (True,False):
        page.reload()
        calendar_reply.update(slug=slug,appointments=[visit])
        page.click("#login")
        expect(entries).to_have_count(1)
        page.evaluate("""() => {
            clearInterval(calendarTimer)
            const send=window.fetch
            window.fetch=(url,options)=>{
                if(url!=='/api/business-setup?calendar=1')return send(url,options)
                window.fetch=send
                return new Promise(resolve=>window.rejectCalendar=()=>resolve(new Response(null,{status:401})))
            }
            window.earlierCalendar=refreshCalendar()
        }""")
        if login_again:
            page.click("#logout")
            page.click("#login")
        else:
            page.click("#refreshCalendar")
        expect(entries).to_have_count(1)
        page.evaluate("async()=>{window.rejectCalendar();await window.earlierCalendar}")
        if login_again:
            expect(entries).to_have_count(1)
            expect(page.locator("#dashboard")).to_be_visible()
        else:
            expect(page.locator("#dashboard")).to_be_hidden(timeout=1500)
            expect(entries).to_have_count(0)
            expect(page.locator("#status")).to_have_text("Signed out")
    page.screenshot(path=out/f"owner-rejection-{width}.png",full_page=True)
    page.close()


def observe_private_fetches(page):
    # Keep only browser policy settings. Never retain credentials, headers or request bodies.
    page.add_init_script("""{
        const send = window.fetch.bind(window);
        window.privatePolicies = [];
        window.fetch = (url, options) => {
            const path = new URL(url, location.href).pathname;
            if(path.endsWith("signInWithPassword") || path === "/api/business-setup" ||
               path === "/api/synthetic-booking"){
                window.privatePolicies.push([options?.redirect,options?.credentials,options?.cache]);
            }
            return send(url, options);
        };
    }""")


def check_private_fetches(page):
    policies = page.evaluate("window.privatePolicies")
    assert len(policies) >= 3
    assert all(row == ["error", "omit", "no-store"] for row in policies)


def delayed_login(page, button, message, expected):
    # Advance the clock while the emulator response is in flight.
    page.evaluate("""() => {
        const send=window.fetch
        window.beforeLogin=Date.now
        window.fetch=async (url, options)=>{
            const response=await send(url, options)
            if(String(url).includes('signInWithPassword')){
                window.fetch=send
                Date.now=()=>window.beforeLogin()+3600001
            }
            return response
        }
    }""")
    page.click(button)
    expect(page.locator(message)).to_have_text(expected, timeout=2500)
    page.evaluate("Date.now=window.beforeLogin; delete window.beforeLogin")


def employee_reconnect(browser, width, height):
    page = browser.new_page(viewport={"width": width, "height": height})
    base = "http://127.0.0.1:5000"
    reads, held = [], []
    login = dict(idToken="practice",expiresIn="3600")
    changes, replies = [], []
    slots = ["11:00","11:30"]
    revision = 0
    calendar_fault = directory_fault = None
    def fixture(route):
        url = route.request.url
        if url == base + "/business-calendar/":
            return route.fulfill(path=root / "business-calendar" / "index.html")
        if url == "http://127.0.0.1:9099/identitytoolkit.googleapis.com/v1/accounts:signInWithPassword?key=demo-key":
            return route.fulfill(headers={"Access-Control-Allow-Origin": base,
                "Access-Control-Allow-Methods": "POST", "Access-Control-Allow-Headers": "content-type"},
                json=login)
        if url in (base+"/api/business-manage",base+"/api/business-booking") and route.request.method=="POST":
            body = route.request.post_data_json
            changes.append(body)
            code, fields = replies.pop(0)
            if fields == "delayed":
                held.append(route)
                return
            if fields == "created":
                fields = dict(id="synthetic-"+body["key"])
            return route.fulfill(status=code,json=dict(synthetic=True,acceptingBookings=False,**fields))
        parsed = urlparse(url)
        if not url.startswith(base+"/api/") or route.request.method != "GET":
            errors.append(url)
            return route.abort()
        reads.append(parsed.path)
        query = parse_qs(parsed.query)
        slug = query["slug"][0]
        common = dict(slug=slug,previewOnly=True,acceptingBookings=False)
        if parsed.path == "/api/business-calendar":
            day = query["date"][0]
            row = dict(id="synthetic-visit",revision=revision,date=day,start="09:00",end="09:30",
                       service="Cut",serviceId="cut",staff="Stylist",staffId="stylist",status="confirmed")
            visits = [] if revision is None else [row]
            if calendar_fault is not None:
                visits += [dict({**row,"id":"synthetic-other"},**calendar_fault)]
            return route.fulfill(json=dict(**common,date=day,appointments=visits))
        if parsed.path == "/api/business-customers":
            if not held:
                held.append(route)
                return
            people = [dict(id="fresh",label="Current customer")]
            if directory_fault is not None:
                people.append(directory_fault)
            return route.fulfill(json=dict(**common,customers=people))
        if parsed.path == "/api/catalogue":
            return route.fulfill(json=dict(business=common,services=[dict(id="cut",name="Cut")],
                                           staff=[dict(id="stylist",name="Stylist",serviceIds=["cut"]),
                                                  dict(id="second",name="Second stylist",serviceIds=["cut"])]))
        if parsed.path == "/api/availability":
            return route.fulfill(json=dict(**common,slots=slots))
        errors.append(url)
        return route.abort()

    page.route("**/*",fixture)
    page.goto(base+"/business-calendar/")
    delayed_login(page,"#login","#status","Sign in unavailable")
    for login in [dict(idToken="practice",expiresIn=value) for value in [0,3601,True,"3.5",None]] + [
            dict(expiresIn="3600"),dict(idToken=" ",expiresIn=3600)]:
        page.fill("#password","practice")
        page.click("#login")
        expect(page.locator("#status")).to_have_text("Sign in unavailable")
        expect(page.locator("#password")).to_have_value("")
        expect(page.locator("#refresh")).to_be_disabled()
        expect(page.locator("#actions")).to_be_hidden()
    assert not reads
    page.screenshot(path=out / f"employee-expired-{width}.png",full_page=True)
    login = dict(idToken="practice",expiresIn="3600")
    with page.expect_request("**/api/business-customers?*"):
        page.click("#login")
    page.evaluate("Object.defineProperty(navigator,'onLine',{value:false,configurable:true}); dispatchEvent(new Event('offline'))")
    expect(page.locator("#calendar")).to_be_empty()
    before = reads.count("/api/business-calendar")
    page.evaluate("() => load()")
    expect(page.locator("#status")).to_contain_text("Offline",timeout=1500)
    assert reads.count("/api/business-calendar") == before
    page.evaluate("delete navigator.onLine; dispatchEvent(new Event('online'))")
    expect(page.locator("#customer")).to_contain_text("Current customer")
    with page.expect_response("**/api/business-customers?*") as delayed:
        held[0].fulfill(json=dict(slug="kody-blends",previewOnly=True,acceptingBookings=False,
                                  customers=[dict(id="old",label="Old customer")]))
    assert delayed.value.json()["customers"][0]["id"] == "old"
    page.locator("#calendar button").click()
    page.click("#cancel")
    expect(page.locator("#confirmation")).to_be_visible()
    expect(page.locator("#customer")).not_to_contain_text("Old customer")
    await_refresh = "async () => {await load(true); clearTimeout(poll)}"
    page.evaluate(await_refresh)
    expect(page.locator("#confirmation")).to_be_visible()
    revision = 1
    page.evaluate(await_refresh)
    expect(page.locator("#confirmation")).to_be_hidden(timeout=1500)
    expect(page.locator("#appointment")).to_have_value("")
    expect(page.locator("#revision")).to_have_value("")
    expect(page.locator("#customer")).to_contain_text("Current customer")
    layout(page,width)
    page.screenshot(path=out / f"employee-reconnect-{width}.png", full_page=True)
    page.locator("#calendar button").click()
    expect(page.locator("#revision")).to_have_value("1")
    expect(page.locator("#actionStatus")).to_be_empty()
    page.click("#cancel")
    page.locator("#calendar button").click()
    expect(page.locator("#confirmation")).to_be_hidden()
    expect(page.locator("#start option")).to_have_count(3)
    page.select_option("#start","11:00")
    page.click("#move")
    expect(page.locator("#confirmation")).to_be_visible()
    page.select_option("#start","11:30")
    expect(page.locator("#confirmation")).to_be_hidden()
    page.click("#move")
    expect(page.locator("#confirmText")).to_contain_text("11:30")
    revision = None
    page.evaluate(await_refresh)
    expect(page.locator("#confirmation")).to_be_hidden()
    expect(page.locator("#start")).to_have_value("")
    expect(page.locator("#calendar")).to_be_empty()
    revision = 2
    for calendar_fault in [dict(date="1999-01-01"),dict(id="synthetic-visit"),dict(revision=True),
                           dict(revision=-1),dict(serviceId=""),dict(staffId="bad/ref"),
                           dict(start="09:30"),dict(end="25:00"),dict(status="pending"),
                           dict(staff=" "),dict(notes="unexpected")]:
        page.evaluate(await_refresh)
        expect(page.locator("#calendar")).to_be_empty(timeout=1000)
        expect(page.locator("#actions")).to_be_hidden()
        expect(page.locator("#status")).to_contain_text("Calendar unavailable")
    calendar_fault = None
    page.evaluate(await_refresh)
    expect(page.locator("#calendar article")).to_have_count(1)
    expect(page.locator("#customer")).to_contain_text("Current customer")
    for directory_fault in [dict(id="fresh",label="Duplicate"),dict(id="a/b",label="Invalid"),
                            dict(id="new",label=" "),dict(id="new",label="Test",note="unexpected"),
                            dict(id="new",label="Test\nName")]:
        page.evaluate("() => loadSelectors(document.getElementById('slug').value)")
        expect(page.locator("#customer option")).to_have_count(1,timeout=1000)
        expect(page.locator("#actionStatus")).to_contain_text("list unavailable")
    directory_fault = None
    page.evaluate("() => loadSelectors(document.getElementById('slug').value)")
    expect(page.locator("#customer")).to_contain_text("Current customer")
    expect(page.locator("#actionStatus")).to_be_empty()
    page.screenshot(path=out / f"employee-validated-{width}.png",full_page=True)
    # A reschedule keeps the original professional in the shared backend.
    page.locator("#calendar button").click()
    page.select_option("#start","11:00")
    page.click("#move")
    expect(page.locator("#confirmation")).to_be_visible()
    page.select_option("#staff","second")
    expect(page.locator("#appointment")).to_have_value("",timeout=1200)
    expect(page.locator("#revision")).to_have_value("")
    expect(page.locator("#newDate")).to_have_value("")
    expect(page.locator("#confirmation")).to_be_hidden()
    page.select_option("#start","11:30")
    page.click("#move")
    expect(page.locator("#confirmation")).to_be_hidden()
    assert not changes
    page.locator("#actions").screenshot(path=out / f"changed-professional-{width}.png")

    # A delayed response for the previous service must not repopulate slots.
    page.evaluate("""() => {
        const send=window.fetch
        window.fetch=async(url,options)=>{
            const response=await send(url,options)
            if(String(url).startsWith('/api/availability?')){
                window.fetch=send
                await new Promise(resolve=>window.releaseSlots=resolve)
            }
            return response
        }
        window.oldSlots=available()
    }""")
    page.wait_for_function("typeof window.releaseSlots==='function'")
    page.select_option("#service","")
    page.evaluate("async()=>{window.releaseSlots();await window.oldSlots}")
    expect(page.locator("#start option")).to_have_count(1,timeout=1200)
    page.locator("#calendar button").click()
    page.select_option("#start","11:00")
    page.click("#move")
    slots=["11:30"]
    page.click("#slots")
    expect(page.locator("#start option")).to_have_count(2)
    expect(page.locator("#start")).to_have_value("")
    expect(page.locator("#confirmation")).to_be_hidden()
    for slots in [["11:30","11:30"],["09:00","25:00"],[1100]]:
        page.evaluate("() => available()")
        expect(page.locator("#start option")).to_have_count(1)
    slots=["11:00","11:30"]
    page.evaluate("() => available()")
    expect(page.locator("#start option")).to_have_count(3)
    expect(page.locator("#actionStatus")).to_be_empty()
    assert not changes
    # Android changed revision 2 before the website cancellation arrived.
    page.locator("#calendar button").click()
    page.click("#cancel")
    revision = 3
    replies.append((409,{}))
    page.click("#confirmAction")
    expect(page.locator("#actionStatus")).to_contain_text("Calendar conflict",timeout=1800)
    expect(page.locator("#appointment")).to_have_value("")
    expect(page.locator("#confirmation")).to_be_hidden()
    assert len(changes)==1 and changes[0]["revision"]==2 and changes[0]["action"]=="cancel"
    page.locator("#calendar button").click()
    expect(page.locator("#revision")).to_have_value("3")
    page.screenshot(path=out / f"calendar-conflict-{width}.png",full_page=True)
    for result in [3,5,True,4]:
        page.locator("#calendar button").click()
        expect(page.locator("#start option")).to_have_count(3)
        page.select_option("#start","11:00")
        page.click("#move")
        replies.append((200,dict(revision=result)))
        page.click("#confirmAction")
        expect(page.locator("#move")).to_be_enabled()
        expect(page.locator("#actionStatus")).to_contain_text(
            "Test appointment saved" if result==4 else "Change not confirmed")
    assert len(changes)==5 and all(c["revision"]==3 for c in changes[1:])
    revision = 0
    page.evaluate(await_refresh)
    for target in ["synthetic-other","synthetic-visit"]:
        page.locator("#calendar button").click()
        page.click("#cancel")
        replies.append((200,dict(revision=0,alreadyCancelled=True,slug="kody-blends",id=target)))
        page.click("#confirmAction")
        expect(page.locator("#cancel")).to_be_enabled()
        expect(page.locator("#actionStatus")).to_contain_text(
            "Test appointment saved" if target=="synthetic-visit" else "Change not confirmed")
    assert len(changes)==7
    page.select_option("#customer","fresh")
    page.select_option("#service","cut")
    page.select_option("#staff","stylist")
    page.select_option("#start","11:30")
    for fields in [dict(id="synthetic-other"),"created"]:
        replies.append((201,fields))
        page.click("#create")
        expect(page.locator("#create")).to_be_enabled()
        expect(page.locator("#actionStatus")).to_contain_text(
            "Test appointment saved" if fields=="created" else "Change not confirmed")
    assert len(changes)==9 and changes[-1]==changes[-2] and not replies
    # An old conflict must not clear a selection in the next business.
    page.locator("#calendar button").click()
    page.click("#cancel")
    replies.append((409,"delayed"))
    with page.expect_request("**/api/business-manage"):
        page.click("#confirmAction")
    page.select_option("#slug","demo-boustio")
    page.locator("#calendar button").click()
    expect(page.locator("#appointment")).to_have_value("synthetic-visit")
    held.pop().fulfill(status=409,json={})
    expect(page.locator("#cancel")).to_be_enabled()
    expect(page.locator("#appointment")).to_have_value("synthetic-visit")
    expect(page.locator("#actionStatus")).to_be_empty()
    assert len(changes)==10 and changes[-1]["slug"]=="kody-blends"
    # A rejected session affects every view of that login, never its replacement.
    for login_again in (True,False):
        page.click("#cancel")
        replies.append((401,"delayed"))
        with page.expect_request("**/api/business-manage"):
            page.click("#confirmAction")
        if login_again:
            page.click("#logout")
            page.fill("#password","practice")
            page.click("#login")
        else:
            page.select_option("#slug","kody-blends")
        page.locator("#calendar button").click()
        expect(page.locator("#appointment")).to_have_value("synthetic-visit")
        held.pop().fulfill(status=401,json={})
        expect(page.locator("#cancel")).to_be_enabled()
        if login_again:
            expect(page.locator("#appointment")).to_have_value("synthetic-visit")
            expect(page.locator("#actions")).to_be_visible()
    expect(page.locator("#status")).to_have_text("Sign in required",timeout=1800)
    expect(page.locator("#calendar")).to_be_empty()
    expect(page.locator("#actions")).to_be_hidden()
    expect(page.locator("#appointment")).to_have_value("")
    expect(page.locator("#customer option")).to_have_count(1)
    assert len(changes)==12 and not replies
    page.screenshot(path=out/f"employee-session-rejected-{width}.png",full_page=True)
    page.close()


def payment_preference(browser, width, height):
    page = browser.new_page(viewport={"width": width, "height": height})
    observe_private_fetches(page)
    base = "http://127.0.0.1:5000"
    saved = []
    faults, held = [], []

    def fixture(route):
        url = route.request.url
        if url == base + "/business-setup/":
            return route.fulfill(path=root / "business-setup" / "index.html")
        if url == "http://127.0.0.1:9099/identitytoolkit.googleapis.com/v1/accounts:signInWithPassword?key=demo-key":
            return route.fulfill(headers={"Access-Control-Allow-Origin": base,
                "Access-Control-Allow-Methods": "POST", "Access-Control-Allow-Headers": "content-type"},
                json={"idToken": "practice", "expiresIn": "3600"})
        if url == base + "/api/business-setup":
            assert route.request.headers["authorization"] == "Bearer practice"
            if faults:
                fault = faults.pop()
                if fault == "hold":
                    held.append(route)
                    return
                if isinstance(fault, int):
                    return route.fulfill(status=fault,json={})
                return route.fulfill(json=dict(synthetic=True,acceptingBookings=False,setup=fault))
            if route.request.method == "POST":
                saved.append(route.request.post_data_json)
                assert saved == [{"name": "Sample Cuts", "paymentPreference": "sumup"}]
            return route.fulfill(json={"synthetic": True, "acceptingBookings": False,
                "setup": saved[0] if saved else None})
        errors.append(url)
        return route.abort()

    page.route("**/*", fixture)
    page.goto(base + "/business-setup/")
    choice = page.locator("#preference")
    expect(choice).to_be_disabled()
    delayed_login(page, "#login", "#status", "Sign in unavailable")
    expect(choice).to_be_disabled()
    page.click("#login")
    expect(choice).to_be_enabled()
    expect(choice).to_have_value("later")
    assert choice.locator("option").evaluate_all("options => options.map(o => o.value)") == ["later","existing","stripe","square","sumup","paypal","worldpay","other","cash","bank"]
    page.fill("#name", "Sample Cuts")
    choice.select_option("sumup")
    page.click("#resume")
    expect(choice).to_be_enabled()
    expect(choice).to_have_value("sumup")
    expect(page.locator("#name")).to_have_value("Sample Cuts")
    expect(page.locator("#availability")).to_contain_text("No provider is connected")
    layout(page, width)
    page.screenshot(path=out / f"payments-{width}.png", full_page=True)
    page.click("#save")
    expect(page.locator("#details")).to_be_visible()
    page.click("#logout")
    expect(choice).to_have_value("later")
    page.click("#login")
    expect(choice).to_have_value("sumup")
    expect(choice).to_be_disabled()
    # A legacy setup may omit a choice. An explicit invalid value must not
    # look like a saved provider, even after a previously valid read.
    for invalid in [None, "", False, ["stripe"], "unrecognised"]:
        saved[0]["paymentPreference"] = invalid
        page.click("#resume")
        expect(page.locator("#status")).to_contain_text("Payment preference unconfirmed")
        expect(choice).to_be_disabled()
        expect(choice).to_have_value("later")
        expect(page.locator("#details")).to_be_hidden()
        expect(page.locator("#dashboard")).to_be_hidden()
        if invalid is None:
            layout(page,width)
            page.screenshot(path=out / f"preference-recovery-{width}.png",full_page=True)
        saved[0]["paymentPreference"] = "sumup"
        page.click("#login")
        expect(choice).to_have_value("sumup")
    del saved[0]["paymentPreference"]
    page.click("#resume")
    expect(choice).to_have_value("later")
    expect(page.locator("#status")).to_have_text("Test setup saved")
    incomplete = dict(name="Sample Cuts",slug="test-"+"a"*32)
    short_day = dict(incomplete,details=dict(service="Cut",duration=30,hours=["09:00","09:15"]))
    for fault in [None, 403, 409, incomplete, short_day]:
        faults.append(fault)
        page.click("#resume")
        expect(page.locator("#name")).to_have_value("")
        expect(page.locator("#login")).to_be_enabled()
        expect(page.locator("#details")).to_be_hidden()
        expect(page.locator("#dashboard")).to_be_hidden()
        assert page.locator("#bookingLink").get_attribute("href") is None
        if fault is None:
            layout(page,width)
            page.screenshot(path=out / f"setup-missing-{width}.png",full_page=True)
        page.click("#login")
        expect(page.locator("#name")).to_have_value("Sample Cuts")
    # A delayed old response must not replace the next business.
    faults.append("hold")
    with page.expect_request(base+"/api/business-setup"):
        page.click("#resume")
    page.click("#logout")
    saved[0]=dict(name="Second Studio",paymentPreference="cash")
    page.click("#login")
    expect(choice).to_have_value("cash")
    with page.expect_response(base+"/api/business-setup"):
        held.pop().fulfill(json=dict(synthetic=True,acceptingBookings=False,
            setup=dict(name="Sample Cuts",paymentPreference="sumup")))
    page.evaluate("() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)))")
    expect(page.locator("#name")).to_have_value("Second Studio")
    expect(choice).to_have_value("cash")
    assert len(saved)==1
    check_private_fetches(page)
    page.close()


def subscriber_page(browser, width, height):
    import hashlib
    import json

    def order_id(key):
        signature = json.dumps(["buyer", key], separators=(",", ":"))
        return hashlib.sha256(signature.encode()).hexdigest()

    page = browser.new_page(viewport={"width": width, "height": height})
    slug = "test-" + "a" * 32
    base = "http://127.0.0.1:5000"
    assets = {"/shop/" + slug: "subscriber.html", "/shop/subscriber.mjs": "subscriber.mjs",
              "/shop/shop.css": "shop.css", "/shop/thumbnail.mjs": "thumbnail.mjs"}
    import base64
    logo_pixels=base64.b64encode(bytes(
        channel for y in range(128) for x in range(128)
        for channel in ((0,104,95) if any((x-a)**2+(y-b)**2<18**2 for a,b in [(64,36),(37,72),(91,72)]) else (255,255,255))
    )).decode()
    order_faults, private_faults, held_requests, damaged_orders = [], {}, [], []
    return_faults = []
    return_calls = []
    lookups = []
    header_style="lagoon"
    with_photo = False
    attempts = []
    identity = dict(idToken="practice",localId="buyer",expiresIn="3600")

    def fixture(route):
        url = route.request.url
        if url == "http://127.0.0.1:9099/identitytoolkit.googleapis.com/v1/accounts:signInWithPassword?key=demo-key":
            return route.fulfill(headers={"Access-Control-Allow-Origin": base,
                "Access-Control-Allow-Methods": "POST", "Access-Control-Allow-Headers": "content-type"},
                json=identity)
        if url == base + "/api/business-shop":
            payload = route.request.post_data_json
            if payload["action"] in private_faults:
                fault = private_faults.pop(payload["action"])
                if fault == "hold":
                    held_requests.append(route)
                    return
                return route.fulfill(status=fault,json={"error":"Unavailable"})
            if payload["action"] in ("myRewards", "joinRewards", "leaveRewards"):
                action = payload["action"]
                assert route.request.headers["authorization"] == "Bearer practice"
                assert payload["slug"] == slug
                rev = ["myRewards", "joinRewards", "leaveRewards"].index(action)
                if rev:
                    assert payload["revision"] == rev - 1
                return route.fulfill(json=dict(slug=slug, synthetic=True, acceptingOrders=False,
                    revision=rev, active=rev == 1, earned=12, vip=True, vipAt=10, balance=7, reward=5))
            if payload["action"] in ("requestReturn","checkReturn"):
                return_calls.append(payload["action"])
                lookup = {}
                if payload["action"] == "checkReturn":
                    lookup = lookups.pop(0)
                    if lookup.get("found") is False:
                        return route.fulfill(json=dict(slug=slug, synthetic=True, acceptingOrders=False, **lookup))
                assert payload==dict(action=payload["action"],slug=slug,id="a"*64,kind="refund",quantities=[1],reason="Damaged")
                return route.fulfill(json=dict(slug=slug,synthetic=True,acceptingOrders=False,**lookup,returnCase=dict(kind="refund",status="requested",requestedAt=1797010000000,
                    reason=return_faults.pop() if return_faults else "Damaged",amount=1200,quantities=[1],
                    selected=[dict(name="Hydrating shampoo",price=1200,quantity=1)])))
            if payload["action"] == "history":
                if damaged_orders:
                    sample = dict(id="a"*64,status="fulfilled",createdAt=1797000000000,resolvedAt=1797000600000,
                                  total=1200,lines=[dict(name="Sample order",price=1200,quantity=1)])
                    broken = {**sample,"id":"b"*64,**damaged_orders.pop(0)}
                    return route.fulfill(json=dict(slug=slug,synthetic=True,acceptingOrders=False,
                                                   name="Sample Cuts",nextCursor=None,history=[sample,broken]))
                if order_faults:
                    assert route.request.headers["authorization"] == "Bearer practice"
                    if payload["cursor"] is not None:
                        assert payload["cursor"] == f"{24:064x}"
                        outcome = order_faults.pop(0)
                        if outcome=="empty":
                            return route.fulfill(json=dict(slug=slug, synthetic=True, acceptingOrders=False,
                                                           name="Sample Cuts", nextCursor=None, history=[]))
                        if outcome=="lost":
                            return route.abort()
                        if isinstance(outcome,int):
                            return route.fulfill(status=outcome,json={"error":"Unavailable"})
                        first = dict(id=f"{123:064x}",status="cancelled",createdAt=1796990000000-25,total=500,
                                     lines=[dict(name="Older order",price=500,quantity=1)])
                        second = {**first, "id": f"{122:064x}"}
                        if outcome=="newer":
                            first["createdAt"] = 1796990000000
                        elif outcome=="tie":
                            second["id"] = f"{124:064x}"
                        elif outcome=="duplicate":
                            second["id"] = f"{24:064x}"
                        elif outcome=="bad-total":
                            second["total"] = 499
                        else:
                            assert outcome=="valid"
                        return route.fulfill(json=dict(slug=slug,synthetic=True,acceptingOrders=False,
                                                       name="Sample Cuts",nextCursor=None,history=[first,second]))
                    rows = [dict(id=f"{i:064x}",status="cancelled",createdAt=1796990000000-i,total=500,
                                 lines=[dict(name="Sample order",quantity=1,price=500)]) for i in range(25)]
                    return route.fulfill(json=dict(slug=slug,synthetic=True,acceptingOrders=False,
                                                   name="Sample Cuts",nextCursor=rows[-1]["id"],history=rows))
                assert payload == {"action": "history", "slug": slug, "cursor": None}
                assert route.request.headers["authorization"] == "Bearer practice"
                return route.fulfill(json={"slug": slug, "synthetic": True, "acceptingOrders": False,
                    "name": "Sample Cuts", "nextCursor": None, "history": [{"id": "a"*64, "status": "fulfilled", "method": "delivery",
                    "createdAt": 1797000000000, "resolvedAt": 1797000600000, "total": 1200,
                    "payment":{"paid":1200,"refunded":300,"history":[{"at":1797010000000,"amountMinor":300}]},
                    "lines": [{"name": "Hydrating shampoo", "price": 1200, "quantity": 1}]},
                    {"id":"c"*64,"status":"pending","method":"collection","createdAt":1796991000000,
                     "preparingAt":1796991300000,"readyAt":1796991600000,"total":1200,
                     "lines":[{"name":"Hydrating shampoo","price":1200,"quantity":1}]},
                    {"id":"b"*64,"status":"cancelled","createdAt":1796990000000,"total":500,
                     "lines":[{"name":"Other purchase","quantity":1,"price":500}]}]})
            assert payload["slug"] == slug
            attempts.append(payload)
            if len(attempts)==8:
                assert payload["action"]=="checkout" and payload["items"][0]["price"]==1200
                return route.fulfill(status=409,json={"error":"Unavailable"})
            if len(attempts)==9:
                assert payload=={**attempts[7],"action":"checkOrder"}
                return route.fulfill(json=dict(slug=slug,synthetic=True,acceptingOrders=False,found=False,
                                               lookupId=order_id(payload["key"])))
            if len(attempts)==10:
                assert payload["action"]=="checkout" and payload["items"]==[dict(id="care",quantity=1,price=1500)]
                assert payload["key"]==attempts[7]["key"]
                return route.fulfill(json=dict(slug=slug,synthetic=True,acceptingOrders=False,method="collection",
                                               id=order_id(payload["key"]),total=1500,status="pending"))
            if len(attempts) == 1:
                assert payload["action"] == "checkout"
                return route.fulfill(status=503, json={})
            if len(attempts) == 2:
                assert payload == {**attempts[0], "action": "checkOrder"}
            elif len(attempts) == 3:
                assert payload["action"] == "checkout" and payload["key"] != attempts[0]["key"]
                return route.fulfill(status=503, json={})
            elif len(attempts) in (4,5,6):
                assert payload == {**attempts[2], "action": "checkOrder"}
                missing=dict(slug=slug,synthetic=True,acceptingOrders=False,found=False)
                if len(attempts)>4:
                    missing["lookupId"]=order_id(attempts[0 if len(attempts)==5 else 2]["key"])
                return route.fulfill(json=missing)
            else:
                assert payload == attempts[2]
            assert payload["method"] == "delivery" and "address" not in payload
            assert payload["items"] == [{"id": "care", "price": 1200, "quantity": 1}]
            return route.fulfill(json={"slug": slug, "synthetic": True, "acceptingOrders": False,
                "id": order_id(payload["key"]), "method": "delivery", "status": "pending", "total": 1200})
        if url == base + "/api/shop-preview?slug=" + slug:
            return route.fulfill(json={"slug": slug, "name": "Sample Cuts", "headerStyle":header_style, **({"logo":logo_pixels} if header_style=="pearl" else {}), "synthetic": True, "welcome": "Our salon favourites", "collectionTitle": "Winter essentials", "delivery": True,
                "acceptingOrders": False, "products": [
                    {"id": "repair", "picture": "tube", "name": "Conditioner", "description": "Repair & shine", "category": "Treatments",
                     "price": 950, "inStock": False},
                    {"id": "care", **({"photo": "AHVu"*16384} if with_photo else {}), "featured": True, "picture": "pump", "name": "Hydrating shampoo", "description": "Gentle daily care · 250 ml", "category": "Hair care",
                     "regularPrice": 1500, "price": 1500 if len(attempts)>=9 else 1200, "inStock": True}]})
        for path, asset in assets.items():
            if url == base + path:
                return route.fulfill(path=root / "shop" / asset)
        errors.append(url)
        return route.abort()

    page.route("**/*", fixture)
    page.goto(base + "/shop/" + slug)
    expect(page.locator("h1")).to_have_text("Sample Cuts")
    assert page.locator("h1").evaluate("e => e.offsetHeight <= 2 * parseFloat(getComputedStyle(e).lineHeight) + 1")
    expect(page.locator("#book")).to_have_attribute("href", "/book/" + slug)
    expect(page.locator("article")).to_have_count(2)
    expect(page.locator("article").first).to_contain_text("£12.00")
    expect(page.locator("article").first).to_contain_text("Regular £15.00 · Save £3.00")
    expect(page.locator("article").last.locator(".saleSaving")).to_have_count(0)
    page.locator("#products").screenshot(path=out / f"shop-offer-{width}.png")
    expect(page.locator("article").last).to_contain_text("Sold out")
    expect(page.locator("article").last).to_contain_text("Repair & shine")
    expect(page.locator("article .photo svg")).to_have_count(2)
    expect(page.locator("article").first.locator(".photo b")).to_have_text("Featured")
    expect(page.locator("article").first.locator("svg text")).to_have_text("S")
    expect(page.locator("#welcome")).to_have_text("Our salon favourites")
    expect(page.locator("#identity .mark")).to_have_text("SC")
    expect(page.locator("#identity")).to_have_attribute("data-style","lagoon")
    layout(page,width)
    page.locator("#identity").screenshot(path=out / f"lagoon-{width}.png")
    page.fill("#query","Conditioner")
    page.locator("#openCollection").press("Enter")
    expect(page.locator("#featuredOnly")).to_be_focused()
    expect(page.locator("#featuredOnly")).to_be_checked()
    expect(page.locator("#products article")).to_have_count(1)
    expect(page.locator("#query")).to_have_value("")
    page.click("#resetBrowse")
    opener=page.get_by_role("button",name="View details for Conditioner")
    opener.press("Enter")
    modal=page.get_by_role("dialog")
    expect(modal).to_contain_text("Sold out")
    expect(page.locator("#detailAdd")).to_be_disabled()
    page.locator(".relatedProduct").click()
    expect(modal).to_have_accessible_name("Hydrating shampoo")
    expect(modal).to_contain_text("Sample Cuts")
    expect(page.locator(".relatedProduct")).to_have_count(0)
    assert modal.evaluate("el => el.scrollWidth<=el.clientWidth")
    page.screenshot(path=out / f"product-details-{width}.png")
    expect(page.locator("#detailBody")).to_contain_text("Regular £15.00 · Save £3.00")
    page.click("#detailAdd")
    expect(page.locator("#detailQuantity")).to_contain_text("1 in basket · £12.00")
    page.keyboard.press("Escape")
    expect(opener).to_be_focused()
    page.get_by_role("button",name="Remove one Hydrating shampoo").click()
    expect(page.locator("#total")).to_contain_text("empty")
    expect(page.locator("#collectionName")).to_have_text("Winter essentials")
    page.locator("#featuredOnly").press("Space")
    expect(page.locator("#products article")).to_have_count(1)
    expect(page.locator("#products")).to_contain_text("Hydrating shampoo")
    layout(page,width)
    page.screenshot(path=out / f"collection-{width}.png",full_page=True)
    page.select_option("#category","Treatments")
    expect(page.locator("#matches")).to_have_text("0 of 2 products")
    page.click("#resetBrowse")
    expect(page.locator("#featuredOnly")).not_to_be_checked()
    expect(page.locator("#category option")).to_have_count(3)
    save=page.get_by_role("checkbox",name="Save Conditioner for comparison")
    save.press("Space")
    expect(save).to_be_checked()
    page.check("#shortlisted")
    expect(page.locator("#products article")).to_have_count(1)
    expect(page.locator("#products button[data-stock]")).to_be_disabled()
    page.check("#available")
    expect(page.locator("#matches")).to_have_text("0 of 2 products")
    page.click("#resetBrowse")
    expect(save).to_be_checked()
    expect(page.locator("#savedCount")).to_have_text("Saved only (1)")
    layout(page,width)
    page.screenshot(path=out / f"subscriber-saved-{width}.png",full_page=True)
    page.check("#shortlisted")
    save.click()
    expect(page.locator("#shortlisted")).to_be_focused()
    expect(page.locator("#products")).to_contain_text("No saved products")
    page.click("#resetBrowse")
    page.select_option("#category", "Treatments")
    expect(page.locator("article")).to_have_count(1)
    expect(page.locator(".categoryTag")).to_have_text("Treatments")
    expect(page.locator(".photo b")).to_have_count(0)
    page.check("#available")
    expect(page.locator("#products")).to_contain_text("No matches")
    page.click("#resetBrowse")
    expect(page.locator("#category")).to_have_value("")
    expect(page.locator("article")).to_have_count(2)
    layout(page, width)
    expect(page.locator("article").last.locator("button[data-stock]")).to_be_disabled()
    add = page.locator("article").first.locator("button[data-stock]")
    add.click()
    add.click()
    expect(page.locator("#total")).to_have_text("Total £24.00")
    page.select_option("#sort", "low")
    expect(page.locator("article").first).to_contain_text("Conditioner")
    page.select_option("#sort", "high")
    expect(page.locator("article").first).to_contain_text("Hydrating shampoo")
    page.select_option("#sort", "name")
    expect(page.locator("article").first).to_contain_text("Conditioner")
    page.fill("#query", "SHINE  repair")
    expect(page.locator("#matches")).to_have_text("1 of 2 products")
    expect(page.locator("article button[data-stock]")).to_be_disabled()
    page.check("#available")
    expect(page.locator("#products")).to_contain_text("No matches")
    expect(page.locator("#total")).to_have_text("Total £24.00")
    page.fill("#query", "")
    expect(page.locator("article")).to_have_count(1)
    expect(page.locator("article")).to_contain_text("Hydrating shampoo")
    layout(page, width)
    page.screenshot(path=out / f"filtered-shop-{width}.png", full_page=True)
    page.click("#resetBrowse")
    expect(page.locator("#query")).to_be_focused()
    expect(page.locator("article")).to_have_count(2)
    expect(page.locator("article").first).to_contain_text("Hydrating shampoo")
    plus=page.get_by_role("button",name="Add one Hydrating shampoo")
    minus=page.get_by_role("button",name="Remove one Hydrating shampoo")
    plus.press("Enter")
    expect(plus).to_be_focused()
    expect(page.locator("#basketLink")).to_have_text("Basket (3)")
    expect(page.locator("#total")).to_have_text("Total £36.00")
    page.locator("#basketLink").click()
    expect(page.locator("#reviewBasket")).to_have_text("3 items · Collection · £36.00")
    layout(page,width)
    page.locator("#basket").screenshot(path=out / f"basket-controls-{width}.png")
    add.evaluate("el=>{for(let i=0;i<100;i++)el.click()}")
    expect(page.locator("#basketLink")).to_have_text("Basket (99)")
    expect(plus).to_be_disabled()
    expect(add).to_be_disabled()
    minus.click()
    expect(plus).to_be_enabled()
    expect(add).to_be_enabled()
    page.get_by_role("button",name="Remove all Hydrating shampoo").click()
    expect(page.locator("#basketLink")).to_be_hidden()
    expect(page.locator("#checkout")).to_be_hidden()
    add.click()
    add.click()
    minus.click()
    expect(page.locator("#total")).to_have_text("Total £12.00")
    layout(page, width)
    expect(page.locator("#orderMethod")).to_have_value("collection")
    page.select_option("#orderMethod", "delivery")
    expect(page.locator("#total")).to_have_text("Total £12.00")
    layout(page, width)
    page.screenshot(path=out / f"subscriber-{width}.png", full_page=True)
    page.fill("#email", "buyer@example.test")
    page.fill("#password", "practice")
    page.fill("#query","Conditioner")
    identity.pop("expiresIn")
    page.click("#checkout button")
    expect(page.locator("#result")).to_contain_text("No order sent", timeout=2500)
    assert not attempts
    identity.update(expiresIn="3600")
    page.fill("#password","practice")
    page.click("#checkout button")
    expect(page.locator("#result")).to_contain_text("Order unconfirmed")
    page.click("#resetBrowse")
    expect(page.locator("#email")).not_to_be_editable()
    expect(page.locator("#password")).to_have_value("")
    expect(page.locator("#orderMethod")).to_be_disabled()
    expect(page.locator("#lines button")).to_have_count(3)
    expect(page.locator("#lines button:enabled")).to_have_count(0)
    expect(page.locator("#reviewBasket")).to_have_text("1 item · Simulated delivery · £12.00")
    expect(page.locator("article").first.locator("button[data-stock]")).to_be_disabled()
    page.get_by_role("button",name="View details for Hydrating shampoo").click()
    expect(page.locator("#detailAdd")).to_be_disabled()
    expect(page.locator("#detailRemove")).to_be_disabled()
    page.click("#closeDetails")
    layout(page,width)
    page.locator("#basket").screenshot(path=out / f"order-recovery-{width}.png")
    for wrong in [dict(expiresIn=0),dict(expiresIn=3600,localId="rival",idToken="other"),dict(localId="buyer",idToken=True)]:
        identity.update(wrong)
        page.fill("#password","practice")
        with page.expect_response("**/accounts:signInWithPassword?key=demo-key"):
            page.click("#checkout button")
        expect(page.locator("#checkout button")).to_be_enabled()
        expect(page.locator("#result")).to_contain_text("Order unconfirmed",timeout=2500)
        expect(page.locator("#email")).not_to_be_editable()
        assert len(attempts)==1
    page.locator("#basket").screenshot(path=out/f"shop-account-{width}.png")
    identity.update(localId="buyer",idToken="practice")
    page.fill("#password", "practice")
    page.get_by_text("Check order status", exact=True).click()
    expect(page.locator("#result")).to_contain_text(order_id(attempts[0]["key"])[:8])
    assert len(attempts) == 2
    expect(page.locator("#checkout")).to_be_hidden()
    add.click()
    page.select_option("#orderMethod","delivery")
    page.fill("#email","buyer@example.test")
    page.fill("#password","practice")
    page.click("#checkout button")
    expect(page.locator("#result")).to_contain_text("Order unconfirmed")
    for _ in range(2):
        page.fill("#password","practice")
        with page.expect_response("**/api/business-shop"):
            page.click("#checkout button")
        expect(page.locator("#checkout button")).to_have_text("Check order status",timeout=2500)
        expect(page.locator("#result")).to_contain_text("Order unconfirmed",timeout=2500)
        expect(page.locator("#orderMethod")).to_be_disabled()
    page.locator("#basket").screenshot(path=out/f"shop-lookup-{width}.png")
    page.fill("#password","practice")
    page.click("#checkout button")
    expect(page.locator("#result")).to_contain_text("No matching order found")
    expect(page.locator("#checkout button")).to_have_text("Place practice order")
    page.fill("#password","practice")
    page.click("#checkout button")
    expect(page.locator("#result")).to_contain_text(order_id(attempts[2]["key"])[:8])
    assert len(attempts)==7 and attempts[-1]==attempts[2]
    expect(page.locator("#checkout")).to_be_hidden()
    page.click("#tracking summary")
    identity.update(idToken=" ")
    page.fill("#lookup input[type=email]", "buyer@example.test")
    page.fill("#lookup input[type=password]", "practice")
    page.click("#lookup button")
    expect(page.locator("#receipts")).to_contain_text("Unable to load orders")
    expect(page.locator("#lookup input[type=password]")).to_have_value("")
    identity.update(idToken="practice",expiresIn="3601")
    page.fill("#lookup input[type=email]", "buyer@example.test")
    page.fill("#lookup input[type=password]", "practice")
    page.click("#lookup button")
    expect(page.locator("#receipts")).to_contain_text("Unable to load orders")
    identity.update(expiresIn=60)
    page.fill("#lookup input[type=email]", "buyer@example.test")
    page.fill("#lookup input[type=password]", "practice")
    page.click("#lookup button")
    expect(page.locator("#receipts")).to_contain_text("fulfilled")
    expect(page.locator(".orderStage")).to_have_text("Ready for collection")
    waiting=page.locator("#receipts section").nth(1)
    expect(waiting).to_contain_text("Preparing")
    expect(waiting.locator(".returnCase")).to_have_count(0)
    page.get_by_text("Show outstanding orders (1)",exact=True).click()
    expect(page.locator("#receipts section:visible")).to_have_count(1)
    expect(waiting).to_be_visible()
    layout(page,width)
    page.locator("#receipts").screenshot(path=out / f"outstanding-{width}.png")
    page.get_by_text("Show all orders",exact=True).click()
    expect(page.locator("#receipts section:visible")).to_have_count(3)
    waiting.screenshot(path=out / f"collection-ready-{width}.png")
    expect(page.locator("#lookup input[type=password]")).to_have_value("")
    layout(page, width)
    with page.expect_download() as download:
        page.get_by_text("Download receipt",exact=True).first.click()
    receipt = download.value.path().read_text()
    assert "Simulated delivery" in receipt
    assert "Order total £12.00" in receipt and "No payment collected" in receipt
    assert "buyer@example.test" not in receipt
    assert "Net paid £9.00" in receipt and "Refund · " in receipt
    expect(page.locator("#receipts")).to_contain_text("Other purchase")
    page.evaluate("window.print=()=>{window.printed=document.body.innerText}")
    page.emulate_media(media="print")
    page.get_by_text("Print receipt",exact=True).first.click()
    printed=page.evaluate("window.printed")
    assert "Sample Cuts" in printed and "Net paid £9.00" in printed
    assert "Other purchase" not in printed and "Download receipt" not in printed
    expect(page.locator("#shopPrint")).to_have_count(0)
    page.emulate_media(media="screen")
    assert "Request refund" not in printed
    expect(page.get_by_text("Request refund",exact=True)).to_have_count(1)
    page.locator(".returnCase input").fill("0")
    expect(page.get_by_text("Request refund",exact=True)).to_be_disabled()
    page.locator(".returnCase input").fill("1")
    page.locator(".returnCase select").select_option("Damaged")
    expect(page.locator(".returnCase")).to_contain_text("Requested value £12.00")
    page.get_by_text("Request refund",exact=True).click()
    expect(page.locator("#receipts")).to_contain_text("Refund request")
    expect(page.locator("#receipts")).to_contain_text("No refund issued here")
    layout(page,width)
    page.screenshot(path=out / f"receipt-{width}.png", full_page=True)
    page.get_by_text("Join practice rewards", exact=True).click()
    expect(page.locator("#myRewards")).to_contain_text("7 points available · VIP")
    layout(page,width)
    page.locator("#myRewards").screenshot(path=out / f"customer-rewards-{width}.png")
    page.get_by_text("Leave practice rewards", exact=True).click()
    expect(page.locator("#myRewards")).to_contain_text("Join practice rewards")
    if width==390:
        selected = dict(kind="refund",status="requested",requestedAt=1797010000000,
                        quantities=[1],amount=1200,reason="Damaged",
                        selected=[dict(name="Sample order",price=1200,quantity=1)])
        for patch in [dict(returnCase={**selected,"amount":1000}),
                      dict(returnCase={**selected,"quantities":[2]}),
                      dict(returnCase={**selected,"selected":[dict(name="Other",price=1200,quantity=1)]}),
                      dict(returnCase={**selected,"queuedAt":1797010000001}),
                      dict(returnCase={**selected,"status":"approved","reviewedAt":1797000000000}),
                      dict(returnCase={**selected,"refundStatus":"confirmed","refundAt":1797010000002}),
                      dict(total=1201),dict(id="invalid"),dict(status="unknown"),dict(lines=[]),
                      dict(lines=[dict(name="Item",quantity="1",price=1200)]),dict(readyAt=1797000000000),
                      dict(resolvedAt=1796999999999),dict(payment=dict(paid=1200,refunded=1201,history=None)),
                      dict(payment=dict(paid=1200,refunded=300,history=[dict(at=1797010000000,amountMinor=100)]))]:
            damaged_orders.append(patch)
            page.fill("#lookup input[type=email]", "buyer@example.test")
            page.fill("#lookup input[type=password]", "practice")
            page.click("#lookup button")
            expect(page.locator("#receipts")).to_contain_text("Unable to load orders")
            expect(page.locator("#receipts section")).to_have_count(0)
            expect(page.locator("#myRewards")).to_be_empty()
            assert not damaged_orders
    order_faults.extend(["lost","newer","tie","duplicate","bad-total","valid"])
    page.fill("#lookup input[type=email]", "buyer@example.test")
    page.fill("#lookup input[type=password]", "practice")
    page.click("#lookup button")
    expect(page.locator("#receipts section")).to_have_count(25)
    page.get_by_text("Show older orders",exact=True).click()
    retry = page.get_by_text("Retry older orders",exact=True)
    for remaining in (5,4,3,2,1):
        expect(retry).to_be_enabled()
        assert len(order_faults)==remaining
        expect(page.locator("#receipts section")).to_have_count(25)
        expect(page.locator("#receipts")).not_to_contain_text("Older order")
        retry.click()
    expect(page.locator("#receipts section")).to_have_count(27)
    expect(page.locator("#receipts section").last).to_contain_text("Older order")
    expect(retry).to_be_hidden()
    assert not order_faults
    layout(page,width)
    page.locator("#receipts section").last.screenshot(path=out / f"shop-older-order-{width}.png")
    order_faults.append("empty")
    page.fill("#lookup input[type=email]", "buyer@example.test")
    page.fill("#lookup input[type=password]", "practice")
    page.click("#lookup button")
    older = page.get_by_text("Show older orders",exact=True)
    older.focus()
    page.keyboard.press("Enter")
    end = page.get_by_text("No older orders to show.",exact=True)
    expect(end).to_be_focused()
    expect(older).to_be_hidden()
    expect(page.locator("#receipts section")).to_have_count(25)
    assert not order_faults
    layout(page,width)
    page.screenshot(path=out / f"shop-history-end-{width}.png")
    for denial in (401,403,404):
        order_faults.extend([503,denial])
        page.fill("#lookup input[type=email]", "buyer@example.test")
        page.fill("#lookup input[type=password]", "practice")
        page.click("#lookup button")
        expect(page.locator("#receipts section")).to_have_count(25)
        expect(page.locator("#myRewards")).to_contain_text("Join practice rewards")
        page.get_by_text("Show older orders",exact=True).click()
        expect(page.locator("#receipts section")).to_have_count(25)
        page.get_by_text("Retry older orders",exact=True).click()
        expect(page.locator("#receipts")).to_contain_text("Sign in again")
        expect(page.locator("#receipts section")).to_have_count(0)
        expect(page.locator("#myRewards")).to_be_empty()
        expect(page.locator("#lookup input[type=password]")).to_have_value("")
        assert not order_faults
    layout(page,width)
    page.locator("#tracking").screenshot(path=out / f"shop-history-reset-{width}.png")
    page.fill("#lookup input[type=email]", "buyer@example.test")
    page.fill("#lookup input[type=password]", "practice")
    page.click("#lookup button")
    expect(page.locator("#receipts")).to_contain_text("fulfilled")
    expect(page.locator("#myRewards")).to_contain_text("Join practice rewards")
    def sign_in_again():
        page.fill("#lookup input[type=email]", "buyer@example.test")
        page.fill("#lookup input[type=password]", "practice")
        page.click("#lookup button")
        expect(page.locator("#receipts")).to_contain_text("fulfilled")
        expect(page.locator("#myRewards")).to_contain_text("Join practice rewards")

    return_faults.append("Other")
    page.locator(".returnCase select").select_option("Damaged")
    page.get_by_text("Request refund",exact=True).click()
    expect(page.locator(".returnCase")).to_contain_text("Check your order history again")
    expect(page.locator(".returnCase")).not_to_contain_text("Awaiting review")
    assert not return_faults
    check = page.get_by_role("button",name="Check request status",exact=True)
    expect(check).to_be_visible()
    page.locator(".returnCase").screenshot(path=out / f"return-recovery-{width}.png")
    lookups.extend([dict(lookupId="a"*64,found=False),dict(lookupId="b"*64,found=True),dict(lookupId="a"*64,found=True)])
    for count in (1,2):
        check.click()
        expect(page.locator(".returnCase")).to_contain_text("Request still unconfirmed")
        expect(page.locator(".returnCase")).not_to_contain_text("Awaiting review")
        assert return_calls[-count:] == ["checkReturn"]*count
    check.click()
    expect(page.locator(".returnCase")).to_contain_text("Awaiting review")
    assert return_calls[-4:] == ["requestReturn"]+["checkReturn"]*3 and not lookups
    sign_in_again()
    return_faults.append("Other")
    page.locator(".returnCase select").select_option("Damaged")
    page.get_by_text("Request refund",exact=True).click()
    private_faults["checkReturn"] = 403
    check.click()
    expect(page.locator("#receipts")).to_contain_text("Order access ended")
    expect(page.locator("#receipts section")).to_have_count(0)
    expect(page.locator("#myRewards")).to_be_hidden()
    sign_in_again()
    # A delayed denial belongs only to the sign-in that sent the lookup.
    return_faults.append("Other")
    page.locator(".returnCase select").select_option("Damaged")
    page.get_by_text("Request refund",exact=True).click()
    private_faults["checkReturn"] = "hold"
    check.click()
    expect(page.locator(".returnCase")).to_contain_text("Checking request")
    sign_in_again()
    with page.expect_response(lambda response: response.status == 403):
        held_requests.pop().fulfill(status=403,json={"error":"Unavailable"})
    expect(page.locator("#receipts section")).to_have_count(3)
    expect(page.locator("#myRewards")).to_contain_text("Join practice rewards")
    expect(check).to_have_count(0)
    private_faults["joinRewards"] = "hold"
    page.get_by_text("Join practice rewards",exact=True).click()
    expect(page.locator("#myRewards")).to_contain_text("Checking practice rewards")
    sign_in_again()
    with page.expect_response(lambda response: response.status == 403):
        held_requests.pop().fulfill(status=403,json={"error":"Unavailable"})
    expect(page.locator("#receipts section")).to_have_count(3)
    expect(page.locator("#myRewards")).to_contain_text("Join practice rewards")
    for action,button,code in [("joinRewards","Join practice rewards",403),("requestReturn","Request refund",401)]:
        private_faults[action] = code
        page.get_by_text(button,exact=True).click()
        expect(page.locator("#receipts")).to_contain_text("Order access ended")
        expect(page.locator("#receipts section")).to_have_count(0)
        expect(page.locator("#myRewards")).to_be_empty()
        assert not private_faults
        layout(page,width)
        page.locator("#tracking").screenshot(path=out / f"shop-access-ended-{width}.png")
        sign_in_again()
    # Simulate a sleeping tab whose cleanup timer hasn't run yet.
    page.evaluate("() => {const now=Date.now; Date.now=()=>now()+60001}")
    page.get_by_text("Join practice rewards", exact=True).click()
    expect(page.locator("#myRewards")).to_be_empty()
    expect(page.locator("#receipts")).to_be_empty()
    page.click("#tracking summary")
    expect(page.locator("#myRewards")).to_be_empty()
    expect(page.locator("#receipts")).to_be_empty()
    page.get_by_role("checkbox",name="Save Hydrating shampoo for comparison").check()
    header_style="pearl"
    with_photo = True
    page.reload()
    expect(page.locator("#identity")).to_have_attribute("data-style","pearl")
    expect(page.locator("#identity canvas")).to_have_count(1)
    expect(page).to_have_title("Sample Cuts | Boustio Shop")
    assert page.locator("#identity canvas").evaluate("c=>[...c.getContext('2d').getImageData(64,36,1,1).data]")==[0,104,95,255]
    page.locator("#identity").screenshot(path=out / f"pearl-{width}.png")
    expect(page.locator("#savedCount")).to_have_text("Saved only (0)")
    expect(page.locator(".photo canvas")).to_have_count(1)
    expect(page.locator(".photo svg")).to_have_count(1)
    assert page.locator(".photo canvas").evaluate("c => [...c.getContext('2d').getImageData(64,64,1,1).data]") == [0,117,110,255]
    layout(page, width)
    page.screenshot(path=out / f"photo-shop-{width}.png", full_page=True)
    header_style="classic"
    with_photo=False
    page.reload()
    expect(page.locator("#identity .mark")).to_have_text("S")
    assert page.locator("#identity").get_attribute("data-style") is None
    product_url=base+"/shop/"+slug+"#product=care"
    page.goto(product_url)
    expect(modal).to_have_accessible_name("Hydrating shampoo")
    page.go_back()
    expect(modal).to_be_hidden()
    page.goto(product_url)
    page.reload()
    page.evaluate("Object.defineProperty(navigator,'clipboard',{value:{writeText:async()=>{throw Error()}}})")
    expect(modal).to_have_accessible_name("Hydrating shampoo")
    page.locator(".copyProduct").press("Enter")
    expect(page.get_by_label("Product preview address")).to_have_value(product_url)
    layout(page,width)
    assert page.get_by_label("Product preview address").evaluate("e=>e.scrollHeight<=e.clientHeight+1")
    modal.screenshot(path=out / f"linked-product-{width}.png")
    page.goto(base+"/shop/"+slug+"#product=missing")
    expect(modal).to_be_hidden()
    expect(page.locator(".notice")).to_contain_text("product is unavailable")
    expect(page.locator("#products article")).to_have_count(2)
    page.goto(base+"/shop/"+slug)
    page.locator("article").first.locator("button[data-stock]").click()
    page.fill("#email","buyer@example.test")
    page.fill("#password","practice")
    page.click("#checkout button")
    expect(page.locator("#result")).to_contain_text("Prices changed",timeout=4000)
    expect(page.locator("#total")).to_have_text("Total £15.00")
    expect(page.locator("#password")).to_have_value("")
    assert len(attempts)==9
    layout(page,width)
    page.locator("#basket").screenshot(path=out/f"shop-price-review-{width}.png")
    page.fill("#password","practice")
    page.click("#checkout button")
    expect(page.locator("#result")).to_contain_text("pending · £15.00")
    assert len(attempts)==10
    page.close()


def management_sessions(browser,width,height):
    page=browser.new_page(viewport={"width":width,"height":height})
    page.set_default_timeout(3000)
    base="http://127.0.0.1:5000"
    headers={"Access-Control-Allow-Origin":base,"Access-Control-Allow-Headers":"content-type",
             "Access-Control-Allow-Methods":"POST"}
    reads=[]
    def fixture(route):
        path=urlparse(route.request.url).path
        if path=="/manage/":
            return route.fulfill(path=root/"manage/index.html")
        if path.endswith(("signInWithPassword","signUp","/token")):
            return route.fulfill(headers=headers,json=reply)
        if path=="/api/customer-history":
            reads.append(route.request.headers.get("authorization"))
            return route.fulfill(json=dict(previewOnly=True,acceptingBookings=False,appointments=[]))
        return route.abort()
    page.route("**/*",fixture)
    page.goto(base+"/manage/")
    status=page.locator("#status")
    valid=dict(idToken="practice",refreshToken="renew",expiresIn="3600")
    for button,reply,expected in [
        ("#login",dict(idToken="practice"),"Account unavailable"),
        ("#signin",dict(valid,expiresIn=0),"Session unavailable"),
        ("#register",dict(valid,expiresIn=3601),"Registration outcome unknown"),
        ("#login",dict(valid,idToken=True),"Account unavailable"),
        ("#login",dict(valid,refreshToken=" "),"Account unavailable")]:
        page.click(button)
        expect(status).to_contain_text(expected)
        expect(page.locator("#refresh")).to_be_disabled()
    assert not reads
    reply=valid
    page.click("#login")
    expect(status).to_have_text("No appointments")
    reply=dict(id_token="new",expires_in="1.5",refresh_token="renew")
    page.click("#renew")
    expect(status).to_contain_text("Session expired")
    assert reads==["Bearer practice"]
    reply=valid
    page.click("#login")
    expect(status).to_have_text("No appointments")
    reply=dict(id_token="new",expires_in=3600,refresh_token="next")
    page.click("#renew")
    expect(status).to_have_text("No appointments")
    assert reads==["Bearer practice","Bearer practice","Bearer new"]
    page.screenshot(path=out/f"manage-session-{width}.png",full_page=True)
    # A suspended tab may resume after expiry before its timeout callback runs.
    page.evaluate("""() => {
        const send=window.fetch, now=Date.now
        window.fetch=async (url,options)=>{
            const response=await send(url,options)
            if(String(url).startsWith('/api/customer-history?')){
                window.fetch=send
                Date.now=()=>now()+3600001
            }
            return response
        }
    }""")
    page.click("#refresh")
    expect(status).to_contain_text("Session expired",timeout=2200)
    expect(page.locator("#history")).to_be_empty()
    expect(page.locator("#verify")).to_be_disabled()
    expect(page.locator("#renew")).to_be_disabled()
    assert reads==["Bearer practice","Bearer practice","Bearer new","Bearer new"]
    page.close()


def management_recovery(browser,width,height):
    page=browser.new_page(viewport={"width":width,"height":height})
    page.set_default_timeout(4000)
    base="http://127.0.0.1:5000"
    headers={"Access-Control-Allow-Origin":base,"Access-Control-Allow-Headers":"content-type",
             "Access-Control-Allow-Methods":"POST"}
    visit=dict(id="synthetic-visit",service="Cut and finish",staff="Alex",date="2026-12-10",
               serviceId="cut",staffId="alex",start="10:00",status="confirmed",revision=2)
    def fixture(route):
        path=urlparse(route.request.url).path
        if path=="/manage/":
            return route.fulfill(path=root/"manage/index.html")
        if path.endswith("signInWithPassword"):
            return route.fulfill(headers=headers,json=dict(localId="buyer",idToken="practice",expiresIn="3600"))
        if path=="/api/customer-history":
            if submitted and scenario=="offline":
                return route.fulfill(status=503,json={})
            row=visit.copy()
            if submitted and scenario not in ("refresh","new login"):
                row.update(revision=3,start="11:00")
                if scenario=="wrong time":
                    row.update(start="12:00")
                if scenario=="other":
                    row.update(id="synthetic-other")
                if scenario=="cancel":
                    row.update(status="cancelled",start="10:00")
            return route.fulfill(json=dict(previewOnly=True,acceptingBookings=False,appointments=[row]))
        if path=="/api/availability":
            return route.fulfill(json=dict(previewOnly=True,acceptingBookings=False,**availability))
        if path=="/api/synthetic-manage":
            assert not submitted
            submitted.append(route.request.post_data_json)
            if scenario in ("refresh","new login"):
                held.append(route)
                return
            return route.fulfill(json=dict(synthetic=True,acceptingBookings=False,revision=2 if scenario=="stale" else 3))
        return route.abort()
    page.route("**/*",fixture)
    for scenario in ("offline","wrong time","other","stale","move","cancel","refresh","new login"):
        held=[]
        submitted=[]
        availability=dict(slug="kody-blends",slots=["11:00"])
        if scenario=="move":
            availability["slug"]="demo-boustio"
        page.goto(base+"/manage/?slug=kody-blends")
        page.fill("#email","buyer@example.test")
        page.fill("#password","practice")
        page.click("#login")
        action="Cancel" if scenario=="cancel" else "Reschedule"
        page.get_by_text(action+" preview",exact=True).click()
        confirm=page.get_by_text("Confirm "+action.lower()+" test appointment",exact=True)
        if scenario=="move":
            proposed=page.get_by_label("Proposed date")
            times=page.get_by_label("Proposed time").locator("option")
            def check_rejected():
                expect(page.locator("#preview")).to_contain_text("Could not load times",timeout=1500)
                expect(confirm).to_be_disabled()
                expect(times).to_have_count(0)
                assert not submitted
            check_rejected()
            layout(page,width)
            page.screenshot(path=out/f"customer-availability-{width}.png",full_page=True)
            for invalid in [["11:00","11:00"],["11:00","24:00"],[["11:00"]]]:
                availability=dict(slug="kody-blends",slots=invalid)
                proposed.dispatch_event("change")
                check_rejected()
            availability=dict(slug="kody-blends",slots=["11:00"])
            proposed.dispatch_event("change")
            expect(times).to_have_count(1)
        if scenario in ("refresh","new login"):
            page.evaluate("""() => {
                const send=window.fetch
                window.fetch=(url,options)=>{
                    const response=send(url,options)
                    if(String(url).startsWith('/api/synthetic-manage')){
                        window.pendingChange=response
                        window.fetch=send
                    }
                    return response
                }
            }""")
            with page.expect_request("**/api/synthetic-manage"):
                confirm.click()
            if scenario=="refresh":
                page.click("#refresh")
            else:
                page.click("#signout")
                page.fill("#password","practice")
                page.click("#login")
            expect(page.locator("#history article")).to_have_count(1)
            expect(page.locator("#preview")).to_be_hidden()
            held.pop().fulfill(status=401,json={})
            assert page.evaluate("async()=> (await window.pendingChange).status")==401
            assert len(submitted)==1
            if scenario=="refresh":
                expect(page.locator("#status")).to_contain_text("Session expired",timeout=1800)
                expect(page.locator("#history")).to_be_empty()
                expect(page.locator("#preview")).to_be_empty()
                expect(page.locator("#refresh")).to_be_disabled()
                layout(page,width)
                page.screenshot(path=out/f"session-rejected-{width}.png",full_page=True)
            else:
                expect(page.locator("#status")).to_contain_text("Appointment history loaded")
                expect(page.locator("#history article")).to_have_count(1)
                expect(page.locator("#refresh")).to_be_enabled()
            continue
        confirm.click()
        if scenario=="stale":
            expect(page.locator("#preview")).to_contain_text("Change not confirmed")
        else:
            expected={"offline":"History unavailable","move":"Test appointment rescheduled",
                      "cancel":"Test appointment cancelled"}.get(scenario,"Change not confirmed")
            expect(page.locator("#status")).to_contain_text(expected,timeout=2500)
        assert len(submitted)==1 and submitted[0]["revision"]==2 and submitted[0]["action"]==action.lower()
        if scenario=="wrong time":
            layout(page,width)
            page.screenshot(path=out/f"history-recovery-{width}.png",full_page=True)
    page.close()


def visit_summary(browser,width,height):
    page=browser.new_page(viewport={"width":width,"height":height})
    page.set_default_timeout(4000)
    slug="test-"+"b"*32
    tip_saved=False
    base="http://127.0.0.1:5000"
    def fixture(route):
        path=urlparse(route.request.url).path
        if path=="/manage/":
            return route.fulfill(path=root/"manage/index.html")
        if path.endswith("signInWithPassword"):
            return route.fulfill(headers={"Access-Control-Allow-Origin":base,"Access-Control-Allow-Headers":"content-type",
                "Access-Control-Allow-Methods":"POST"},json=dict(localId="buyer",idToken="practice",expiresIn="3600"))
        if path=="/api/customer-history":
            return route.fulfill(json=dict(previewOnly=True,acceptingBookings=False,appointments=[
                dict(id="visit",service="Cut and finish",staff="Alex",date="2026-12-10",start="10:00",status="confirmed")]))
        if path=="/api/appointment-summary":
            nonlocal tip_saved
            body=route.request.post_data_json
            assert body["slug"]==slug and body["id"]=="visit"
            assert route.request.headers["authorization"]=="Bearer practice"
            if "tipMinor" in body:
                tip_saved=True
                assert body["tipMinor"]==500 and body["version"]=="a"*64
            return route.fulfill(json=dict(synthetic=True,slug=slug,id="visit",total=6500,deposit=1625,balance=4875,
                transactions=[dict(kind="deposit",amountMinor=1625,at=1796904000000),
                    dict(kind="balance",amountMinor=4875,at=1796986800000)]+(
                    [dict(kind="balance",amountMinor=-500,at=1797163200000)] if tip_saved and "tipMinor" not in body else []),
                receipt="a"*16,business="Sample Studio",date="2026-12-10",start="10:00",
                refunds=500 if tip_saved and "tipMinor" not in body else 0,tips=0,outstanding=0,
                checkedAt=1797163200000,eligible=not tip_saved,review=tip_saved and "tipMinor" not in body,
                version="b"*64 if tip_saved and "tipMinor" not in body else "a"*64,selected=500 if tip_saved else None))
        return route.abort()
    page.route("**/*",fixture)
    page.goto(base+"/manage/?slug="+slug)
    page.fill("#email","buyer@example.test")
    page.fill("#password","practice")
    page.click("#login")
    page.get_by_role("button",name="Payment summary").click()
    expect(page.locator("#preview")).to_contain_text("£48.75")
    amount=page.locator(".tipBox input")
    expect(amount).to_have_value("")
    amount.fill("0.001")
    expect(page.locator(".tipBox button")).to_be_disabled()
    amount.fill("5.00")
    layout(page,width)
    page.locator("#preview").screenshot(path=out/f"visit-summary-{width}.png")
    page.locator(".tipBox button").click()
    expect(page.locator("#preview")).to_contain_text("£5.00 · No charge made")
    expect(page.locator(".tipBox")).to_have_count(0)
    with page.expect_download() as receipt:
        page.get_by_text("Download practice receipt").click()
    content=receipt.value.path().read_text()
    assert "Sample Studio" in content and "Net paid · £65.00" in content
    assert "£5.00" not in content and "buyer@example.test" not in content
    expect(page.locator("#preview")).to_contain_text("£60.00",timeout=10000)
    with page.expect_download() as revised:
        page.get_by_text("Download practice receipt").click()
    assert "Service refunds · £5.00" in revised.value.path().read_text()
    expect(page.locator(".transactions li")).to_have_count(3)
    expect(page.locator(".transactions li").last).to_contain_text("-£5.00")
    page.locator("#preview").screenshot(path=out/f"receipt-visit-{width}.png")
    page.emulate_media(media="print")
    expect(page.locator("#history")).to_be_hidden()
    expect(page.locator("#email")).to_be_hidden()
    expect(page.locator("#preview button").first).to_be_hidden()
    expect(page.locator(".tipChoice")).to_be_hidden()
    expect(page.locator(".brand")).to_contain_text("Boustio")
    if width==1280:
        page.pdf(path=out/"practice-receipt.pdf",format="A4",print_background=True)
    page.emulate_media(media="screen")
    page.click("#signout")
    expect(page.locator("#preview")).to_be_empty()
    page.close()


def booking_checkout(browser, width, height):
    offered=["10:00","11:00"]
    page = browser.new_page(viewport={"width":width,"height":height})
    page.set_default_timeout(4000)
    observe_private_fetches(page)
    base = "http://127.0.0.1:5000"
    slug = "test-" + "b"*32
    bad_session = False
    buyer = 'buyer'
    pending = []
    attempts = []
    def fixture(route):
        path = urlparse(route.request.url).path
        if path == "/book/"+slug:
            return route.fulfill(path=root / "book/index.html")
        if path == "/api/catalogue":
            return route.fulfill(json=dict(business=dict(name="Sample Studio",slug=slug,acceptingBookings=False),
                services=[dict(id="cut",name="Cut and finish",durationMinutes=60,price=65)],
                staff=[dict(id="alex",name="Alex",serviceIds=["cut"])]))
        if path == "/api/availability":
            return route.fulfill(json=dict(slug=slug,previewOnly=True,acceptingBookings=False,slots=offered))
        if path.endswith("signInWithPassword"):
            return route.fulfill(headers={"Access-Control-Allow-Origin":base,"Access-Control-Allow-Headers":"content-type",
                "Access-Control-Allow-Methods":"POST"},json=dict(localId=buyer,idToken="practice",expiresIn="invalid" if bad_session else "3600"))
        if path == "/api/synthetic-booking":
            body=route.request.post_data_json
            assert route.request.headers["authorization"]=="Bearer practice"
            if body["checkout"]=="preview":
                return route.fulfill(json=dict(synthetic=True,acceptingBookings=False,quote=dict(totalMinor=6500,depositMinor=1625,version=2)))
            attempts.append(body["checkout"])
            if len(attempts)==1:
                return route.fulfill(status=412,json={})
            if len(attempts)>=3:
                pending.append(body)
                if len(pending)==1:
                    return route.abort()
                assert buyer == 'buyer' and pending[0] == body
                if len(pending)==2:
                    return route.fulfill(json=dict(synthetic=True,acceptingBookings=False,id="synthetic-unrelated"))
                if len(pending)==4:
                    return route.fulfill(status=410,json=dict(synthetic=True,acceptingBookings=False,status="cancelled"))
            return route.fulfill(json=dict(synthetic=True,acceptingBookings=False,id="synthetic-"+body["key"]))
        return route.fulfill(json={})
    page.route("**/*",fixture)
    page.goto(base+"/book/"+slug)
    page.select_option("#service","cut")
    page.select_option("#staff","alex")
    page.fill("#date",page.locator("#date").get_attribute("min"))
    page.select_option("#time","10:00")
    page.fill("#testEmail","buyer@example.test")
    delayed_login(page, "#testLogin", "#testResult", "Sign-in unavailable")
    expect(page.locator("#testConfirm")).to_be_disabled()
    page.fill("#testPassword","practice")
    page.click("#testLogin")
    expect(page.locator("#dueNow")).to_have_text("£16.25")
    expect(page.locator("#dueLater")).to_have_text("£48.75")
    layout(page,width)
    page.locator("#paymentReview").screenshot(path=out/f"checkout-{width}.png")
    page.select_option("#paymentChoice","full")
    expect(page.locator("#dueLater")).to_have_text("£0.00")
    for offered in [["10:00","10:00"],["10:00","25:00"],["10:00",1100],["11:00"]]:
        page.click("#testConfirm")
        expect(page.locator("#testResult")).to_contain_text("Booking not submitted",timeout=1500)
        expect(page.locator("#testConfirm")).to_be_enabled()
        assert not attempts
    page.locator("#testBooking").screenshot(path=out/f"final-availability-{width}.png")
    offered=["10:00","11:00"]
    # Expire the session after final slot lookup but before submission.
    page.evaluate("""() => {
        const send=window.fetch, now=Date.now
        window.fetch=async (url,options)=>{
            const response=await send(url,options)
            if(String(url).startsWith('/api/availability?')){
                window.fetch=send
                Date.now=()=>now()+3600001
            }
            return response
        }
    }""")
    page.click("#testConfirm")
    expect(page.locator("#testResult")).to_contain_text("Session expired")
    expect(page.locator("#testConfirm")).to_be_disabled()
    assert not attempts
    page.locator("#testBooking").screenshot(path=out/f"expired-{width}.png")
    page.fill("#testPassword","practice")
    page.click("#testLogin")
    expect(page.locator("#dueNow")).to_be_visible()
    page.select_option("#paymentChoice","full")
    page.click("#testConfirm")
    expect(page.locator("#testResult")).to_contain_text("terms changed")
    expect(page.locator("#testConfirm")).to_be_disabled()
    page.select_option("#time","11:00")
    page.click("#testConfirm")
    expect(page.locator("#testResult")).to_contain_text("confirmed")
    assert attempts==["full:2:6500:1625","required:2:6500:1625"]
    check_private_fetches(page)
    # Lose a response after submission. Another account must never inherit the retry.
    page.select_option("#time","10:00")
    page.click("#testConfirm")
    expect(page.locator("#testResult")).to_contain_text("outcome unknown")
    assert len(pending)==1
    key = "boustio-emulator-pending:" + slug
    saved = page.evaluate("key=>sessionStorage.getItem(key)",key)
    assert saved and 'practice' not in saved and 'buyer@example.test' not in saved
    page.reload()
    buyer = 'other'
    page.fill("#testEmail","other@example.test")
    page.fill("#testPassword","practice")
    page.click("#testLogin")
    expect(page.locator("#testResult")).to_have_text("Sign-in unavailable")
    expect(page.locator("#testConfirm")).to_be_disabled()
    assert page.evaluate("key=>sessionStorage.getItem(key)",key)==saved
    buyer = 'buyer'
    page.fill("#testEmail","buyer@example.test")
    # Even a self-consistent fingerprint cannot add arbitrary booking fields.
    page.evaluate("""key=>{
        const row=JSON.parse(sessionStorage.getItem(key))
        row.selection.extra='unexpected'
        row.fingerprint=JSON.stringify(row.selection)
        sessionStorage.setItem(key,JSON.stringify(row))
    }""",key)
    page.fill("#testPassword","practice")
    page.click("#testLogin")
    expect(page.locator("#testResult")).to_contain_text("Unable to verify the pending booking")
    expect(page.locator("#testConfirm")).to_be_disabled()
    assert len(pending)==1
    page.locator("#testBooking").screenshot(path=out/f"invalid-pending-{width}.png")
    page.evaluate("([key,saved])=>sessionStorage.setItem(key,saved)",[key,saved])
    page.fill("#testPassword","practice")
    page.click("#testLogin")
    expect(page.locator("#testResult")).to_contain_text("Pending booking recovered")
    page.click("#testConfirm")
    expect(page.locator("#testResult")).to_contain_text("outcome unknown")
    assert page.evaluate("key=>sessionStorage.getItem(key)",key)==saved
    expect(page.locator("#testConfirm")).to_have_text("Retry pending test booking")
    page.locator("#testBooking").screenshot(path=out/f"unmatched-receipt-{width}.png")
    page.click("#testConfirm")
    expect(page.locator("#testResult")).to_contain_text("confirmed")
    assert len(pending)==3 and pending[0]==pending[1]==pending[2]
    assert page.evaluate("key=>sessionStorage.getItem(key)",key) is None
    # A delayed client retries a booking that was subsequently cancelled.
    page.evaluate("([key,saved])=>sessionStorage.setItem(key,saved)",[key,saved])
    page.fill("#testPassword","practice")
    page.click("#testLogin")
    expect(page.locator("#testResult")).to_contain_text("Pending booking recovered")
    page.click("#testConfirm")
    expect(page.locator("#testResult")).to_contain_text("already cancelled")
    expect(page.locator("#testConfirm")).to_be_disabled()
    assert page.evaluate("key=>sessionStorage.getItem(key)",key) is None
    page.locator("#testBooking").screenshot(path=out/f"cancelled-retry-{width}.png")
    bad_session = True
    page.fill("#testPassword","practice")
    page.click("#testLogin")
    expect(page.locator("#testResult")).to_have_text("Sign-in unavailable")
    expect(page.locator("#testConfirm")).to_be_disabled()
    check_private_fetches(page)
    page.close()


def expense_movements(browser):
    source = (root / "business-setup/index.html").read_text()
    start = source.index("  if(data.expenseCategories?.length){")
    render = source[start:source.index("  heading('Expense records'", start)]
    page = browser.new_page()
    page.set_content("<!doctype html>" + source[source.index("<style"):source.index("</style>")+8] +
                     '<main id="financeLines" style="max-width:1030px;margin:auto;padding:12px"></main>')
    def draw(prior):
        return page.evaluate("""prior=>{
          const $=id=>document.getElementById(id),rows=[];
          $('financeLines').replaceChildren();
          const pounds=n=>(n/100).toLocaleString('en-GB',{style:'currency',currency:'GBP'});
          const s={income:400000,expenses:100000,input:0,net:300000};
          const data={comparison:{from:'2026-11-01',to:'2026-11-30',
            changes:[{key:'income',prior:380000},{key:'expenses',prior}]},
            expenseCategories:[
              {category:'Rent',amount:80000,prior:75000,change:5000,count:1,share:80},
              {category:'Supplies',amount:20000,prior:0,change:20000,count:2,share:20},
              {category:'Equipment',amount:0,prior:25000,change:-25000,count:0,share:0}]};
        """ + render + "return rows.find(r=>r[0]==='All categories');}", prior)
    assert draw(100000) == ["All categories",250,-250,0]
    expect(page.locator("#expenseMovement strong")).to_have_text(["+£250.00","-£250.00","£0.00"])
    for width in (375,820,1440):
        page.set_viewport_size({"width":width,"height":1100})
        assert page.evaluate("document.documentElement.scrollWidth<=innerWidth")
        page.locator("#expenseCategories").screenshot(path=out / f"movement-{width}.png")
    for prior in (None,99999):
        assert draw(prior) == ["All categories","","",""]
        expect(page.locator("#expenseMovement")).to_contain_text("unavailable")
    page.close()


with sync_playwright() as p:
    browser = p.chromium.launch(executable_path=os.getenv("CHROMIUM"))
    expense_movements(browser)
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
            management(page, width)
            reports_and_recovery(page, width)
            page.locator("a[href='/book/']:visible").first.click()
            expect(page.locator("#service")).to_be_enabled()
            expect(page.locator("#days button")).to_have_count(5)
            expect(page.locator("#slots button")).to_have_count(0)
            page.screenshot(path=out / f"customer-start-{width}.png", full_page=True)
            page.select_option("#service", "cut")
            page.select_option("#staff", "sam")
            page.fill("#date", "2026-12-15")
            page.select_option("#time", "10:00")
            expect(page.locator("#summary")).to_contain_text("not a confirmed or reserved appointment")
            expect(page.locator(".disabled-action")).to_be_disabled()
            expect(page.locator("#details")).to_contain_text("15 Dec 2026")
            expect(page.locator("#details")).to_contain_text("£20.00")
            expect(page.locator("#slots button")).to_have_attribute("aria-pressed", "true")
            page.screenshot(path=out / f"customer-selected-{width}.png", full_page=True)
            page.locator("#days button").last.click()
            expect(page.locator("#time")).to_have_value("")
            expect(page.locator("#details")).not_to_contain_text("10:00")
            page.locator("#slots button").first.click()
            expect(page.locator("#time")).to_have_value("10:00")
            expect(page.locator("#details")).to_contain_text("10:00")
            page.select_option("#service", "")
            expect(page.locator("#slots button")).to_have_count(0)
            expect(page.locator("#details")).not_to_contain_text("£20.00")
            expect(page.locator(".disabled-action")).to_be_disabled()
            layout(page, width)
        print(width, "passed", flush=True)
    page.goto(origin + "/")
    page.locator("a[href='/dashboard/']").click()
    expect(page.locator("#metrics")).to_be_visible()
    for size in [(1280, 900), (768, 1024), (390, 844), (320, 650)]:
        storefront(browser, *size)
        subscriber_page(browser, *size)
        booking_checkout(browser, *size)
        management_sessions(browser,*size)
        management_recovery(browser,*size)
        visit_summary(browser,*size)
        employee_reconnect(browser, *size)
        payment_preference(browser, *size)
        premium_controls(browser, *size)
    assert not errors, errors
    browser.close()


