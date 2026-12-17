package com.salonbook.pro

import org.json.JSONObject
import org.junit.Test
import org.junit.Assert.*

class EmployeeReadPreviewTest {
    @Test fun rejectedAndChangedSessionsClearPreviousData() {
        var session: Pair<String,String>? = "kody-blends" to "token"
        var online = true
        var mode = 0
        var shown: JSONObject? = null
        val reader = EmployeeReadPreview({session},{online}) { route,slug,_ ->
            if(mode==1) error("Forbidden")
            if(mode==2) session=null
            JSONObject().put("slug",slug).put("previewOnly",true).put("acceptingBookings",false)
                .put(if(route=="calendar") "appointments" else "customers",org.json.JSONArray())
        }
        for(route in listOf("calendar","customers")) {
            mode=0;session="kody-blends" to "token";online=true
            reader.refresh(route,{shown=null},{shown=it});assertNotNull(shown)
            mode=1
            reader.refresh(route,{shown=null},{shown=it});assertNull(shown)
            mode=0
            reader.refresh(route,{shown=null},{shown=it});assertNotNull(shown)
            mode=2
            reader.refresh(route,{shown=null},{shown=it});assertNull(shown)
            session="kody-blends" to "token";mode=0;online=false
            reader.refresh(route,{shown=null},{shown=it});assertNull(shown)
        }
    }

    @Test fun aLateResponseOrFailureCannotReplaceANewerRead() {
        for (route in listOf("calendar","customers")) for (fail in listOf(false,true)) {
            var shown: JSONObject? = null
            var latest = false
            lateinit var reader: EmployeeReadPreview
            fun refresh() = reader.refresh(route,{ shown=null },{ shown=it })
            reader = EmployeeReadPreview({ "kody-blends" to "test" },{ true }) { _,slug,_ ->
                val old = !latest
                if (old) {
                    latest = true
                    refresh()
                    if (fail) error("Interrupted")
                }
                JSONObject().put("slug",slug).put("previewOnly",true).put("acceptingBookings",false)
                    .put(if (route=="calendar") "appointments" else "customers",org.json.JSONArray())
                    .put("old",old)
            }
            refresh()
            assertEquals(false,shown?.get("old"))
        }
    }

    @Test fun noStaleOwnerPreferenceAfterSwitchOfflineOrFailure() {
        var session: Pair<String,String>? = "a" to "first"
        var online = true
        var shown: String? = "stale"
        var mode = "switch"
        var reads = 0
        val preview = OwnerPreferencePreview({session},{online}) { token ->
            reads++
            when (mode) {
                "switch" -> session = "b" to "second"
                "offline" -> online = false
                "lost" -> session = null
                "failed" -> error("Unavailable")
            }
            if (token == "first") "stripe" else "cash"
        }
        fun refresh() = preview.refresh({shown=null},{shown=it})
        refresh()
        assertNull(shown)
        mode = "normal"
        refresh()
        assertEquals("cash",shown)
        mode = "failed"
        refresh()
        assertNull(shown)
        mode = "offline"
        refresh()
        assertNull(shown)
        refresh()
        assertEquals(4,reads)
        online = true
        mode = "lost"
        refresh()
        refresh()
        assertNull(shown)
        assertEquals(5,reads)
    }

    @Test fun sessionOrConnectivityErrorsClearWithoutRequestAndAllowRecovery() {
        var mode = "session"
        var shown: String? = "stale"
        var reads = 0
        val current = SessionRead<String>({
            when (mode) {
                "session" -> error("Session unavailable")
                "blank" -> "business" to " "
                "empty" -> "" to "owner"
                else -> "business" to "owner"
            }
        },{ if (mode=="network") error("Connectivity unavailable") else true })
        for (scenario in listOf("session","network","blank","empty","ready")) {
            mode=scenario
            current.refresh({shown=null},{shown=it}) { reads++; "current" }
            if (mode=="ready") assertEquals("current",shown) else assertNull(shown)
        }
        assertEquals(1,reads)
    }

    @Test fun accountSwitchDuringConnectionCheckPreventsReadOrRender() {
        for (switchAt in listOf(1,2)) {
            var active = "first" to "owner"
            var checks = 0
            var reads = 0
            var shown: String? = "stale"
            val current = SessionRead<String>({active},{
                if (++checks==switchAt) active="second" to "other"
                true
            })
            fun refresh() = current.refresh({shown=null},{shown=it}) { reads++; it.first }
            refresh()
            assertNull(shown)
            assertEquals(switchAt-1,reads)
            refresh()
            assertEquals("second",shown)
        }
    }

    @Test fun refreshDuringFinalConnectionCheckCannotRepublishOldCalendar() {
        var checks = 0
        var reads = 0
        var shown: Int? = null
        lateinit var current: SessionRead<Int>
        fun refresh() = current.refresh({shown=null},{shown=it}) { ++reads }
        current=SessionRead({"business" to "owner"},{
            if (++checks==2) refresh()
            true
        })
        refresh()
        assertEquals(2,shown)
    }

    @Test fun offlineRefreshInvalidatesInFlightRequestEvenAfterReconnection() {
        val connected = java.util.concurrent.atomic.AtomicBoolean(true)
        val shown = java.util.concurrent.atomic.AtomicReference<String?>("stale")
        val started = java.util.concurrent.CountDownLatch(1)
        val resume = java.util.concurrent.CountDownLatch(1)
        val worker = java.util.concurrent.Executors.newSingleThreadExecutor()
        val current = SessionRead<String>({"business" to "owner"},{connected.get()})
        fun refresh(read: () -> String) = current.refresh({shown.set(null)},{shown.set(it)}) { read() }
        try {
            val pending = worker.submit {
                refresh {
                    started.countDown()
                    assertTrue(resume.await(5,java.util.concurrent.TimeUnit.SECONDS))
                    "old"
                }
            }
            assertTrue(started.await(5,java.util.concurrent.TimeUnit.SECONDS))
            connected.set(false)
            refresh { throw AssertionError("Offline read") }
            assertNull(shown.get())
            connected.set(true)
            resume.countDown()
            pending.get(5,java.util.concurrent.TimeUnit.SECONDS)
            assertNull(shown.get())
            refresh { "current" }
            assertEquals("current",shown.get())
        } finally {
            resume.countDown()
            worker.shutdownNow()
        }
    }

    private fun appointment(id: String) = JSONObject().put("id",id)
        .put("date","2032-02-29").put("start","09:00").put("end","09:45")
        .put("service","Styling").put("staff","Practice professional")
        .put("revision",0).put("status","confirmed")

    @Test fun onboardedCalendarRejectsOtherBusinessesAndOverlappingResponses() {
        val slug = "test-"+"a".repeat(32)
        val other = "test-"+"b".repeat(32)
        var token: String? = "first"
        var shown: JSONObject? = null
        var mode = "older"
        fun response(business: String, id: String) = JSONObject()
            .put("slug",business).put("synthetic",true).put("acceptingBookings",false)
            .put("appointments",org.json.JSONArray().put(appointment(id)))
        lateinit var reader: OnboardedCalendarReader
        fun refresh() = reader.refresh({shown=null},{shown=it})
        reader = OnboardedCalendarReader(slug,{token},{true}) {
            when (mode) {
                "older", "error" -> {
                    val fail = mode == "error"
                    mode = "newer"
                    refresh()
                    if (fail) error("Old read failed")
                    response(slug,"synthetic-old")
                }
                "foreign" -> response(other,"synthetic-other")
                "duplicate" -> response(slug,"synthetic-one").apply {
                    getJSONArray("appointments").put(appointment("synthetic-one"))
                }
                "switch" -> { token = "second"; response(slug,"synthetic-first") }
                else -> response(slug,"synthetic-new")
            }
        }
        for (scenario in listOf("older","error")) {
            mode = scenario
            refresh()
            assertEquals("synthetic-new",shown!!.getJSONArray("appointments").getJSONObject(0).getString("id"))
        }
        for (scenario in listOf("foreign","duplicate","switch")) {
            mode = scenario
            refresh()
            assertNull(shown)
        }
    }

    @Test fun interruptedCalendarRefreshClearsOldVisitUntilCancellationArrives() {
        val slug = "test-"+"a".repeat(32)
        val http = SharedBookingHttp()
        var shown: JSONObject? = null
        var reads = 0
        val rendered = mutableListOf<String>()
        val reader = OnboardedCalendarReader(slug,{"owner"},{true}) {
            assertNull(shown)
            val attempt = reads++
            val visit = appointment("synthetic-first").put("service","Café")
            if (attempt > 0) visit.put("revision",1).put("status","cancelled")
            val bytes = JSONObject().put("slug",slug).put("synthetic",true).put("acceptingBookings",false)
                .put("appointments",org.json.JSONArray().put(visit)).toString().toByteArray(Charsets.UTF_8)
            val stream = when (attempt) {
                1 -> bytes.copyOf(bytes.size/2).inputStream()
                2 -> throw java.net.SocketTimeoutException()
                else -> bytes.inputStream()
            }
            val length = if (attempt==3) bytes.size+1 else bytes.size
            singleReply(http.readReceipt(stream,length.toString()))
        }
        fun refresh() = reader.refresh({shown=null}) {
            val visit = it.getJSONArray("appointments").getJSONObject(0)
            rendered.add(visit.getString("status"))
            shown = visit
        }
        refresh()
        assertEquals("confirmed",shown?.getString("status"))
        repeat(3) {
            refresh()
            assertNull(shown)
            assertEquals(listOf("confirmed"),rendered)
        }
        refresh()
        assertEquals(5,reads)
        assertEquals(listOf("confirmed","cancelled"),rendered)
        assertEquals(1,shown?.getInt("revision"))
        assertEquals("Café",shown?.getString("service"))
    }

    @Test fun onboardedCalendarRejectsPartialAndPrivateRowsBeforeRendering() {
        val slug = "test-"+"a".repeat(32)
        var payload = JSONObject()
        var shown: JSONObject? = null
        val reader = OnboardedCalendarReader(slug,{"owner"},{true}) { payload }
        fun response() = JSONObject().put("slug",slug).put("synthetic",true).put("acceptingBookings",false)
            .put("appointments",org.json.JSONArray().put(appointment("synthetic-first")))
        fun refresh() = reader.refresh({shown=null},{shown=it})
        for ((key,value) in listOf("status" to "pending","revision" to -1,"revision" to "0",
                "date" to "2031-02-29","start" to "9:00","end" to "09:00","end" to "24:01",
                "staff" to " ","service" to JSONObject.NULL,"email" to "private@example.test",
                "owner" to "other","notes" to "private","batch" to "internal")) {
            payload = response()
            refresh()
            assertNotNull(shown)
            payload.getJSONArray("appointments").put(appointment("synthetic-second").put(key,value))
            refresh()
            assertNull(key,shown)
        }
        payload = response().put("customers",org.json.JSONArray())
        refresh()
        assertNull(shown)
        payload = response()
        payload.getJSONArray("appointments").getJSONObject(0).apply {
            put("status","cancelled")
            put("revision",2)
        }
        refresh()
        assertNotNull(shown)
    }

    @Test fun shopStockIsScopedToCurrentOwnerAndExcludesOrderAndCostData() {
        val slug = "test-"+"a".repeat(32)
        val other = "test-"+"b".repeat(32)
        var session: Pair<String,String>? = slug to "owner"
        var online = true
        var shown: OwnerStock? = null
        fun item() = JSONObject().put("id","care").put("name","Conditioner").put("price",1200)
            .put("threshold",3).put("salePrice",975).put("stock",4).put("visible",true)
        fun response() = JSONObject().put("slug",slug).put("owner",true).put("synthetic",true)
            .put("acceptingOrders",false).put("revision",5).put("listed",false)
            .put("products",org.json.JSONArray().put(item())).put("reserved",JSONObject().put("care",2))
            .put("costs",JSONObject().put("p_care",420)).put("pending","private")
        var data = response()
        var switch = false
        val reader = OwnerStockPreview({session},{online}) { business, token ->
            assertEquals(slug,business)
            assertEquals("owner",token)
            if (switch) session = other to "second"
            data
        }
        fun refresh() = reader.refresh({shown=null},{shown=it})
        refresh()
        val stock = shown!!
        assertEquals(OwnerStock(slug,5,false,listOf(StockItem("care","Conditioner",1200,975,4,2,true,3))),stock)
        assertEquals(975,stock.items.single().sellingPence)
        assertFalse(stock.toString().contains("private"))
        assertFalse(stock.toString().contains("420"))
        for (bad in listOf(response().put("slug",other),response().put("owner",false),
            response().put("synthetic",false),response().put("acceptingOrders",true),
            response().put("reserved",JSONObject().put("other",1)),response().put("revision",-1),
            response().apply { getJSONArray("products").put(item()) })) {
            data = bad
            refresh()
            assertNull(shown)
        }
        for ((field,value) in listOf("threshold" to -1,"threshold" to 10000,"threshold" to "3","salePrice" to 1200,"price" to "1200","visible" to "true","stock" to 9999)) {
            data = response()
            data.getJSONArray("products").getJSONObject(0).put(field,value)
            refresh()
            assertNull(shown)
        }
        data = response()
        data.getJSONArray("products").getJSONObject(0).remove("salePrice")
        refresh()
        assertEquals(1200,shown!!.items.single().sellingPence)
        online = false
        refresh()
        assertNull(shown)
        online = true
        switch = true
        refresh()
        assertNull(shown)
        session = null
        refresh()
        assertNull(shown)
    }

    @Test fun lowStockMatchesWebsiteThresholdAndOrderingWithoutSubtractingReservationsAgain() {
        val slug = "test-"+"b".repeat(32)
        val products = org.json.JSONArray()
        fun add(id:String, available:Int, threshold:Int) {
            products.put(JSONObject().put("id",id).put("name",id).put("stock",available)
                .put("threshold",threshold).put("price",500).put("visible",false))
        }
        add("at-limit",4,4)
        add("held",4,3)
        add("zero-only",1,0)
        add("sold-out",0,0)
        val data = JSONObject().put("slug",slug).put("owner",true).put("synthetic",true)
            .put("acceptingOrders",false).put("listed",true).put("revision",6)
            .put("products",products).put("reserved",JSONObject().put("held",2))
        var shown: OwnerStock? = null
        val reader = OwnerStockPreview({slug to "owner"},{true}) { _,_ -> data }
        reader.refresh({shown=null},{shown=it})
        assertEquals(listOf("sold-out","at-limit"),shown!!.lowStock.map { it.id })
        products.getJSONObject(0).remove("threshold")
        reader.refresh({shown=null},{shown=it})
        assertNull(shown)
    }

    @Test fun missingReservationsCannotMasqueradeAsZeroAfterARefresh() {
        val slug = "test-"+"d".repeat(32)
        val item = JSONObject().put("id","care").put("name","Care").put("price",950)
            .put("stock",3).put("threshold",2).put("visible",true)
        val data = JSONObject().put("slug",slug).put("owner",true).put("synthetic",true)
            .put("acceptingOrders",false).put("listed",true).put("revision",3)
            .put("products",org.json.JSONArray().put(item)).put("reserved",JSONObject().put("care",2))
        val reader = OwnerStockPreview({slug to "owner"},{true}) { _,_ -> data }
        var stock: OwnerStock? = null
        fun refresh() = reader.refresh({stock=null},{stock=it})
        refresh()
        assertEquals(2,stock!!.items.single().reserved)
        data.remove("reserved")
        refresh()
        assertNull(stock)
        for (value in listOf(0,-1,1.5,"2",JSONObject.NULL)) {
            data.put("reserved",JSONObject().put("care",value))
            refresh()
            assertNull(stock)
        }
        data.put("reserved",JSONObject())
        refresh()
        assertEquals(0,stock!!.items.single().reserved)
    }

    @Test fun ownerDepositEstimatesRespectWebsiteRulesAndClearAmbiguousSessions() {
        val slug = "test-"+"f".repeat(32)
        var session: Pair<String,String>? = slug to "owner"
        var online = true
        var switched = false
        val rules = org.json.JSONArray()
        val data = JSONObject().put("slug",slug).put("synthetic",true).put("percent",25)
            .put("version",0).put("rules",rules).put("services",org.json.JSONArray()
                .put(JSONObject().put("id","cut")).put(JSONObject().put("id","colour")))
        val reader = OwnerDepositPreview({session},{online}) { _,_ ->
            if (switched) session = slug to "replacement"
            data
        }
        var policy: OwnerDepositPolicy? = null
        fun refresh() = reader.refresh({policy=null},{policy=it})
        fun rule(scope:String,mode:String,value:Int) = JSONObject().put("scope",scope)
            .put("mode",mode).put("value",value)
        refresh()
        assertEquals(501,policy!!.estimatePence("cut",2002,null))
        assertEquals(25000000,policy!!.estimatePence("cut",99999999,true))
        assertNull(policy!!.estimatePence("missing",2500,true))
        assertNull(policy!!.estimatePence("cut",0,false))
        rules.put(rule("default","fixed",700)).put(rule("new","percent",50))
            .put(rule("service:colour","fixed",3000))
        refresh()
        assertEquals(700,policy!!.estimatePence("cut",2500,true))
        assertEquals(1250,policy!!.estimatePence("cut",2500,false))
        assertNull(policy!!.estimatePence("cut",2500,null))
        assertEquals(2500,policy!!.estimatePence("colour",2500,null))
        rules.put(rule("returning","percent",0))
        refresh()
        assertEquals(0,policy!!.estimatePence("cut",2500,true))
        for (invalid in listOf(rule("new","fixed",200),rule("service:unknown","fixed",10),
                rule("service:cut","fixed",0),rule("service:cut","percent",101))) {
            rules.put(4,invalid)
            refresh()
            assertNull(policy)
        }
        data.put("rules",org.json.JSONArray())
        for ((key,value) in listOf("percent" to "25","version" to -1,"synthetic" to false,"slug" to "other")) {
            val old = data.get(key)
            data.put(key,value)
            refresh()
            assertNull(policy)
            data.put(key,old)
        }
        refresh()
        assertNotNull(policy)
        online=false
        refresh()
        assertNull(policy)
        online=true
        switched=true
        refresh()
        assertNull(policy)
    }

    @Test fun manualReceiptsReconcileBeforeShowingOwnerTotals() {
        val slug = "test-"+"a".repeat(32)
        var session: Pair<String,String>? = slug to "token"
        var switch = false
        fun row(id:Int,kind:String,method:String,amount:Int) = JSONObject()
            .put("source",id.toString(16).padStart(64,'0')).put("version",1)
            .put("kind",kind).put("method",method).put("amount",amount).put("active",true)
        val sale = row(1,"appointment","cash",1200)
        val rows = org.json.JSONArray().put(sale).put(row(2,"shop","square",900))
            .put(row(3,"shop","bank",700).put("active",false).put("reason","duplicate").put("version",2))
        val methods = JSONObject().put("square",900).put("cash",1200)
        val categories = JSONObject().put("appointment",1200).put("shop",900)
        val data = JSONObject().put("slug",slug).put("currency","GBP").put("owner",true)
            .put("write",true).put("synthetic",true).put("verified",false).put("rows",rows)
            .put("byMethod",methods).put("byKind",categories).put("total",2100)
        val reader = OwnerReceiptPreview({session},{true}) { _,_ ->
            if (switch) session=null
            data
        }
        var visible: OwnerManualTotals? = null
        fun read(): OwnerManualTotals? {
            reader.refresh({visible=null},{visible=it})
            return visible
        }
        assertEquals(OwnerManualTotals(slug,1200,900,mapOf("cash" to 1200L,"square" to 900L),2,1),read())
        fun reject(obj: JSONObject,key:String,bad:Any) {
            val old = obj.get(key)
            obj.put(key,bad)
            assertNull(read())
            obj.put(key,old)
            assertNotNull(read())
        }
        reject(data,"total",2800)
        reject(data,"verified",true)
        reject(data,"currency","USD")
        reject(data,"owner",false)
        reject(data,"slug","another")
        reject(methods,"cash",1201)
        reject(categories,"shop",0)
        reject(sale,"amount","1200")
        reject(sale,"active","true")
        reject(sale,"source",rows.getJSONObject(1).get("source"))
        reject(sale,"method","unknown")
        reject(rows.getJSONObject(2),"reason","")
        switch=true
        assertNull(read())
    }

    @Test fun expenseComparisonRequiresMatchingWindowsAndIndependentTotals() {
        val slug = "test-"+"a".repeat(32)
        val start = java.time.LocalDate.parse("2026-03-28")
        val end = start.plusDays(1)
        val data = JSONObject().put("slug",slug).put("currency","GBP").put("verified",false).put("synthetic",true)
            .put("from",start.toString()).put("to",end.toString()).put("priorFrom","2026-03-26")
            .put("priorTo","2026-03-27").put("amount",3000000000L).put("prior",300)
        val rent = JSONObject().put("category","Rent").put("count",31).put("amount",3000000000L)
            .put("prior",0).put("change",3000000000L)
        val fees = JSONObject().put("category","Fees").put("count",0).put("amount",0)
            .put("prior",300).put("change",-300)
        data.put("categories",org.json.JSONArray().put(rent).put(fees))
        fun interval(day:String,priorDay:String,amount:Long,prior:Long) =
            JSONObject().put("from",day).put("to",day).put("priorFrom",priorDay).put("priorTo",priorDay)
                .put("amount",amount).put("prior",prior).put("difference",amount-prior)
        val last = interval("2026-03-29","2026-03-27",0,300)
        data.put("trend",org.json.JSONArray().put(interval("2026-03-28","2026-03-26",3000000000L,0)).put(last))
        var session: Pair<String,String>? = slug to "token"
        var online = true
        var visible: OwnerExpenses? = null
        val reader = OwnerExpensePreview({session},{online}) { _,_,_,_ -> data }
        fun read(): OwnerExpenses? {
            reader.refresh(start,end,{visible=null},{visible=it})
            return visible
        }
        assertEquals(2999999700L,requireNotNull(read()).totals.change)
        assertEquals(-300L,read()!!.categories.getValue("Fees").change)
        fun reject(row:JSONObject,key:String,bad:Any) {
            val old=row.get(key)
            row.put(key,bad)
            assertNull(read())
            row.put(key,old)
            assertNotNull(read())
        }
        reject(data,"slug","other")
        reject(data,"verified",true)
        reject(data,"prior",200)
        reject(data,"from","2026-03-27")
        reject(fees,"category","Rent")
        reject(rent,"count",1)
        reject(rent,"amount","3000000000")
        reject(fees,"change",300)
        reject(last,"priorFrom","2026-03-26")
        reject(last,"difference",0)
        last.put("prior",200).put("difference",-200)
        assertNull(read())
        last.put("prior",300).put("difference",-300)
        assertNotNull(read())
        online=false
        assertNull(read())
        online=true
        assertNotNull(read())
        session=null
        assertNull(read())
    }

    @Test fun reconciliationKeepsOverlappingFeeChecksSeparate() {
        val slug = "test-"+"f".repeat(32)
        fun group(total:Int,count:Int,percent:Any) = JSONObject()
            .put("total",total).put("count",count).put("percent",percent)
        val fees = group(2,1,50)
        val appointments = group(3,2,66.7)
        val orders = group(16,1,6.3)
        val groups = JSONObject().put("bookings",appointments).put("orders",orders).put("fees",fees)
        val visits = JSONObject().put("flagged",1).put("missing",1)
        val shop = JSONObject().put("refund_pending",1)
        val data = JSONObject().put("slug",slug).put("synthetic",true).put("verified",false)
            .put("from","").put("to","").put("groups",groups).put("bookingReasons",visits).put("orderReasons",shop)
        var session: Pair<String,String>? = slug to "token"
        var value: OwnerReconciliation? = null
        var switch = false
        val preview = OwnerReconciliationPreview({session},{true}) { _,_,_,_ ->
            if (switch) session=null
            data
        }
        fun read():OwnerReconciliation? {
            preview.refresh(null,null,{value=null},{value=it})
            return value
        }
        assertEquals(ReviewPopulation(2,1),requireNotNull(read()).fees)
        assertEquals(1,read()!!.orderReasons["refund_pending"])
        fun reject(row:JSONObject,key:String,bad:Any) {
            val old=row.get(key)
            row.put(key,bad)
            assertNull(read())
            row.put(key,old)
            assertNotNull(read())
        }
        reject(data,"slug","other")
        reject(data,"verified",true)
        reject(data,"to","2026-12-31")
        reject(fees,"total",3)
        reject(appointments,"count","2")
        reject(appointments,"percent",66.6)
        reject(appointments,"percent",java.math.BigDecimal("66.700000000000001"))
        for(row in listOf(data,groups,appointments,orders,fees)){
            row.put("unexpected",JSONObject().put("source","synthetic"))
            assertNull(read())
            row.remove("unexpected")
            assertNotNull(read())
        }
        reject(orders,"total",501)
        reject(shop,"refund_pending",2)
        data.put("orderReasons",JSONObject().put("intent_mismatch",1))
        assertEquals(1,read()!!.orderReasons["intent_mismatch"])
        data.put("orderReasons",shop)
        reject(data,"orderReasons",JSONObject().put("flagged",1))
        reject(data,"bookingReasons",JSONObject().put("missing",2))
        groups.put("orders",group(0,0,JSONObject.NULL))
        data.put("orderReasons",JSONObject())
        assertEquals(ReviewPopulation(0,0),read()!!.orders)
        reject(groups.getJSONObject("orders"),"percent",0)
        switch=true
        assertNull(read())
    }
}
