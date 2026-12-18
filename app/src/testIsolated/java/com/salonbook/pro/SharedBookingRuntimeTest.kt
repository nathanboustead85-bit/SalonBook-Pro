package com.salonbook.pro

import org.json.JSONObject
import org.junit.Test
import org.junit.Assert.*
import org.junit.Assume.assumeTrue
import java.net.HttpURLConnection
import java.net.URL
import java.util.concurrent.Executors

class SharedBookingRuntimeTest {
    // Delay delivery after a successful emulator read. Re-enter the same view
    // offline, then reconnect before handing the original response to it.
    private fun delayedEmployeeRead(route: String, employee: String,
                                    read: (String,String,() -> Boolean) -> JSONObject) {
        val home = "kody-blends"
        for (next in listOf(home,"demo-boustio")) {
            var business = home
            var online = true
            var visible: JSONObject? = JSONObject()
            val replies = mutableListOf<JSONObject>()
            val requests = mutableListOf<String>()
            val published = mutableListOf<JSONObject>()
            lateinit var view: EmployeeReadPreview
            lateinit var refresh: () -> Unit
            fun load(slug: String, token: String, active: () -> Boolean): JSONObject {
                assertNull(visible)
                requests.add(slug)
                val response = read(slug,token,active)
                replies.add(response)
                if (requests.size == 1) {
                    online = false
                    refresh()
                    assertNull(visible)
                    assertEquals(listOf(home),requests)
                    business = next
                    online = true
                    refresh()
                    if (route == "customers") assertFalse(active())
                }
                return response
            }
            view = EmployeeReadPreview({business to employee},{online}) { name,slug,token ->
                assertEquals("calendar",name)
                load(slug,token) { true }
            }
            val clear = { visible = null }
            val render: (JSONObject) -> Unit = { visible = it; published.add(it) }
            refresh = {
                if (route == "customers") view.refreshDirectory(clear,render,::load)
                else view.refresh(route,clear,render)
            }
            refresh()
            assertEquals(listOf(home,next),requests)
            assertEquals(if (next == home) 1 else 0,published.size)
            assertEquals(if (next == home) 2 else 1,replies.size)
            if (next == home) assertSame(replies[1],visible) else assertNull(visible)
            business = home
            refresh()
            assertEquals(listOf(home,next,home),requests)
            assertEquals(if (next == home) 2 else 1,published.size)
            assertSame(replies.last(),visible)
            assertFalse(published.any { it === replies.first() })
        }
    }

    @Test fun employeeReadLifecycle() {
        assumeTrue(System.getenv("BOUSTIO_EMPLOYEE_RUNTIME") == "1")
        val employee = System.getenv("BOUSTIO_TEST_EMPLOYEE_TOKEN") ?: error("Missing employee")
        val date = System.getenv("BOUSTIO_TEST_DATE") ?: error("Missing date")
        val mode = System.getenv("BOUSTIO_EMPLOYEE_MODE") ?: error("Missing permission mode")
        val http = SharedBookingHttp()
        var session: Pair<String,String>? = "kody-blends" to employee
        var online = true
        val preview = EmployeeReadPreview({session},{online}) { route,slug,token ->
            check(route=="calendar")
            http.calendar(slug,date,token)
        }
        for(route in listOf("calendar","customers")){
            var displayed: JSONObject? = JSONObject().put("stale",true)
            fun refresh() {
                if (route=="customers") preview.refreshDirectory({displayed=null},{displayed=it},http::customers)
                else preview.refresh(route,{displayed=null},{displayed=it})
            }
            val allowed = mode=="both" || mode==route
            if (allowed) delayedEmployeeRead(route,employee) { slug,token,active ->
                if (route=="customers") http.customers(slug,token,active)
                else http.calendar(slug,date,token)
            }
            refresh()
            assertEquals(allowed,displayed!=null)
            if (route=="customers") {
                val id = displayed?.getJSONArray("customers")?.getJSONObject(0)?.getString("id") ?: "missing"
                val term = displayed?.getJSONArray("customers")?.getJSONObject(0)?.getString("label")?.take(80) ?: "missing"
                preview.refreshDirectory({displayed=null},{displayed=it}) { slug,token,active ->
                    http.searchCustomers(slug,token,term,active)
                }
                assertEquals(allowed,displayed!=null)
                if (allowed) {
                    val rows = displayed!!.getJSONArray("customers")
                    assertTrue((0 until rows.length()).any { rows.getJSONObject(it).getString("id")==id })
                }
                preview.refreshDirectory({displayed=null},{displayed=it}) { slug,token,active ->
                    http.customer(slug,token,id,active)
                }
                assertEquals(allowed,displayed!=null)
                if (allowed) assertEquals(1,displayed!!.getJSONArray("customers").length())
            }
            online=false
            refresh()
            assertNull(displayed)
            online=true
            refresh()
            assertEquals(allowed,displayed!=null)
            session="demo-boustio" to employee
            refresh()
            assertNull(displayed)
            session=null
            refresh()
            assertNull(displayed)
            session="kody-blends" to employee
        }
        println("Native employee read permissions and recovery passed: "+mode)
    }

    @Test fun sharedLifecycle() {
        assumeTrue(System.getenv("BOUSTIO_SHARED_RUNTIME") == "1")
        val business = System.getenv("BOUSTIO_TEST_BUSINESS_TOKEN") ?: error("Missing test session")
        val customer = System.getenv("BOUSTIO_TEST_CUSTOMER_TOKEN") ?: error("Missing test customer")
        val uid = System.getenv("BOUSTIO_TEST_CUSTOMER_UID") ?: error("Missing test customer ID")
        val date = System.getenv("BOUSTIO_TEST_DATE") ?: error("Missing date")
        val slug = "kody-blends"
        val http = SharedBookingHttp()
        var online = true
        val native = SharedBookingPreview({slug to business},{online},http::submit)
        fun payload(start:String,key:String) = JSONObject().put("slug",slug).put("service","kb-service-001").put("staff","kb-staff-001").put("date",date).put("start",start).put("key",key)
        fun web(path:String, body:JSONObject?=null, sessionToken:String=customer):Pair<Int,JSONObject> {
            val c=URL("http://127.0.0.1:5000/api/"+path).openConnection() as HttpURLConnection
            try {
                c.instanceFollowRedirects=false
                c.connectTimeout=5000;c.readTimeout=5000
                c.setRequestProperty("Authorization","Bearer "+sessionToken)
                c.setRequestProperty("X-Boustio-Synthetic","emulator-test")
                if(body!=null){c.requestMethod="POST";c.doOutput=true;c.setRequestProperty("Content-Type","application/json");c.outputStream.use{it.write(body.toString().toByteArray())}}
                val status=c.responseCode
                return status to if(status in 200..299) JSONObject(c.inputStream.bufferedReader().use{it.readText()}) else JSONObject()
            }finally{c.disconnect()}
        }
        val salon = checkNotNull(System.getenv("BOUSTIO_SETUP_OWNER_TOKEN"))
        val other = checkNotNull(System.getenv("BOUSTIO_SETUP_OTHER_TOKEN"))
        assertNull(http.paymentPreference(salon))
        val setup = JSONObject().put("name","Synthetic Salon").put("paymentPreference","square")
        assertEquals(201,web("business-setup",setup,salon).first)
        assertEquals("square",http.paymentPreference(salon))
        assertNull(http.paymentPreference(other))
        assertTrue(runCatching { http.paymentPreference(business) }.isFailure)
        assertTrue(runCatching { http.paymentPreference(customer) }.isFailure)
        val otherSetup=web("business-setup",JSONObject().put("name","Other Studio"),other)
        assertEquals(201,otherSetup.first)
        val finish=JSONObject().put("action","complete").put("service","Practice cut")
            .put("duration",30).put("hours",org.json.JSONArray().put("09:00").put("17:00"))
        val otherCalendar=web("business-setup",finish,other)
        assertEquals(200,otherCalendar.first)
        val otherSlug=otherCalendar.second.getJSONObject("setup").getString("slug")
        assertNotEquals(slug,otherSlug)
        assertEquals("later",http.paymentPreference(other))
        assertEquals("square",http.paymentPreference(salon))
        var ownerSession: Pair<String,String>? = "salon" to salon
        val choices = OwnerPreferencePreview({ownerSession},{true},http::paymentPreference)
        var shownChoice: String? = null
        fun refreshChoice() = choices.refresh({shownChoice=null},{shownChoice=it})
        refreshChoice()
        assertEquals("square",shownChoice)
        ownerSession = "other" to other
        refreshChoice()
        assertEquals("later",shownChoice)
        ownerSession = null
        refreshChoice()
        assertNull(shownChoice)
        val first=web("synthetic-booking",payload("09:00","native-membership"))
        assertEquals(201,first.first)
        assertTrue(http.calendar(slug,date,business).getJSONArray("appointments").toString().contains(first.second.getString("id")))
        val pool=Executors.newFixedThreadPool(2)
        try {
            val a=pool.submit<Int>{http.submit("business-booking",business,payload("11:00","native-race").put("customer",uid).toString()).first}
            val b=pool.submit<Int>{web("synthetic-booking",payload("11:00","web-race")).first}
            assertEquals(listOf(201,409),listOf(a.get(),b.get()).sorted())
        }finally{pool.shutdownNow()}
        val receipt=native.submit("business-booking",payload("14:00","native-create").put("customer",uid))
        val id=receipt.getString("id")
        fun history()=web("customer-history?slug="+slug).second.getJSONArray("appointments")
        fun record():JSONObject {val rows=history();return (0 until rows.length()).map{rows.getJSONObject(it)}.single{it.getString("id")==id}}
        assertEquals("14:00",record().getString("start"))
        val move=JSONObject().put("slug",slug).put("id",id).put("action","reschedule").put("revision",0).put("date",date).put("start","15:00")
        online=false
        assertThrows(IllegalStateException::class.java){native.submit("business-manage",move)}
        assertEquals("14:00",record().getString("start"))
        online=true
        assertEquals(1,native.submit("business-manage",move).getInt("revision"))
        assertEquals("15:00",record().getString("start"))
        assertEquals(200,web("synthetic-manage",JSONObject().put("slug",slug).put("id",id).put("action","cancel").put("revision",1)).first)
        assertEquals("cancelled",record().getString("status"))
        assertEquals(2,record().getInt("revision"))
        assertEquals(409,http.submit("business-manage",business,move.toString()).first)
        assertEquals(2,record().getInt("revision"))
        val repeatCancel = JSONObject().put("slug",slug).put("id",id).put("action","cancel").put("revision",2)
        assertEquals(2,native.submit("business-manage",repeatCancel).getInt("revision"))
        assertEquals(2,record().getInt("revision"))
        // A matching retry must never describe a cancelled record as active.
        val cancelledRetry=payload("15:00","native-create").put("customer",uid)
        assertEquals(410,http.submit("business-booking",business,cancelledRetry.toString()).first)
        assertThrows(IllegalStateException::class.java){native.submit("business-booking",cancelledRetry)}
        val oldSlot=payload("14:00","native-create").put("customer",uid)
        assertEquals(409,http.submit("business-booking",business,oldSlot.toString()).first)
        assertEquals("cancelled",record().getString("status"))
        assertEquals(2,record().getInt("revision"))
        val raceId=native.submit("business-booking",payload("16:00","native-amend-race").put("customer",uid)).getString("id")
        val cancel=JSONObject().put("slug",slug).put("id",raceId).put("action","cancel").put("revision",0)
        val reschedule=JSONObject().put("slug",slug).put("id",raceId).put("action","reschedule").put("revision",0).put("date",date).put("start","15:30")
        val amendments=Executors.newFixedThreadPool(2)
        try {
            val a=amendments.submit<Int>{http.submit("business-manage",business,reschedule.toString()).first}
            val b=amendments.submit<Int>{web("synthetic-manage",cancel).first}
            assertEquals(listOf(200,409),listOf(a.get(),b.get()).sorted())
        }finally{amendments.shutdownNow()}
        fun findRow(rows:org.json.JSONArray):JSONObject = (0 until rows.length()).map{rows.getJSONObject(it)}.single{it.getString("id")==raceId}
        val customerRow=findRow(history())
        assertEquals(1,customerRow.getInt("revision"))
        val businessRow=findRow(http.calendar(slug,date,business).getJSONArray("appointments"))
        for(field in listOf("start","status","revision")) assertEquals(customerRow.get(field),businessRow.get(field))
        online=false
        val next=JSONObject().put("slug",slug).put("id",raceId).put("action","cancel").put("revision",1)
        assertThrows(IllegalStateException::class.java){native.submit("business-manage",next)}
        assertEquals(1,findRow(history()).getInt("revision"))
        online=true
        if(customerRow.getString("status")=="confirmed") native.submit("business-manage",next)
        val recovered=findRow(http.calendar(slug,date,business).getJSONArray("appointments"))
        assertEquals("cancelled",recovered.getString("status"))
        assertEquals(findRow(history()).getInt("revision"),recovered.getInt("revision"))
        println("Native concurrent amendments, stale revision rejection and offline recovery passed")

        assertTrue(http.calendar(slug,date,business).getJSONArray("appointments").toString().contains("cancelled"))

        // Move the website booking across calendar days, then reuse the freed slot on Android.
        val originalId = first.second.getString("id")
        val target = java.time.LocalDate.parse(date).plusWeeks(2).toString()
        fun appointmentsOn(day: String, booking: String): List<JSONObject> {
            val rows = http.calendar(slug,day,business).getJSONArray("appointments")
            return (0 until rows.length()).map { rows.getJSONObject(it) }.filter { it.getString("id") == booking }
        }
        val crossDay = JSONObject().put("slug",slug).put("id",originalId).put("action","reschedule")
            .put("revision",0).put("date",target).put("start","09:00")
        assertEquals(200,web("synthetic-manage",crossDay).first)
        assertTrue(appointmentsOn(date,originalId).isEmpty())
        val moved = appointmentsOn(target,originalId).single()
        assertEquals(1,moved.getInt("revision"))
        assertEquals("09:00",moved.getString("start"))
        val replacement = payload("09:00","native-reuse").put("customer",uid)
        val replacementId = native.submit("business-booking",replacement).getString("id")
        val replay = http.submit("business-booking",business,replacement.toString())
        assertEquals(200,replay.first)
        assertEquals(replacementId,JSONObject(replay.second).getString("id"))
        assertEquals(0,appointmentsOn(date,replacementId).single().getInt("revision"))
        val occupied = JSONObject(crossDay.toString()).put("revision",1).put("date",date)
        assertEquals(409,web("synthetic-manage",occupied).first)
        val after = history()
        val records = (0 until after.length()).map { after.getJSONObject(it) }
        val original = records.single { it.getString("id") == originalId }
        assertEquals(target,original.getString("date"))
        assertEquals(1,original.getInt("revision"))
        assertEquals(date,records.single { it.getString("id") == replacementId }.getString("date"))
        assertEquals("confirmed",appointmentsOn(target,originalId).single().getString("status"))
        println("Cross-day website move, native slot reuse, replay and conflict verified")

        // Simulate loss after a confirmed emulator commit. Neither client resubmits.
        var submissions = 0
        val interrupted = SharedBookingPreview({slug to business},{true}) { route, token, body ->
            submissions++
            val response = http.submit(route,token,body)
            assertEquals(if (route=="business-booking") 201 else 200,response.first)
            throw java.io.EOFException("Synthetic response loss")
        }
        val lostId = "synthetic-native-lost-response"
        fun reconcile(status: String, revision: Int) {
            val calendarRow = appointmentsOn(target,lostId).single()
            val webRows = history()
            val webRow = (0 until webRows.length()).map { webRows.getJSONObject(it) }
                .single { it.getString("id")==lostId }
            for (row in listOf(calendarRow,webRow)) {
                assertEquals(status,row.getString("status"))
                assertEquals(revision,row.getInt("revision"))
                assertEquals("14:00",row.getString("start"))
            }
            assertEquals(target,webRow.getString("date"))
        }
        val pending = payload("14:00","native-lost-response").put("date",target).put("customer",uid)
        assertThrows(IllegalStateException::class.java) { interrupted.submit("business-booking",pending) }
        assertEquals(1,submissions)
        reconcile("confirmed",0)
        val stop = JSONObject().put("slug",slug).put("action","cancel").put("id",lostId).put("revision",0)
        assertThrows(IllegalStateException::class.java) { interrupted.submit("business-manage",stop) }
        assertEquals(2,submissions)
        reconcile("cancelled",1)
        println("Lost booking and cancellation responses reconciled on both clients")

        // Use a separate appointment so earlier storage checks remain independent.
        val originalRequest=payload("14:00","lost-cross-day")
        val moving=web("synthetic-booking",originalRequest)
        assertEquals(201,moving.first)
        val movingId=moving.second.getString("id")
        assertEquals(0,appointmentsOn(date,movingId).single().getInt("revision"))
        // Lose the response after the emulator
        // commits and recover from both views without submitting the move again.
        val lostMove=JSONObject().put("slug",slug).put("id",movingId)
            .put("action","reschedule").put("revision",0).put("date",target).put("start","15:00")
        assertThrows(IllegalStateException::class.java) { interrupted.submit("business-manage",lostMove) }
        assertEquals(3,submissions)
        fun verifyMove() {
            assertTrue(appointmentsOn(date,movingId).isEmpty())
            val destination=appointmentsOn(target,movingId).single()
            val customerHistory=history()
            val customerVisit=(0 until customerHistory.length()).map { customerHistory.getJSONObject(it) }
                .single { it.getString("id")==movingId }
            for (field in listOf("date","start","end","staffId","serviceId","revision","status"))
                assertEquals(destination.get(field),customerVisit.get(field))
            assertEquals(target,destination.getString("date"))
            assertEquals("15:00",destination.getString("start"))
            assertEquals("confirmed",destination.getString("status"))
            assertEquals(1,destination.getInt("revision"))
            assertEquals("cancelled",appointmentsOn(target,lostId).single().getString("status"))
        }
        verifyMove()
        val stale=JSONObject().put("slug",slug).put("id",movingId).put("action","cancel").put("revision",0)
        assertEquals(409,web("synthetic-manage",stale).first)
        assertEquals(409,web("synthetic-booking",payload("15:00","occupied-after-move").put("date",target)).first)
        // An old website request cannot undo the native move, even while the
        // original time is free. A new booking must still be able to use it.
        assertEquals(409,web("synthetic-booking",originalRequest).first)
        val replacementRequest=payload("14:00","freed-after-move")
        val freed=web("synthetic-booking",replacementRequest)
        assertEquals(201,freed.first)
        val freedId=freed.second.getString("id")
        assertNotEquals(movingId,freedId)
        assertEquals(409,web("synthetic-booking",originalRequest).first)
        val repeated=web("synthetic-booking",replacementRequest)
        assertEquals(200,repeated.first)
        assertEquals(freedId,repeated.second.getString("id"))
        val replacementRow=appointmentsOn(date,freedId).single()
        val afterRetry=history()
        val websiteRow=(0 until afterRetry.length()).map { afterRetry.getJSONObject(it) }
            .single { it.getString("id")==freedId }
        for (field in listOf("date","start","end","staffId","serviceId","revision","status"))
            assertEquals(replacementRow.get(field),websiteRow.get(field))
        assertEquals(0,replacementRow.getInt("revision"))
        assertEquals("14:00",replacementRow.getString("start"))
        assertEquals("confirmed",replacementRow.getString("status"))
        println("Delayed website retries preserved the Android move and replacement booking")
        verifyMove()
        assertEquals(3,submissions)
        println("Lost Android reschedule reconciled with website history and both calendar days")

        // The website cancels after the move commits, before Android receives a reply.
        val beforeCancel=web("synthetic-booking",payload("10:00","cancel-during-move").put("date",target))
        assertEquals(201,beforeCancel.first)
        val visitId=beforeCancel.second.getString("id")
        val change=JSONObject().put("slug",slug).put("id",visitId).put("action","reschedule")
            .put("revision",0).put("date",target).put("start","11:00")
        var attempts=0
        val delayed=SharedBookingPreview({slug to business},{true}) { route,token,body ->
            attempts++
            assertEquals(200,http.submit(route,token,body).first)
            val cancel=JSONObject().put("slug",slug).put("id",visitId).put("action","cancel").put("revision",1)
            val result=web("synthetic-manage",cancel)
            assertEquals(200,result.first)
            assertEquals(2,result.second.getInt("revision"))
            throw java.io.EOFException("Synthetic delayed move response lost")
        }
        assertThrows(IllegalStateException::class.java) { delayed.submit("business-manage",change) }
        assertEquals(1,attempts)
        assertEquals(409,http.submit("business-manage",business,change.toString()).first)
        val released=web("synthetic-booking",payload("11:00","reuse-after-cancel").put("date",target))
        assertEquals(201,released.first)
        val refreshed=history()
        for ((key,status,revision) in listOf(Triple(visitId,"cancelled",2),
                Triple(released.second.getString("id"),"confirmed",0))) {
            val employee=appointmentsOn(target,key).single()
            val customerView=(0 until refreshed.length()).map { refreshed.getJSONObject(it) }
                .single { it.getString("id")==key }
            for (row in listOf(employee,customerView)) {
                assertEquals(target,row.getString("date"))
                assertEquals("11:00",row.getString("start"))
                assertEquals(status,row.getString("status"))
                assertEquals(revision,row.getInt("revision"))
            }
        }

        // Android loses the create receipt. While offline, the website moves
        // the visit and reuses the original slot before the phone reconnects.
        val reconnectDay=java.time.LocalDate.parse(date).plusWeeks(3).toString()
        val unsighted=payload("09:00","offline-create").put("customer",uid).put("date",reconnectDay)
        val createdId="synthetic-offline-create"
        var sends=0
        val phone=SharedBookingPreview({slug to business},{online}) { route,token,body ->
            sends++
            val reply=http.submit(route,token,body)
            if(sends==1){
                assertEquals(201,reply.first)
                online=false
                throw java.io.EOFException("Synthetic lost create receipt")
            }
            assertEquals(409,reply.first)
            reply
        }
        assertThrows(IllegalStateException::class.java){ phone.submit("business-booking",unsighted) }
        val websiteMove=JSONObject().put("slug",slug).put("id",createdId).put("action","reschedule")
            .put("revision",0).put("date",reconnectDay).put("start","11:00")
        assertEquals(200,web("synthetic-manage",websiteMove).first)
        val reuse=web("synthetic-booking",payload("09:00","offline-reuse").put("date",reconnectDay))
        assertEquals(201,reuse.first)
        assertThrows(IllegalStateException::class.java){ phone.submit("business-booking",unsighted) }
        assertEquals(1,sends)
        online=true
        // Explicitly replay the stale payload once. It cannot confirm the old slot.
        assertThrows(IllegalStateException::class.java){ phone.submit("business-booking",unsighted) }
        assertEquals(2,sends)
        val currentHistory=history()
        for ((key,time,revision) in listOf(Triple(createdId,"11:00",1),
                Triple(reuse.second.getString("id"),"09:00",0))) {
            val customerVisit=(0 until currentHistory.length()).map { currentHistory.getJSONObject(it) }
                .single { it.getString("id")==key }
            for(row in listOf(appointmentsOn(reconnectDay,key).single(),customerVisit)){
                assertEquals(reconnectDay,row.getString("date"))
                assertEquals(time,row.getString("start"))
                assertEquals("confirmed",row.getString("status"))
                assertEquals(revision,row.getInt("revision"))
            }
        }
        // A replacement for the same person and time must not be mistaken for
        // confirmation of an earlier booking that the website has cancelled.
        val unseen=payload("14:00","offline-cancel").put("customer",uid).put("date",reconnectDay)
        val unseenId="synthetic-offline-cancel"
        val priorSends=submissions
        assertThrows(IllegalStateException::class.java){ interrupted.submit("business-booking",unseen) }
        assertEquals(priorSends+1,submissions)
        val withdraw=JSONObject().put("slug",slug).put("id",unseenId).put("action","cancel").put("revision",0)
        assertEquals(200,web("synthetic-manage",withdraw).first)
        val fresh=web("synthetic-booking",payload("14:00","offline-rebook").put("date",reconnectDay))
        assertEquals(201,fresh.first)
        val freshId=fresh.second.getString("id")
        assertNotEquals(unseenId,freshId)
        fun checkReplacement(){
            val records=history()
            val rows=(0 until records.length()).map { records.getJSONObject(it) }
                .filter { it.getString("date")==reconnectDay && it.getString("start")=="14:00" }
            assertEquals(2,rows.size)
            for((key,state,version) in listOf(Triple(unseenId,"cancelled",1),Triple(freshId,"confirmed",0))){
                val website=rows.single { it.getString("id")==key }
                for(row in listOf(website,appointmentsOn(reconnectDay,key).single())){
                    assertEquals("14:00",row.getString("start"))
                    assertEquals(state,row.getString("status"))
                    assertEquals(version,row.getInt("revision"))
                }
            }
        }
        checkReplacement()
        assertEquals(priorSends+1,submissions)
        assertEquals(410,http.submit("business-booking",business,unseen.toString()).first)
        checkReplacement()
        println("Lost Android create followed by website cancellation and same-slot rebooking verified")
        // Commit in the original business, then switch accounts before Android
        // consumes the response. Reconcile by ID without submitting again.
        val switchDay=java.time.LocalDate.parse(date).plusWeeks(4).toString()
        val switchId="synthetic-account-switch"
        val createVisit=payload("10:00","account-switch").put("customer",uid).put("date",switchDay)
        val cancelVisit=JSONObject().put("slug",slug).put("id",switchId).put("revision",0).put("action","cancel")
        var selected:Pair<String,String>?=slug to business
        var sent=0
        val switching=SharedBookingPreview({selected},{true}) { route,token,body ->
            sent++
            val reply=http.submit(route,token,body)
            assertEquals(if(route=="business-booking") 201 else 200,reply.first)
            selected=if(route=="business-booking") otherSlug to other else null
            reply
        }
        fun verifyOriginal(state:String,revision:Int){
            val rows=history()
            val website=(0 until rows.length()).map { rows.getJSONObject(it) }.single { it.getString("id")==switchId }
            for(row in listOf(website,appointmentsOn(switchDay,switchId).single())){
                assertEquals(state,row.getString("status"))
                assertEquals(revision,row.getInt("revision"))
                assertEquals("10:00",row.getString("start"))
            }
            assertEquals(switchDay,website.getString("date"))
        }
        assertThrows(IllegalStateException::class.java){ switching.submit("business-booking",createVisit) }
        assertEquals(otherSlug,selected?.first)
        assertThrows(IllegalArgumentException::class.java){ switching.submit("business-booking",createVisit) }
        assertThrows(IllegalArgumentException::class.java){ switching.submit("business-manage",cancelVisit) }
        assertEquals(1,sent)
        selected=slug to business
        verifyOriginal("confirmed",0)
        assertThrows(IllegalStateException::class.java){ switching.submit("business-manage",cancelVisit) }
        assertNull(selected)
        assertThrows(IllegalStateException::class.java){ switching.submit("business-manage",cancelVisit) }
        selected=slug to business
        verifyOriginal("cancelled",1)
        assertEquals(2,sent)
        // Hold a real calendar reply across sign-out. Returning with the same
        // credentials must not revive the snapshot from before the web edit.
        val webVisit=web("synthetic-booking",payload("14:00","signed-out-edit").put("date",switchDay))
        assertEquals(201,webVisit.first)
        val editedId=webVisit.second.getString("id")
        val edit=JSONObject().put("slug",slug).put("id",editedId).put("action","reschedule")
            .put("revision",0).put("date",switchDay).put("start","15:00")
        fun editedRow(rows:org.json.JSONArray)=
            (0 until rows.length()).map { rows.getJSONObject(it) }.single { it.getString("id")==editedId }
        val responses=mutableListOf<JSONObject>()
        val rendered=mutableListOf<JSONObject>()
        var shown:JSONObject?=null
        lateinit var reload:()->Unit
        val calendar=EmployeeReadPreview({selected},{online}) { _,scope,token ->
            val response=http.calendar(scope,switchDay,token)
            responses.add(response)
            if(responses.size==1){
                val oldRow=editedRow(response.getJSONArray("appointments"))
                assertEquals(0,oldRow.getInt("revision"))
                assertEquals("14:00",oldRow.getString("start"))
                selected=null
                reload()
                assertNull(shown)
                assertEquals(1,responses.size)
                assertEquals(200,web("synthetic-manage",edit).first)
                selected=slug to business
                reload()
            }
            response
        }
        reload={calendar.refresh("calendar",{shown=null},{shown=it;rendered.add(it)})}
        reload()
        assertEquals(2,responses.size)
        assertSame(responses.last(),rendered.single())
        assertSame(responses.last(),shown)
        val updated=editedRow(requireNotNull(shown).getJSONArray("appointments"))
        for(row in listOf(updated,editedRow(history()))){
            assertEquals("confirmed",row.getString("status"))
            assertEquals("15:00",row.getString("start"))
            assertEquals(1,row.getInt("revision"))
        }
    }
}
