package com.salonbook.pro

import org.junit.Test
import org.junit.Assert.*
import org.junit.Assume.assumeTrue
import org.json.JSONObject
import java.net.HttpURLConnection
import java.net.URL

class OnboardedCalendarRuntimeTest {
    // Deliver the pre-undo page last, after an offline refresh and reconnect.
    // Exercise the stale-cursor fallback without depending on thread scheduling.
    private fun checkHistoryReconnect(slug:String, before:JSONObject, after:JSONObject) {
        val stale="ffffffff-ffff-4fff-8fff-ffffffffffff"
        var connected=true
        val reads=mutableListOf<String?>()
        val rendered=mutableListOf<ImportHistoryPage>()
        var visible:ImportHistoryPage?=null
        lateinit var reader:ImportHistoryReader
        fun refresh(cursor:String?)=reader.refresh(cursor,{visible=null},{visible=it;rendered.add(it)})
        reader=ImportHistoryReader({slug to "fixture"},{connected}) { _,_,cursor ->
            reads.add(cursor)
            if(cursor==stale)throw HistoryCursorConflict()
            if(reads.size==2){
                connected=false
                refresh(null)
                assertNull(visible)
                assertEquals(2,reads.size)
                connected=true
                refresh(null)
                before
            }else after
        }
        refresh(stale)
        assertEquals(listOf(stale,null,null),reads)
        assertEquals(1,rendered.size)
        assertSame(after,requireNotNull(visible).data)
        assertFalse(rendered.single().restarted)
    }

    @Test fun websiteAppointmentLifecycle() {
        val owner = System.getenv("BOUSTIO_ONBOARD_OWNER")
        assumeTrue(owner != null)
        val customer = requireNotNull(System.getenv("BOUSTIO_ONBOARD_CUSTOMER"))
        val slug = requireNotNull(System.getenv("BOUSTIO_ONBOARD_SLUG"))
        val date = requireNotNull(System.getenv("BOUSTIO_TEST_DATE"))
        var token: String? = owner
        var online = true
        var snapshot: JSONObject? = null
        val reader = OnboardedCalendarReader(slug,{token},{online})
        fun refresh() = reader.refresh({snapshot=null},{snapshot=it})
        fun post(route:String, body:JSONObject, expected:Int, actor:String=customer, discard:Boolean=false):JSONObject {
            val c = URL("http://127.0.0.1:5000/api/"+route).openConnection() as HttpURLConnection
            try {
                c.instanceFollowRedirects=false; c.useCaches=false
                c.requestMethod="POST"; c.doOutput=true; c.connectTimeout=5000; c.readTimeout=5000
                c.setRequestProperty("Authorization","Bearer "+actor)
                c.setRequestProperty("X-Boustio-Synthetic","emulator-test")
                c.setRequestProperty("Content-Type","application/json")
                SharedBookingHttp().writeSubmission(c,body.toString())
                assertEquals(expected,c.responseCode)
                if (discard || expected >= 400) return JSONObject()
                return JSONObject(SharedBookingHttp().readReceipt(c.inputStream,c.getHeaderField("Content-Length")))
            } finally { c.disconnect() }
        }
        refresh(); assertEquals(slug,snapshot!!.getString("slug"))
        assertEquals(0,snapshot!!.getJSONArray("appointments").length())
        val booking=JSONObject().put("slug",slug).put("service","initial-service").put("staff","initial-staff").put("date",date).put("start","09:00").put("key","native-onboard")
        // Recover the creation from the owner's calendar before replaying the original key.
        post("synthetic-booking",booking,201,discard=true)
        refresh()
        val created=snapshot!!.getJSONArray("appointments")
        assertEquals(1,created.length())
        val id=created.getJSONObject(0).getString("id")
        assertEquals("synthetic-native-onboard",id)
        assertEquals(0,created.getJSONObject(0).getInt("revision"))
        assertEquals(id,post("synthetic-booking",booking,200).getString("id"))
        refresh(); assertEquals(1,snapshot!!.getJSONArray("appointments").length())
        assertEquals(id,snapshot!!.getJSONArray("appointments").getJSONObject(0).getString("id"))
        online=false;refresh();assertNull(snapshot)
        online=true;refresh();assertNotNull(snapshot)
        val change=JSONObject().put("slug",slug).put("id",id).put("action","reschedule").put("revision",0).put("date",date).put("start","10:00")
        post("synthetic-manage",change,200,discard=true)
        online=false;refresh();assertNull(snapshot)
        online=true;refresh()
        val moved=snapshot!!.getJSONArray("appointments").getJSONObject(0)
        assertEquals(id,moved.getString("id"))
        assertEquals(1,moved.getInt("revision"))
        assertEquals("10:30",moved.getString("end"))
        post("synthetic-manage",change,409)
        post("synthetic-manage",JSONObject(change.toString()).put("start","11:00"),409)
        post("synthetic-booking",booking,409)
        refresh();assertEquals("10:00",snapshot!!.getJSONArray("appointments").getJSONObject(0).getString("start"))
        // Recover a missed manual receipt response by reading the same owner's ledger.
        run {
            val ledgerOwner = requireNotNull(owner)
            var receiptSession: Pair<String,String>? = slug to ledgerOwner
            var totals: OwnerManualTotals? = null
            val receipts = OwnerReceiptPreview({receiptSession},{online})
            fun readTotals(): OwnerManualTotals? {
                receipts.refresh({totals=null},{totals=it})
                return totals
            }
            val query = JSONObject().put("slug",slug).put("action","read")
            val choices = post("manual-payments",query,200,ledgerOwner).getJSONArray("choices")
            assertEquals(1,choices.length())
            val source = choices.getJSONObject(0).getString("source")
            val record = JSONObject().put("slug",slug).put("action","record").put("version",0)
                .put("source",source).put("amount",1250).put("method","cash")
            post("manual-payments",record,200,ledgerOwner,discard=true)
            assertEquals(OwnerManualTotals(slug,1250,0,mapOf("cash" to 1250L),1,0),readTotals())
            online=false
            assertNull(readTotals())
            online=true
            post("manual-payments",record,409,ledgerOwner)
            assertEquals(1250L,requireNotNull(readTotals()).total)
            val correction = JSONObject().put("slug",slug).put("action","void").put("version",1)
                .put("source",source).put("reason","wrong_amount")
            post("manual-payments",correction,200,ledgerOwner,discard=true)
            post("manual-payments",correction,409,ledgerOwner)
            assertEquals(OwnerManualTotals(slug,0,0,emptyMap(),0,1),readTotals())
            // Re-open the same sale after voiding. Lose the replacement response too.
            val reopened = post("manual-payments",query,200,ledgerOwner).getJSONArray("choices")
            assertEquals(1,reopened.length())
            val choice = reopened.getJSONObject(0)
            assertEquals(source,choice.getString("source"))
            assertEquals(2,choice.getInt("version"))
            val replacement = JSONObject(record.toString()).put("version",choice.getInt("version"))
                .put("amount",1350).put("method","bank")
            post("manual-payments",replacement,200,ledgerOwner,discard=true)
            online=false
            assertNull(readTotals())
            online=true
            val corrected = OwnerManualTotals(slug,1350,0,mapOf("bank" to 1350L),1,0)
            assertEquals(corrected,readTotals())
            for (stale in listOf(record,correction,replacement)) {
                post("manual-payments",stale,409,ledgerOwner)
            }
            val recovered = post("manual-payments",query,200,ledgerOwner)
            assertEquals(0,recovered.getJSONArray("choices").length())
            val rows = recovered.getJSONArray("rows")
            assertEquals(1,rows.length())
            assertEquals(source,rows.getJSONObject(0).getString("source"))
            assertEquals(3,rows.getJSONObject(0).getInt("version"))
            assertEquals(corrected,readTotals())
            println("Verified Android manual receipt replacement after lost replies and stale retries")
            receiptSession=null
            assertNull(readTotals())
        }
        val cancel=JSONObject().put("slug",slug).put("id",id).put("action","cancel").put("revision",1)
        post("synthetic-manage",cancel,200,discard=true)
        refresh()
        assertEquals(2,snapshot!!.getJSONArray("appointments").getJSONObject(0).getInt("revision"))
        assertEquals(2,post("synthetic-manage",cancel,200).getInt("revision"))
        post("synthetic-booking",JSONObject(booking.toString()).put("start","10:00"),410)
        post("synthetic-manage",JSONObject(change.toString()).put("revision",2),409)
        refresh();assertEquals("cancelled",snapshot!!.getJSONArray("appointments").getJSONObject(0).getString("status"))
        // A different valid owner also gets HTTP 200. The previous view must still clear.
        val alternate = requireNotNull(System.getenv("BOUSTIO_ALTERNATE_OWNER"))
        val separate = requireNotNull(System.getenv("BOUSTIO_ALTERNATE_SLUG"))
        assertNotEquals(slug,separate)
        run {
            var business=slug
            var preference:String?=null
            val http=SharedBookingHttp()
            val reader=SessionRead<String>({token?.let { business to it }},{online})
            fun readChoice():String? {
                reader.refresh({preference=null},{preference=it}) { (selected,credential) ->
                    http.onboardedPreference(selected,credential)
                }
                return preference
            }
            assertEquals("later",readChoice())
            token=alternate
            assertNull(readChoice())
            business=separate
            assertEquals("square",readChoice())
            online=false
            assertNull(readChoice())
            online=true
            assertEquals("square",readChoice())
            token=null
            assertNull(readChoice())
            token=owner
            assertNull(readChoice())
            business=slug
            assertEquals("later",readChoice())
        }
        token=alternate
        refresh()
        assertNull(snapshot)
        val second = OnboardedCalendarReader(separate,{token},{online})
        second.refresh({snapshot=null},{snapshot=it})
        assertEquals(separate,snapshot!!.getString("slug"))
        assertEquals(0,snapshot!!.getJSONArray("appointments").length())
        // Read the same cursor contract as the website through Android's bounded transport.
        fun historyPage() = JSONObject().put("slug",slug).put("action","history").put("paged",true)
        val historyClient=SharedBookingHttp()
        val firstPage=historyClient.importHistoryPage(slug,requireNotNull(owner))
        val historyReader=ImportHistoryReader({slug to owner},{online})
        var recoveredPage:ImportHistoryPage?=null
        historyReader.refresh("ffffffff-ffff-4fff-8fff-ffffffffffff",{recoveredPage=null},{recoveredPage=it})
        assertTrue(requireNotNull(recoveredPage).restarted)
        assertEquals(firstPage.getString("nextCursor"),recoveredPage!!.data.getString("nextCursor"))
        val firstRows=firstPage.getJSONArray("history")
        assertEquals(50,firstRows.length())
        val cursor=firstPage.getString("nextCursor")
        assertEquals(firstRows.getJSONObject(49).getString("token"),cursor)
        val older=historyPage().put("cursor",cursor)
        post("smart-import",older,403,alternate)
        post("smart-import",historyPage().put("slug",separate).put("cursor",cursor),409,alternate)
        post("smart-import",older,200,owner,discard=true)
        historyReader.refresh(cursor,{recoveredPage=null},{recoveredPage=it})
        assertFalse(requireNotNull(recoveredPage).restarted)
        val lastPage=recoveredPage!!.data
        assertTrue(lastPage.has("nextCursor") && lastPage.isNull("nextCursor"))
        assertEquals(1,lastPage.getJSONArray("history").length())
        val all=(0 until 50).map { firstRows.getJSONObject(it) }+lastPage.getJSONArray("history").getJSONObject(0)
        assertEquals((50 downTo 0).map { "00000000-0000-4000-8000-"+it.toString().padStart(12,'0') },
            all.map { it.getString("token") })
        assertTrue(all.none { it.getBoolean("canUndo") })
        assertTrue(all.last().getBoolean("undone"))
        assertEquals(1,all.count { it.getBoolean("undone") })
        // An exhausted continuation returns no rows. Recover the newest page once.
        historyReader.refresh(all.last().getString("token"),{recoveredPage=null},{recoveredPage=it})
        assertTrue(requireNotNull(recoveredPage).restarted)
        assertEquals(cursor,recoveredPage!!.data.getString("nextCursor"))
        assertEquals(50,recoveredPage!!.data.getJSONArray("history").length())
        // Use the website's practice import endpoint and read the result from Android.
        val source = JSONObject().put("name","Practice Client").put("email","practice@example.test")
            .put("date",date).put("start","11:00").put("service","Styling").put("staff","Test professional")
        fun batch(action: String) = JSONObject().put("slug",separate).put("action",action)
            .put("rows",org.json.JSONArray().put(source))
        fun submitBatch(body: JSONObject) = post("smart-import",body,200,alternate)
        fun importedRows(): org.json.JSONArray {
            second.refresh({snapshot=null},{snapshot=it})
            assertEquals(separate,snapshot!!.getString("slug"))
            return snapshot!!.getJSONArray("appointments")
        }
        // Simulate losing each successful response body without retrying the write.
        fun loseReply(body:JSONObject) = post("smart-import",body,200,alternate,discard=true)
        loseReply(batch("preview"))
        val preview = submitBatch(batch("recover"))
        assertTrue(preview.getBoolean("recovered"))
        assertFalse(preview.has("approved"))
        assertEquals(1,preview.getInt("appointments"))
        assertEquals(0,importedRows().length())
        val approval = preview.getString("token")
        val commit = batch("approve").put("token",approval)
        loseReply(commit)
        // Reopen Android history before issuing any further import write.
        // An offline view clears the other business's page without a request.
        var historyReads=0
        val reopenedHistory=ImportHistoryReader({separate to alternate},{online}) { businessId,identity,after ->
            historyReads++
            historyClient.importHistoryPage(businessId,identity,after)
        }
        fun reloadApproval()=reopenedHistory.refresh(null,{recoveredPage=null},{recoveredPage=it})
        assertNotNull(recoveredPage)
        online=false
        reloadApproval()
        assertNull(recoveredPage)
        assertEquals(0,historyReads)
        online=true
        reloadApproval()
        assertEquals(1,historyReads)
        val recoveredHistory=requireNotNull(recoveredPage)
        assertFalse(recoveredHistory.restarted)
        assertEquals(separate,recoveredHistory.data.getString("slug"))
        val approvedRows=recoveredHistory.data.getJSONArray("history")
        assertEquals(1,approvedRows.length())
        val firstApproval=approvedRows.getJSONObject(0)
        assertEquals(approval,firstApproval.getString("token"))
        assertTrue(firstApproval.getBoolean("canUndo"))
        assertFalse(firstApproval.getBoolean("undone"))
        assertEquals(1,firstApproval.getInt("appointments"))
        assertEquals(1,firstApproval.getInt("customers"))
        val firstApprovedAt=firstApproval.getLong("approvedAt")
        val recovered = submitBatch(batch("recover"))
        assertTrue(recovered.getBoolean("recovered"))
        assertTrue(recovered.getBoolean("approved"))
        assertEquals(1,recovered.getInt("appointments"))
        assertEquals(1,recovered.getInt("customers"))
        assertFalse(recovered.has("token"))
        assertTrue(submitBatch(commit).getBoolean("approved"))
        val visits = importedRows()
        assertEquals(1,visits.length())
        val imported = visits.getJSONObject(0)
        assertEquals("Styling",imported.getString("service"))
        assertEquals("Test professional",imported.getString("staff"))
        assertEquals(date,imported.getString("date"))
        assertEquals("11:00",imported.getString("start"))
        assertEquals("11:45",imported.getString("end"))
        assertEquals("confirmed",imported.getString("status"))
        for (field in listOf("owner","name","email","phone","notes","batch"))
            assertFalse(imported.has(field))
        token=owner
        refresh()
        assertEquals(1,snapshot!!.getJSONArray("appointments").length())
        assertEquals(id,snapshot!!.getJSONArray("appointments").getJSONObject(0).getString("id"))
        token=alternate
        val undo = JSONObject().put("slug",separate).put("action","undo").put("token",approval)
        fun importHistory(): JSONObject {
            val history = submitBatch(JSONObject().put("slug",separate).put("action","history")).getJSONArray("history")
            assertEquals(1,history.length())
            val paged=historyClient.importHistoryPage(separate,alternate)
            assertTrue(paged.has("nextCursor") && paged.isNull("nextCursor"))
            assertEquals(1,paged.getJSONArray("history").length())
            val current=paged.getJSONArray("history").getJSONObject(0)
            return history.getJSONObject(0).also {
                for(field in listOf("token","approvedAt","undone","undoneAt","canUndo","appointments","customers"))
                    assertEquals(it.get(field),current.get(field))
                assertEquals(approval,it.getString("token"))
                assertEquals(1,it.getInt("appointments"))
                assertEquals(1,it.getInt("customers"))
            }
        }
        val afterApprovalRetry=importHistory()
        assertTrue(afterApprovalRetry.getBoolean("canUndo"))
        assertEquals(firstApprovedAt,afterApprovalRetry.getLong("approvedAt"))
        post("smart-import",undo,403,requireNotNull(owner))
        assertEquals(1,importedRows().length())
        loseReply(undo)
        reloadApproval()
        assertEquals(2,historyReads)
        val afterUndo=requireNotNull(recoveredPage).data.getJSONArray("history")
        assertEquals(1,afterUndo.length())
        val closed=afterUndo.getJSONObject(0)
        assertEquals(approval,closed.getString("token"))
        assertEquals(firstApprovedAt,closed.getLong("approvedAt"))
        assertTrue(closed.getBoolean("undone"))
        assertFalse(closed.getBoolean("canUndo"))
        val undone = importHistory()
        assertEquals(closed.getLong("undoneAt"),undone.getLong("undoneAt"))
        println("Android history recovered lost import approval and undo before replay")
        assertTrue(undone.getBoolean("undone"))
        assertFalse(undone.getBoolean("canUndo"))
        assertTrue(submitBatch(undo).getBoolean("undone"))
        assertEquals(undone.getLong("undoneAt"),importHistory().getLong("undoneAt"))
        post("smart-import",batch("recover"),409,alternate)
        post("smart-import",commit,409,alternate)
        assertEquals(0,importedRows().length())
        // Identical rows in a later file position must not inherit this approval.
        val contact=JSONObject().put("name","Practice Client").put("email","practice@example.test")
            .put("date","").put("start","").put("service","").put("staff","")
        fun contactsBatch(action:String,stage:Int=0)=JSONObject().put("slug",separate)
            .put("action",action).put("version",2).put("skipExact",true).put("stage",stage)
            .put("rows",org.json.JSONArray().put(contact).put(contact))
        loseReply(contactsBatch("preview"))
        val contactsPreview=submitBatch(contactsBatch("recover"))
        assertEquals(1,contactsPreview.getInt("customers"))
        assertEquals("[3]",contactsPreview.getJSONArray("skipped").toString())
        val contactsKey=contactsPreview.getString("token")
        val contactsCommit=contactsBatch("approve").put("token",contactsKey)
        loseReply(contactsCommit)
        post("smart-import",contactsBatch("recover",1),409,alternate)
        post("smart-import",contactsBatch("approve",1).put("token",contactsKey),409,alternate)
        val contactsReceipt=submitBatch(contactsBatch("recover"))
        assertTrue(contactsReceipt.getBoolean("approved"))
        assertEquals("[3]",contactsReceipt.getJSONArray("skipped").toString())
        assertEquals(1,submitBatch(contactsCommit).getInt("customers"))
        fun contactCount()=submitBatch(JSONObject().put("slug",separate).put("action","contacts"))
            .getJSONArray("contacts").length()
        assertEquals(1,contactCount())
        assertEquals(0,importedRows().length())
        val revertContacts=JSONObject().put("slug",separate).put("action","undo").put("token",contactsKey)
        loseReply(revertContacts)
        assertTrue(submitBatch(revertContacts).getBoolean("undone"))
        post("smart-import",contactsBatch("recover"),409,alternate)
        assertEquals(0,contactCount())
        // Re-import the same diary. A delayed retry from the first session
        // cannot remove its replacement or make the old approval usable.
        run {
            loseReply(batch("preview"))
            val replacement=submitBatch(batch("recover")).getString("token")
            assertNotEquals(approval,replacement)
            loseReply(batch("approve").put("token",replacement))
            val replacementId=importedRows().getJSONObject(0).getString("id")
            assertTrue(submitBatch(undo).getBoolean("undone"))
            post("smart-import",commit,409,alternate)
            assertTrue(submitBatch(batch("recover")).getBoolean("approved"))
            val currentRows=importedRows()
            assertEquals(1,currentRows.length())
            assertEquals(replacementId,currentRows.getJSONObject(0).getString("id"))
            assertEquals(1,contactCount())
            val page=historyClient.importHistoryPage(separate,alternate)
            val receipts=page.getJSONArray("history")
            assertEquals(3,receipts.length())
            val byToken=(0 until receipts.length()).map { receipts.getJSONObject(it) }.associateBy { it.getString("token") }
            assertEquals(undone.getLong("undoneAt"),byToken.getValue(approval).getLong("undoneAt"))
            assertFalse(byToken.getValue(approval).getBoolean("canUndo"))
            assertTrue(byToken.getValue(replacement).getBoolean("canUndo"))
            val replacementUndo=JSONObject(undo.toString()).put("token",replacement)
            loseReply(replacementUndo)
            // A new reader must clear the previous diary while offline, then
            // reconcile the lost undo from history without submitting another write.
            val reopened=OnboardedCalendarReader(separate,{token},{online})
            fun reload() = reopened.refresh({snapshot=null},{snapshot=it})
            assertEquals(1,snapshot!!.getJSONArray("appointments").length())
            online=false
            reload()
            assertNull(snapshot)
            online=true
            fun reconciledUndo(): Long {
                reload()
                assertEquals(0,requireNotNull(snapshot).getJSONArray("appointments").length())
                val refreshed=SharedBookingHttp().importHistoryPage(separate,alternate)
                checkHistoryReconnect(separate,page,refreshed)
                val history=refreshed.getJSONArray("history")
                assertEquals(3,history.length())
                val records=(0 until history.length()).map { history.getJSONObject(it) }.associateBy { it.getString("token") }
                assertEquals(byToken.keys,records.keys)
                assertTrue(records.values.all { it.getBoolean("undone") && !it.getBoolean("canUndo") })
                val latest=records.getValue(replacement)
                assertEquals(byToken.getValue(replacement).getLong("approvedAt"),latest.getLong("approvedAt"))
                return latest.getLong("undoneAt")
            }
            val completedAt=reconciledUndo()
            assertEquals(0,contactCount())
            post("smart-import",batch("approve").put("token",replacement),409,alternate)
            assertTrue(submitBatch(replacementUndo).getBoolean("undone"))
            assertEquals(completedAt,reconciledUndo())
            assertEquals(0,importedRows().length())
            assertEquals(0,contactCount())
        }
        token=owner
        second.refresh({snapshot=null},{snapshot=it})
        assertNull(snapshot)
        refresh()
        val restored = snapshot!!.getJSONArray("appointments")
        assertEquals(1,restored.length())
        assertEquals(id,restored.getJSONObject(0).getString("id"))
        assertEquals(2,restored.getJSONObject(0).getInt("revision"))
        val buyer = requireNotNull(System.getenv("BOUSTIO_SHOP_BUYER"))
        var shopSession: Pair<String,String>? = separate to alternate
        var stock: OwnerStock? = null
        val stockReader = OwnerStockPreview({shopSession},{online})
        fun inventory(): OwnerStock? {
            stockReader.refresh({stock=null},{stock=it})
            return stock
        }
        fun action(name:String) = JSONObject().put("slug",separate).put("action",name)
        fun manage(body:JSONObject) = post("business-shop",body,200,alternate)
        val initial = requireNotNull(inventory())
        assertFalse(initial.listed)
        assertTrue(initial.items.isEmpty())
        assertEquals(0,initial.revision)
        val product = JSONObject().put("id","care").put("name","Conditioner").put("description","Shampoo")
            .put("price",1200).put("salePrice",975).put("visible",true).put("stock",4)
        manage(action("product").put("threshold",2).put("revision",0).put("product",product))
        manage(action("visibility").put("revision",1).put("listed",true))
        fun verifyStock(revision:Int, available:Int, reserved:Int) {
            val current = requireNotNull(inventory())
            assertEquals(separate,current.slug)
            assertTrue(current.listed)
            assertEquals(revision,current.revision)
            val item = current.items.single()
            assertEquals("care",item.id)
            assertEquals(2,item.threshold)
            assertEquals(available <= 2,current.lowStock.contains(item))
            assertEquals(975,item.sellingPence)
            assertEquals(available,item.available)
            assertEquals(reserved,item.reserved)
        }
        verifyStock(2,4,0)
        val line = JSONObject().put("id","care").put("quantity",2).put("price",975)
        val cart = action("checkout").put("method","collection").put("key",java.util.UUID.randomUUID().toString())
            .put("items",org.json.JSONArray().put(line))
        fun reserve() = post("business-shop",cart,200,buyer)
        fun lookup() = post("business-shop",JSONObject(cart.toString()).put("action","checkOrder"),200,buyer)
        assertFalse(lookup().getBoolean("found"))
        verifyStock(2,4,0)
        // Disconnect before consuming the response and recover by the original basket key.
        post("business-shop",cart,200,buyer,discard=true)
        val order = lookup()
        assertEquals(1950,order.getInt("total"))
        assertEquals("pending",order.getString("status"))
        verifyStock(3,2,2)
        assertEquals(order.getString("id"),reserve().getString("id"))
        verifyStock(3,2,2)
        val cancellation=action("resolve").put("revision",stock!!.revision)
            .put("status","cancelled").put("id",order.getString("id"))
        post("business-shop",cancellation,200,alternate,discard=true)
        online=false
        assertNull(inventory())
        online=true
        assertEquals("cancelled",lookup().getString("status"))
        verifyStock(4,4,0)
        // The original request and a conflicting fulfilment at the current
        // revision must both leave the released stock untouched.
        post("business-shop",cancellation,409,alternate)
        val fulfil=JSONObject(cancellation.toString()).put("revision",stock!!.revision).put("status","fulfilled")
        post("business-shop",fulfil,409,alternate)
        verifyStock(4,4,0)
        val changed = JSONObject(cart.toString())
        changed.getJSONArray("items").getJSONObject(0).put("quantity",1)
        post("business-shop",changed,409,buyer)
        for (late in listOf(lookup(),reserve())) {
            assertEquals(order.getString("id"),late.getString("id"))
            assertEquals("cancelled",late.getString("status"))
            assertEquals(1950,late.getInt("total"))
        }
        verifyStock(4,4,0)
        // A cancelled basket and a later sale have identical prices. Check
        // both the payment source and the totals, including after a retry.
        fun shopSource(id:String)=java.security.MessageDigest.getInstance("SHA-256")
            .digest((separate+":order:"+id).toByteArray()).joinToString("") { "%02x".format(it) }
        fun checkSales(count:Int){
            val view=manage(action("read"))
            val report=view.getJSONObject("report")
            assertEquals(1,report.getInt("cancelled"))
            assertEquals(0,report.getInt("pending"))
            assertEquals(count,report.getInt("fulfilled"))
            assertEquals(count*2,report.getInt("units"))
            assertEquals(count*1950,report.getInt("sales"))
            val current=view.getJSONObject("comparison").getJSONObject("current")
            assertEquals(count,current.getInt("orders"))
            assertEquals(count*1950,current.getInt("gross"))
            assertEquals(count*1950,view.getJSONObject("analytics").getInt("sales"))
        }
        val cancelledCash=action("record").put("source",shopSource(order.getString("id")))
            .put("version",0).put("method","cash").put("amount",1950)
        post("manual-payments",cancelledCash,409,alternate)
        checkSales(0)
        shopSession = separate to requireNotNull(owner)
        assertNull(inventory())
        shopSession = separate to buyer
        assertNull(inventory())
        shopSession = slug to owner
        assertTrue(requireNotNull(inventory()).items.isEmpty())
        shopSession = null
        assertNull(inventory())
        var policySession: Pair<String,String>? = separate to alternate
        var policy: OwnerDepositPolicy? = null
        val deposits = OwnerDepositPreview({policySession},{online})
        fun terms(): OwnerDepositPolicy? {
            deposits.refresh({policy=null},{policy=it})
            return policy
        }
        val initialTerms = requireNotNull(terms())
        assertEquals(0L,initialTerms.version)
        assertEquals(25,initialTerms.percent)
        val serviceId = "initial-service"
        assertEquals(625,initialTerms.estimatePence(serviceId,2500,null))
        fun rule(scope:String,mode:String,value:Int) =
            JSONObject().put("scope",scope).put("mode",mode).put("value",value)
        val overrides = org.json.JSONArray().put(rule("new","percent",50))
            .put(rule("returning","percent",0))
        val settings = JSONObject().put("slug",separate).put("action","setDeposit")
            .put("version",0).put("percent",35).put("rules",overrides)
        post("manual-payments",settings,403,owner)
        post("manual-payments",settings,403,buyer)
        post("manual-payments",settings,200,alternate,discard=true)
        online = false
        assertNull(terms())
        online = true
        val recoveredTerms = requireNotNull(terms())
        assertEquals(1L,recoveredTerms.version)
        assertEquals(35,recoveredTerms.percent)
        assertEquals(1250,recoveredTerms.estimatePence(serviceId,2500,false))
        assertEquals(0,recoveredTerms.estimatePence(serviceId,2500,true))
        assertNull(recoveredTerms.estimatePence(serviceId,2500,null))
        post("manual-payments",settings,409,alternate)
        overrides.put(rule("service:"+serviceId,"fixed",700))
        post("manual-payments",settings.put("version",1),200,alternate)
        val custom = requireNotNull(terms())
        assertEquals(2L,custom.version)
        for (returning in listOf(true,false,null)) {
            assertEquals(700,custom.estimatePence(serviceId,2500,returning))
        }
        policySession = separate to owner
        assertNull(terms())
        policySession = separate to buyer
        assertNull(terms())
        policySession = slug to owner
        assertEquals(25,requireNotNull(terms()).percent)
        policySession = null
        assertNull(terms())
        run {
            val day = java.time.LocalDate.parse(date)
            val key = java.util.UUID.randomUUID().toString()
            val cost = JSONObject().put("slug",separate).put("action","expense").put("key",key)
                .put("amount",1200).put("category","Rent").put("input",200).put("day",date)
            var expenseSession: Pair<String,String>? = separate to alternate
            val expenses = OwnerExpensePreview({expenseSession},{online})
            var visible: OwnerExpenses? = null
            fun costs(at: java.time.LocalDate): OwnerExpenses? {
                expenses.refresh(at,at,{visible=null},{visible=it})
                return visible
            }
            assertEquals(ExpensePair(0,0),requireNotNull(costs(day)).totals)
            post("manual-payments",cost,200,alternate,discard=true)
            online=false
            assertNull(costs(day))
            online=true
            post("manual-payments",cost,200,alternate)
            post("manual-payments",JSONObject(cost.toString()).put("amount",1300),409,alternate)
            assertEquals(ExpensePair(1200,0),requireNotNull(costs(day)).categories.getValue("Rent"))
            assertEquals(ExpensePair(0,1200),requireNotNull(costs(day.plusDays(1))).trend.single().totals)
            // Nine days produce four two-day intervals and one final day.
            // The same expense moves from the final current day into the prior range.
            for(offset in listOf(0L,9L)){
                val end=day.plusDays(offset)
                expenses.refresh(end.minusDays(8),end,{visible=null},{visible=it})
                val report=requireNotNull(visible)
                val expected=if(offset==0L) ExpensePair(1200,0) else ExpensePair(0,1200)
                assertEquals(expected,report.totals)
                assertEquals(expected,report.categories.getValue("Rent"))
                assertEquals(5,report.trend.size)
                assertEquals(ExpenseInterval(end,end,expected),report.trend.last())
                assertTrue(report.trend.dropLast(1).all { it.totals==ExpensePair(0,0) })
            }
            expenseSession=separate to owner
            assertNull(costs(day))
            expenseSession=separate to buyer
            assertNull(costs(day))
            expenseSession=slug to owner
            assertEquals(ExpensePair(0,0),requireNotNull(costs(day)).totals)
            expenseSession=separate to alternate
            val correction = JSONObject().put("slug",separate).put("action","voidExpense")
                .put("key",key).put("reason","incorrect")
            post("manual-payments",correction,200,alternate,discard=true)
            post("manual-payments",correction,200,alternate)
            post("manual-payments",cost,409,alternate)
            assertTrue(requireNotNull(costs(day)).categories.isEmpty())
            assertEquals(ExpensePair(0,0),requireNotNull(costs(day.plusDays(1))).totals)
            expenseSession=null
            assertNull(costs(day))
        }
        run {
            val day=java.time.LocalDate.parse(date)
            var reviewSession: Pair<String,String>? = slug to owner
            var shown: OwnerReconciliation? = null
            val reviews=OwnerReconciliationPreview({reviewSession},{online})
            fun exceptions(at:java.time.LocalDate?,until:java.time.LocalDate?=at):OwnerReconciliation? {
                reviews.refresh(at,until,{shown=null},{shown=it})
                return shown
            }
            val today=requireNotNull(exceptions(day))
            assertEquals(ReviewPopulation(1,1),today.bookings)
            assertEquals(mapOf("missing" to 1),today.bookingReasons)
            assertEquals(ReviewPopulation(0,0),today.fees)
            assertEquals(ReviewPopulation(0,0),today.orders)
            assertEquals(ReviewPopulation(0,0),requireNotNull(exceptions(day.plusDays(1))).bookings)
            // Open-ended filters include the boundary and exclude its neighbour.
            assertEquals(today.bookingReasons,requireNotNull(exceptions(null,day)).bookingReasons)
            assertEquals(today.bookingReasons,requireNotNull(exceptions(day,null)).bookingReasons)
            assertEquals(ReviewPopulation(0,0),requireNotNull(exceptions(null,day.minusDays(1))).bookings)
            assertEquals(ReviewPopulation(0,0),requireNotNull(exceptions(day.plusDays(1),null)).bookings)
            online=false
            assertNull(exceptions(day))
            online=true
            assertEquals(today.bookings,requireNotNull(exceptions(null)).bookings)
            reviewSession=separate to owner
            assertNull(exceptions(null))
            reviewSession=separate to buyer
            assertNull(exceptions(null))
            reviewSession=separate to alternate
            val empty=requireNotNull(exceptions(null))
            assertEquals(ReviewPopulation(0,0),empty.bookings)
            assertEquals(ReviewPopulation(0,0),empty.orders)

            // A separate sale consumes its reservation once, even if the owner loses the reply.
            shopSession=separate to alternate
            val saleCart=JSONObject(cart.toString()).put("key",java.util.UUID.randomUUID().toString())
            val saleId=post("business-shop",saleCart,200,buyer).getString("id")
            assertNotEquals(order.getString("id"),saleId)
            verifyStock(5,2,2)
            fun buyerReceipt():JSONObject {
                val history=post("business-shop",action("history").put("cursor",JSONObject.NULL),200,buyer)
                    .getJSONArray("history")
                return (0 until history.length()).map { history.getJSONObject(it) }
                    .single { it.getString("id")==saleId }
            }
            fun advance(stage:String, revision:Int)=action("advanceOrder").put("id",saleId)
                .put("stage",stage).put("revision",revision)
            fun recoverStage(stage:String, revision:Int):JSONObject {
                val edit=advance(stage,revision)
                post("business-shop",edit,200,alternate,discard=true)
                online=false
                assertNull(inventory())
                online=true
                post("business-shop",edit,409,alternate)
                post("business-shop",advance(stage,revision+1),409,alternate)
                verifyStock(revision+1,2,2)
                return buyerReceipt().also {
                    assertEquals("pending",it.getString("status"))
                    assertEquals("collection",it.getString("method"))
                    assertEquals(1950,it.getInt("total"))
                    assertFalse(it.has("payment"))
                }
            }
            post("business-shop",advance("ready",5),409,alternate)
            val preparing=recoverStage("preparing",5)
            val started=preparing.getLong("preparingAt")
            assertTrue(started>=preparing.getLong("createdAt"))
            assertFalse(preparing.has("readyAt"))
            val ready=recoverStage("ready",6)
            assertEquals(started,ready.getLong("preparingAt"))
            val readyAt=ready.getLong("readyAt")
            assertTrue(readyAt>=started)
            val complete=action("resolve").put("revision",7).put("id",saleId).put("status","fulfilled")
            post("business-shop",complete,200,alternate,discard=true)
            online=false
            assertNull(inventory())
            assertNull(exceptions(null))
            online=true
            val lookupSale=JSONObject(saleCart.toString()).put("action","checkOrder")
            for (request in listOf(lookupSale,saleCart)) {
                val recovered=post("business-shop",request,200,buyer)
                assertEquals(saleId,recovered.getString("id"))
                assertEquals("fulfilled",recovered.getString("status"))
                assertEquals(1950,recovered.getInt("total"))
            }
            post("business-shop",complete,409,alternate)
            post("business-shop",JSONObject(complete.toString()).put("revision",8).put("status","cancelled"),409,alternate)
            verifyStock(8,2,0)

            val collected=buyerReceipt()
            assertEquals("fulfilled",collected.getString("status"))
            assertEquals(started,collected.getLong("preparingAt"))
            assertEquals(readyAt,collected.getLong("readyAt"))
            assertTrue(collected.getLong("resolvedAt")>=readyAt)

            // Manual cash is not provider settlement evidence.
            val unresolved=requireNotNull(exceptions(null))
            assertEquals(ReviewPopulation(1,1),unresolved.orders)
            assertEquals(mapOf("missing" to 1),unresolved.orderReasons)
            val query=JSONObject().put("slug",separate).put("action","read")
            val sales=post("manual-payments",query,200,alternate).getJSONArray("choices")
            val choice=(0 until sales.length()).map { sales.getJSONObject(it) }.single { it.getString("kind")=="shop" }
            assertEquals(shopSource(saleId),choice.getString("source"))
            post("manual-payments",cancelledCash,409,alternate)
            checkSales(1)
            val cash=JSONObject().put("slug",separate).put("action","record").put("version",0)
                .put("source",choice.getString("source")).put("method","cash").put("amount",1950)
            post("manual-payments",JSONObject(cash.toString()).put("amount",1949),409,alternate)
            post("manual-payments",cash,200,alternate,discard=true)
            post("manual-payments",cash,409,alternate)
            val readerTotals=OwnerReceiptPreview({shopSession},{online})
            var saleTotals:OwnerManualTotals?=null
            readerTotals.refresh({saleTotals=null},{saleTotals=it})
            assertEquals(OwnerManualTotals(separate,0,1950,mapOf("cash" to 1950L),1,0),saleTotals)
            assertEquals(unresolved,exceptions(null))
            verifyStock(8,2,0)

            // Return one unit. Recover each lost response without changing the cash receipt.
            val partial=action("requestReturn").put("id",saleId).put("kind","return")
                .put("reason","Changed mind").put("quantities",org.json.JSONArray().put(1))
            val checkPartial=JSONObject(partial.toString()).put("action","checkReturn")
            fun returnStatus()=post("business-shop",checkPartial,200,buyer)
            assertFalse(returnStatus().getBoolean("found"))
            post("business-shop",partial,200,buyer,discard=true)
            val found=returnStatus()
            assertTrue(found.getBoolean("found"))
            assertEquals(saleId,found.getString("lookupId"))
            val requested=found.getJSONObject("returnCase")
            assertEquals("requested",requested.getString("status"))
            assertEquals(975,requested.getInt("amount"))
            assertEquals("[1]",requested.getJSONArray("quantities").toString())
            post("business-shop",checkPartial,403,alternate)
            post("business-shop",partial,200,buyer)
            val changedReturn=JSONObject(partial.toString()).put("quantities",org.json.JSONArray().put(2))
            post("business-shop",changedReturn,409,buyer)
            val receive=action("restockReturn").put("id",saleId)
            post("business-shop",receive,409,alternate)
            val approve=action("reviewReturn").put("id",saleId).put("decision","approved")
            post("business-shop",approve,200,alternate,discard=true)
            post("business-shop",approve,200,alternate)
            assertEquals("approved",returnStatus().getJSONObject("returnCase").getString("status"))
            verifyStock(8,2,0)
            post("business-shop",receive,200,alternate,discard=true)
            online=false
            assertNull(inventory())
            online=true
            verifyStock(9,3,0)
            post("business-shop",receive,200,alternate)
            val received=returnStatus().getJSONObject("returnCase")
            assertEquals(requested.getLong("requestedAt"),received.getLong("requestedAt"))
            assertTrue(received.getLong("restockedAt")>=received.getLong("reviewedAt"))
            assertFalse(received.has("queuedAt"))
            verifyStock(9,3,0)
            readerTotals.refresh({saleTotals=null},{saleTotals=it})
            assertEquals(OwnerManualTotals(separate,0,1950,mapOf("cash" to 1950L),1,0),saleTotals)
            assertEquals(unresolved,exceptions(null))
            // The stock return did not issue a refund. A method correction must
            // still use the original sale amount, even after both replies vanish.
            val voidCash=action("void").put("version",1).put("source",shopSource(saleId))
                .put("reason","wrong_method")
            fun readSale():OwnerManualTotals? {
                readerTotals.refresh({saleTotals=null},{saleTotals=it})
                return saleTotals
            }
            post("manual-payments",voidCash,200,alternate,discard=true)
            online=false
            assertNull(readSale())
            online=true
            val emptySale=OwnerManualTotals(separate,0,0,emptyMap(),0,1)
            assertEquals(emptySale,readSale())
            val openSales=post("manual-payments",query,200,alternate).getJSONArray("choices")
            val reopened=(0 until openSales.length()).map { openSales.getJSONObject(it) }
                .single { it.getString("kind")=="shop" }
            assertEquals(shopSource(saleId),reopened.getString("source"))
            assertEquals(2,reopened.getInt("version"))
            assertEquals(1950,reopened.getInt("amount"))
            val bank=JSONObject(cash.toString()).put("method","bank").put("version",reopened.getInt("version"))
            post("manual-payments",JSONObject(bank.toString()).put("amount",975),409,alternate)
            assertEquals(emptySale,readSale())
            post("manual-payments",bank,200,alternate,discard=true)
            online=false
            assertNull(readSale())
            online=true
            val paidByBank=OwnerManualTotals(separate,0,1950,mapOf("bank" to 1950L),1,0)
            assertEquals(paidByBank,readSale())
            for(stale in listOf(cash,voidCash,bank))post("manual-payments",stale,409,alternate)
            assertEquals(paidByBank,readSale())
            assertEquals(unresolved,exceptions(null))
            verifyStock(9,3,0)
            checkSales(1)
            val stillReceived=returnStatus().getJSONObject("returnCase")
            assertEquals(received.getLong("restockedAt"),stillReceived.getLong("restockedAt"))
            assertFalse(stillReceived.has("queuedAt"))
            shopSession=null
            readerTotals.refresh({saleTotals=null},{saleTotals=it})
            assertNull(saleTotals)
            reviewSession=null
            assertNull(exceptions(null))
        }
        run {
            val addition=JSONObject().put("service","Practice colour").put("staff","Practice stylist")
                .put("duration","45").put("price","32.50")
            fun catalogue(action:String)=JSONObject().put("slug",slug).put("action",action)
                .put("rows",org.json.JSONArray().put(addition))
            val key=post("smart-import",catalogue("catalogPreview"),200,owner).getString("token")
            post("smart-import",catalogue("catalogApprove").put("token",key),200,owner,discard=true)
            assertTrue(post("smart-import",catalogue("catalogRecover"),200,owner).getBoolean("approved"))
            val query=JSONObject().put("slug",slug).put("action","depositPolicy")
            val services=post("manual-payments",query,200,owner).getJSONArray("services")
            assertEquals(2,services.length())
            val added=(0 until services.length()).map { services.getJSONObject(it) }
                .single { it.getString("name")=="Practice colour" }.getString("id")
            val edit=JSONObject().put("slug",slug).put("action","setDeposit").put("version",0)
                .put("percent",25).put("rules",org.json.JSONArray().put(rule("service:"+added,"fixed",800)))
            post("manual-payments",edit,200,owner)
            policySession=slug to owner
            val revert=JSONObject().put("action","undo").put("slug",slug).put("token",key)
            post("smart-import",revert,409,owner)
            assertEquals(800,requireNotNull(terms()).estimatePence(added,3250,null))
            assertEquals(625,requireNotNull(terms()).estimatePence("initial-service",2500,null))
            post("manual-payments",edit.put("version",1).put("rules",org.json.JSONArray()),200,owner)
            post("smart-import",revert,200,owner,discard=true)
            assertTrue(post("smart-import",revert,200,owner).getBoolean("undone"))
            val retained=requireNotNull(terms())
            assertNull(retained.estimatePence(added,3250,null))
            assertEquals(625,retained.estimatePence("initial-service",2500,null))
            policySession=null
            assertNull(terms())
        }
        token=customer;refresh();assertNull(snapshot)
        token=null;refresh();assertNull(snapshot)
    }
}
