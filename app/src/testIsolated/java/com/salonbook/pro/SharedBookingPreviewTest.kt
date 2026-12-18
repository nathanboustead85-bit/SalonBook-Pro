package com.salonbook.pro
import org.json.JSONObject
import org.junit.Test
import org.junit.Assert.*

class SharedBookingPreviewTest {
    @Test fun importHistoryChecksEveryRowBeforeOfferingUndo() {
        val http=SharedBookingHttp()
        val slug="test-"+"a".repeat(32)
        fun row(i:Int)=JSONObject().put("token","00000000-0000-4000-8000-"+i.toString().padStart(12,'0'))
            .put("approvedAt",1700000000000L).put("undone",false).put("undoneAt",JSONObject.NULL)
            .put("canUndo",true).put("staff",0).put("services",0).put("customers",1).put("appointments",1)
        fun page(n:Int):JSONObject {
            val rows=org.json.JSONArray()
            repeat(n){rows.put(row(it))}
            return JSONObject().put("slug",slug).put("synthetic",true).put("history",rows).put("nextCursor",JSONObject.NULL)
        }
        fun read(data:JSONObject,cursor:String?=null)=http.parseImportHistory(data.toString(),slug,cursor)
        val id=row(49).getString("token")
        read(page(0))
        read(page(50).put("nextCursor",id))
        fun reject(data:JSONObject,cursor:String?=null){
            assertTrue(runCatching { read(data,cursor) }.isFailure)
        }
        reject(page(51))
        reject(page(1).put("nextCursor",id))
        reject(page(50).put("nextCursor","other"))
        reject(page(50),id)
        reject(page(0),id)
        val calls=mutableListOf<String?>()
        var shown:ImportHistoryPage?=null
        var reply=page(0)
        val reader=ImportHistoryReader({slug to "sample"},{true}) { _,_,cursor ->
            calls.add(cursor)
            read(if(cursor==null) page(1) else reply,cursor)
        }
        reader.refresh(id,{shown=null},{shown=it})
        assertEquals(listOf(id,null),calls)
        assertTrue(requireNotNull(shown).restarted)
        assertEquals(1,shown!!.data.getJSONArray("history").length())
        for(bad in listOf(page(0).put("nextCursor",id),page(0).put("slug","other"),
            page(0).put("synthetic",false),page(0).also { it.remove("nextCursor") })){
            calls.clear()
            reply=bad
            reader.refresh(id,{shown=null},{shown=it})
            assertEquals(listOf(id),calls)
            assertNull(shown)
        }
        reject(page(2).put("slug","test-"+"b".repeat(32)))
        for((key,value) in listOf("customers" to "1","appointments" to 151,"services" to 1,
            "staff" to -1,"private" to "hidden","undone" to true,"canUndo" to 1,
            "token" to id,"approvedAt" to 1800000000000L,"undoneAt" to 1)){
            val data=page(50)
            data.getJSONArray("history").getJSONObject(48).put(key,value)
            reject(data)
        }
    }

    @Test fun staleImportPagesRestartOnceOnlyForTheCurrentSession() {
        val identity="test-"+"a".repeat(32) to "owner"
        var session:Pair<String,String>?=identity
        var online=true
        val calls=mutableListOf<String?>()
        var shown:ImportHistoryPage?=null
        var mode="stale"
        lateinit var reader:ImportHistoryReader
        fun refresh(cursor:String?)=reader.refresh(cursor,{shown=null},{shown=it})
        reader=ImportHistoryReader({session},{online}) { _,_,cursor ->
            calls.add(cursor)
            if(cursor=="next"){
                when(mode){
                    "logout" -> session=null
                    "switch" -> session=identity.first to "another"
                    "offline" -> online=false
                    "superseded" -> refresh("newer")
                    "denied" -> error("Forbidden")
                }
                throw HistoryCursorConflict()
            }
            if(mode=="secondConflict") throw HistoryCursorConflict()
            if(mode=="lateLogout") session=null
            JSONObject().put("page",cursor?:"first")
        }
        refresh("next")
        assertEquals(listOf("next",null),calls)
        assertTrue(shown!!.restarted)
        assertEquals("first",shown!!.data.getString("page"))
        for(scenario in listOf("logout","switch","offline","denied","secondConflict","lateLogout","superseded")){
            calls.clear();mode=scenario;session=identity;online=true
            refresh("next")
            when(mode){
                "superseded" -> {
                    assertEquals(listOf("next","newer"),calls)
                    assertFalse(shown!!.restarted)
                    assertEquals("newer",shown!!.data.getString("page"))
                }
                "secondConflict","lateLogout" -> {assertEquals(listOf("next",null),calls);assertNull(shown)}
                else -> {assertEquals(listOf("next"),calls);assertNull(shown)}
            }
        }
    }

    private fun body() = JSONObject().put("slug","kody-blends")
    private fun bookingBody() = body().put("service","cut").put("staff","alex")
        .put("date","2027-01-12").put("start","10:15")

    @Test fun invalidBookingsDoNotConsumeTheRequestKey() {
        var sends=0
        val client=SharedBookingPreview({"kody-blends" to "test"},{true}) { _,_,payload ->
            sends++
            assertEquals("retry",JSONObject(payload).getString("key"))
            201 to """{"synthetic":true,"acceptingBookings":false,"id":"synthetic-retry"}"""
        }
        val request=bookingBody().put("key","retry")
        fun submit()=client.submit("business-booking",request)
        for ((field,badValues) in mapOf(
            "service" to listOf("", "cut/2", 7),
            "staff" to listOf("a".repeat(81), "alex ", true),
            "date" to listOf("2027-02-29", "2027-01-32", 20270112),
            "start" to listOf("10:16", "24:00", 1015)
        )) {
            val original=request.remove(field)
            assertThrows(IllegalStateException::class.java) { submit() }
            for (value in badValues) {
                request.put(field,value)
                assertThrows(IllegalStateException::class.java) { submit() }
            }
            request.put(field,original)
        }
        assertEquals(0,sends)
        assertEquals("synthetic-retry",submit().getString("id"))
        assertEquals(1,sends)
    }

    @Test fun transportFailuresAfterSendStayPrivateAndRequireCalendarReconciliation() {
        for (action in listOf("book","cancel","reschedule")) {
            val route=if (action=="book") "business-booking" else "business-manage"
            val request=if (action=="book") bookingBody().put("key","test")
                else body().put("id","synthetic-test").put("action",action).put("revision",0)
                    .put("date","2027-01-12").put("start","15:00")
            for (failure in listOf(SecurityException("private detail"),
                org.json.JSONException("private detail"),java.net.SocketTimeoutException("private detail"))) {
                var sends=0
                val client=SharedBookingPreview({"kody-blends" to "test"},{true}) { _,_,_ ->
                    sends++
                    throw failure
                }
                val error=assertThrows(IllegalStateException::class.java) { client.submit(route,request) }
                assertEquals("Change unconfirmed. Refresh the calendar before retrying.",error.message)
                assertNull(error.cause)
                assertEquals(1,sends)
            }
        }
    }

    @Test fun nonJsonReceiptsNeverConfirmOrReplayASubmission() {
        for (route in listOf("business-booking","business-manage")) {
            val booking=route=="business-booking"
            val request=if (booking) bookingBody().put("key","test")
                else body().put("id","synthetic-test").put("action","cancel").put("revision",0)
            val valid=if (booking) """{"synthetic":true,"acceptingBookings":false,"id":"synthetic-test"}"""
                else """{"synthetic":true,"acceptingBookings":false,"revision":1}"""
            for (bad in listOf(valid.replace("\"synthetic\"","synthetic"),valid.replace('"','\''),
                valid.replace("true","TRUE"),valid.replace(",",";"),valid.dropLast(1)+",}",
                valid.replace("true","false,\"synthetic\":true"))) {
                var sends=0
                val client=SharedBookingPreview({"kody-blends" to "test"},{true}) { _,_,_ ->
                    sends++
                    200 to bad
                }
                val failure=assertThrows(IllegalStateException::class.java) { client.submit(route,request) }
                assertTrue(failure.message.orEmpty().contains("Refresh the calendar"))
                assertEquals(1,sends)
            }
        }
    }

    @Test fun bookingNeedsAKeyBeforeSendingOrAcceptingAReceipt() {
        var sent = 0
        val key = "a".repeat(80)
        val client = SharedBookingPreview({"kody-blends" to "test"},{true}) { _,_,_ ->
            sent++
            201 to """{"synthetic":true,"acceptingBookings":false,"id":"synthetic-$key"}"""
        }
        for (invalid in listOf(null,JSONObject.NULL,42,"","wrong/key",key+"a")) {
            assertThrows(IllegalArgumentException::class.java) {
                client.submit("business-booking",bookingBody().put("key",invalid))
            }
        }
        assertEquals(0,sent)
        val receipt = client.submit("business-booking",bookingBody().put("key",key))
        assertEquals("synthetic-$key",receipt.getString("id"))
        assertEquals(1,sent)
    }

    @Test fun acceptsSyntheticReceipt() {
        val client=SharedBookingPreview({ "kody-blends" to "test" },{true}) { route,_,_ ->
            assertEquals("business-booking",route)
            201 to """{"synthetic":true,"acceptingBookings":false,"id":"synthetic-test"}"""
        }
        assertEquals("synthetic-test",client.submit("business-booking",bookingBody().put("key","test")).getString("id"))
    }
    @Test fun cancelledSubmissionNeverSendsOrConfirmsAfterInterruption() {
        val worker=Thread.currentThread()
        for (phase in listOf("before","session","online","transport","reply")) {
            var sends=0
            val client=SharedBookingPreview({
                if (phase=="session") throw InterruptedException()
                "kody-blends" to "test"
            },{
                if (phase=="online") throw InterruptedException()
                true
            }) { _,_,_ ->
                sends++
                if (phase=="transport") throw InterruptedException()
                worker.interrupt()
                201 to """{"synthetic":true,"acceptingBookings":false,"id":"synthetic-test"}"""
            }
            try {
                if (phase=="before") worker.interrupt()
                val failure=runCatching { client.submit("business-booking",bookingBody().put("key","test")) }.exceptionOrNull()
                assertTrue(phase,failure is IllegalStateException)
                assertTrue(phase,worker.isInterrupted)
                val sent=phase=="transport" || phase=="reply"
                assertEquals(phase,if (sent) 1 else 0,sends)
                if (sent) assertTrue(failure!!.message.orEmpty().contains("Refresh the calendar"))
            } finally {
                Thread.interrupted()
            }
        }
    }

    @Test fun editedRequestCannotConfirmAnEarlierSubmission() {
        for (action in listOf("book","cancel","reschedule")) {
            val booking=action=="book"
            val route=if (booking) "business-booking" else "business-manage"
            val request=if (booking) bookingBody().put("key","first")
                else body().put("id","synthetic-first").put("action",action).put("revision",0)
            if (action=="reschedule") request.put("date","2027-01-12").put("start","15:00")
            val original=request.toString()
            var sends=0
            val client=SharedBookingPreview({"kody-blends" to "test"},{true}) { _,_,sent ->
                sends++
                assertEquals(original,sent)
                if (booking) request.put("key","second") else request.put("id","synthetic-second")
                if (booking) 201 to """{"synthetic":true,"acceptingBookings":false,"id":"synthetic-first"}"""
                else 200 to """{"synthetic":true,"acceptingBookings":false,"revision":1}"""
            }
            val failure=assertThrows(IllegalStateException::class.java) { client.submit(route,request) }
            assertTrue(failure.message.orEmpty().contains("Refresh the calendar"))
            assertEquals(1,sends)
        }
    }

    @Test fun offlineDoesNotSend() {
        val client=SharedBookingPreview({"kody-blends" to "test"},{false}) { _,_,_ -> fail("Offline transport invoked"); 500 to "" }
        assertThrows(IllegalStateException::class.java){client.submit("business-booking",bookingBody().put("key","test"))}
    }
    @Test fun submissionNeverConfirmsAnAccountChangeDuringConnectivityChecks() {
        for (route in listOf("business-booking","business-manage")) for (switchAt in listOf(1,2)) {
            var current="kody-blends" to "original"
            var checks=0
            var sends=0
            val client=SharedBookingPreview({current},{
                if (++checks==switchAt) current="kody-blends" to "replacement"
                true
            }) { _,_,_ ->
                sends++
                if (route=="business-booking") 201 to """{"synthetic":true,"acceptingBookings":false,"id":"synthetic-test"}"""
                else 200 to """{"synthetic":true,"acceptingBookings":false,"revision":1}"""
            }
            val request=if (route=="business-booking") bookingBody().put("key","test")
                else body().put("action","cancel").put("id","synthetic-test").put("revision",0)
            assertThrows(IllegalStateException::class.java) { client.submit(route,request) }
            assertEquals(switchAt-1,sends)
        }
    }

    @Test fun changedSubmissionOrMissingSessionNeverReachesTransport() {
        var sends=0
        for (mode in listOf("changed","blank","offlineError","sessionError")) {
            val request=bookingBody().put("key","test")
            val client=SharedBookingPreview({
                if (mode=="sessionError") error("private detail")
                "kody-blends" to if (mode=="blank") " " else "owner"
            },{
                if (mode=="offlineError") error("private detail")
                if (mode=="changed") request.put("slug","demo-boustio")
                true
            }) { _,_,_ -> sends++; 409 to "{}" }
            val failure=assertThrows(IllegalStateException::class.java) { client.submit("business-booking",request) }
            assertFalse(failure.message.orEmpty().contains("private detail"))
        }
        assertEquals(0,sends)
    }

    @Test fun unexpectedReceiptFieldsCannotConfirmAChange() {
        for (route in listOf("business-booking","business-manage")) {
            val reply=JSONObject().put("synthetic",true).put("acceptingBookings",false)
            val request=body()
            if (route=="business-booking") {
                reply.put("id","synthetic-test")
                request.put("key","test")
            } else {
                reply.put("revision",1)
                request.put("action","cancel").put("id","synthetic-test").put("revision",0)
            }
            val client=SharedBookingPreview({"kody-blends" to "owner"},{true}) { _,_,_ ->
                200 to reply.put("slug","demo-boustio").toString()
            }
            assertThrows(IllegalStateException::class.java) { client.submit(route,request) }
        }
    }

    @Test fun rejectsConflict() {
        val client=SharedBookingPreview({"kody-blends" to "test"},{true}) { _,_,_ -> 409 to "{}" }
        assertThrows(IllegalStateException::class.java){client.submit("business-manage",body())}
    }
    @Test fun invalidMovesNeverReachTransportAndCanBeCorrected() {
        var sends=0
        val client=SharedBookingPreview({"kody-blends" to "test"},{true}) { _,_,_ ->
            sends++
            200 to """{"revision":3,"synthetic":true,"acceptingBookings":false}"""
        }
        val move=body().put("id","synthetic-test").put("revision",2).put("action","reschedule")
        fun submit()=client.submit("business-manage",move)
        fun reject() {
            assertThrows(IllegalStateException::class.java) { submit() }
            assertEquals(0,sends)
        }
        reject()
        move.put("start","10:15")
        for (day in listOf("2027-02-29","2028-04-31","2028-2-29",20280229,JSONObject.NULL)) {
            move.put("date",day)
            reject()
        }
        move.put("date","2028-02-29").remove("start")
        reject()
        for (time in listOf("9:00","24:00","12:60","11:05","11:00:00",1100,JSONObject.NULL)) {
            move.put("start",time)
            reject()
        }
        move.put("start","10:45")
        assertEquals(3,submit().getInt("revision"))
        assertEquals(1,sends)
    }

    @Test fun invalidRevisionsNeverReachTheBookingService() {
        var sent=0
        val client=SharedBookingPreview({"kody-blends" to "test"},{true}) { _,_,_ ->
            sent++
            409 to "{}"
        }
        for (action in listOf("cancel","reschedule")) {
            val change=body().put("id","synthetic-test").put("action",action)
            if (action=="reschedule") change.put("date","2027-01-12").put("start","15:00")
            for (value in listOf(null,JSONObject.NULL,false,"0",-1,1.5,Int.MAX_VALUE,2147483648L)) {
                assertThrows(IllegalStateException::class.java) {
                    client.submit("business-manage",change.put("revision",value))
                }
            }
        }
        for (action in listOf(null,"delete",false)) {
            val invalid=body().put("id","synthetic-test").put("action",action).put("revision",0)
            assertThrows(IllegalStateException::class.java) { client.submit("business-manage",invalid) }
        }
        assertEquals(0,sent)
        val valid=body().put("id","synthetic-test").put("action","cancel").put("revision",0)
        assertThrows(IllegalStateException::class.java) { client.submit("business-manage",valid) }
        assertEquals(1,sent)
    }

    @Test fun rejectsOtherBusiness() {
        val client=SharedBookingPreview({"demo-boustio" to "test"},{true}) { _,_,_ -> fail("Cross-business transport invoked"); 500 to "" }
        assertThrows(IllegalArgumentException::class.java){client.submit("business-manage",body())}
    }

    @Test fun rejectsUnrelatedOrMissingBookingReceipts() {
        val payload = bookingBody().put("key","fixture-1")
        for (id in listOf(null, "synthetic-other", "invalid", 42)) {
            val client = SharedBookingPreview({"kody-blends" to "test"},{true}) { _,_,_ ->
                200 to JSONObject().put("synthetic",true).put("acceptingBookings",false)
                    .put("id",id).toString()
            }
            assertThrows(IllegalStateException::class.java){client.submit("business-booking",payload)}
        }
    }

    @Test fun refusesCancelledReplayAndAcceptsOnlyMatchingRetry() {
        val payload = bookingBody().put("key","fixture-1")
        var status = 410
        val client = SharedBookingPreview({"kody-blends" to "test"},{true}) { _,_,_ ->
            status to """{"synthetic":true,"acceptingBookings":false,"id":"synthetic-fixture-1"}"""
        }
        assertThrows(IllegalStateException::class.java){client.submit("business-booking",payload)}
        status = 200
        assertEquals("synthetic-fixture-1",client.submit("business-booking",payload).getString("id"))
    }

    private fun manage(action: String, reply: Any?, status: Int = 200): JSONObject {
        val client = SharedBookingPreview({"kody-blends" to "test"}, {true}) { _,_,_ ->
            status to JSONObject().put("synthetic",true).put("acceptingBookings",false)
                .put("revision",reply).toString()
        }
        val request = body().put("action",action).put("id","synthetic-test").put("revision",2)
        if (action == "reschedule") request.put("date","2027-01-12").put("start","15:00")
        return client.submit("business-manage",request)
    }

    @Test fun rejectsInvalidOrStaleManagementReceipts() {
        for (action in listOf("reschedule","cancel")) {
            for (reply in listOf(null, -1, 0, 1, "3", 3.5, true)) {
                assertThrows(IllegalStateException::class.java) { manage(action,reply) }
            }
            assertThrows(IllegalStateException::class.java) { manage(action,3,201) }
            assertEquals(3,manage(action,3).getInt("revision"))
        }
    }

    @Test fun zeroRevisionNeedsAnExplicitCancellationForTheSameVisit() {
        val request=body().put("action","cancel").put("id","synthetic-legacy").put("revision",0)
        val reply=JSONObject().put("synthetic",true).put("acceptingBookings",false).put("revision",0)
        val client=SharedBookingPreview({"kody-blends" to "test"},{true}) { _,_,_ -> 200 to reply.toString() }
        fun submit()=client.submit("business-manage",request)
        fun rejected() { assertThrows(IllegalStateException::class.java) { submit() } }
        rejected()
        reply.put("alreadyCancelled",true).put("id","synthetic-other").put("slug","kody-blends")
        rejected()
        reply.put("id","synthetic-legacy").put("slug","other")
        rejected()
        reply.put("slug","kody-blends").put("alreadyCancelled","true")
        rejected()
        reply.put("alreadyCancelled",true)
        assertEquals(0,submit().getInt("revision"))
        request.put("revision",1)
        rejected()
        request.put("revision",0).put("action","reschedule").put("date","2027-01-12").put("start","15:00")
        rejected()
    }

    @Test fun onlyRepeatedCancellationCanReturnCurrentOrLaterRevision() {
        for (revision in listOf(2,4)) {
            assertThrows(IllegalStateException::class.java) { manage("reschedule",revision) }
            assertEquals(revision,manage("cancel",revision).getInt("revision"))
        }
    }
    @Test fun incompleteOrMalformedReceiptsAreRejectedBeforeParsing() {
        val http = SharedBookingHttp()
        val receipt = """{"name":"Zoë"}""".toByteArray()
        fun read(bytes: ByteArray, size: String?) = http.readReceipt(bytes.inputStream(),size)
        for (size in listOf(null,receipt.size.toString()))
            assertEquals("Zoë",JSONObject(read(receipt,size)).getString("name"))
        // The prefix is itself valid JSON, even if the promised bytes never arrive.
        for (length in listOf(receipt.size+1,receipt.size-1,-1,1048577))
            assertTrue(runCatching { read(receipt,length.toString()) }.isFailure)
        assertTrue(runCatching { read(receipt,"invalid") }.isFailure)
        val broken = receipt.copyOf().apply { this[indexOf(0xc3.toByte())] = 0xff.toByte() }
        assertTrue(runCatching { read(broken,null) }.isFailure)
        assertTrue(runCatching { read(ByteArray(1048577),null) }.isFailure)
    }

    @Test fun invalidReceiptStreamsCloseWithoutWaitingForMoreBytes() {
        val http = SharedBookingHttp()
        for (first in listOf(0,3)) {
            var reads = 0
            var closed = false
            val stream = object : java.io.InputStream() {
                override fun read(): Int = error("Unexpected single-byte read")
                override fun read(buffer: ByteArray, offset: Int, length: Int): Int {
                    check(++reads == 1)
                    return first
                }
                override fun close() { closed = true }
            }
            assertTrue(runCatching { http.readReceipt(stream,"2") }.isFailure)
            assertTrue(closed)
            assertEquals(1,reads)
            assertEquals("{}",http.readReceipt("{}".byteInputStream(),"2"))
        }
    }

    @Test fun interruptedReceiptClosesBeforeAnotherReadAndDiscardsCompletedBytes() {
        val http = SharedBookingHttp()
        val worker = Thread.currentThread()
        for (interruptAt in 0..2) {
            var reads = 0
            var closed = false
            val stream = object : java.io.InputStream() {
                override fun read(): Int = error("Unexpected single-byte read")
                override fun read(buffer:ByteArray, offset:Int, length:Int):Int {
                    if (++reads == interruptAt) worker.interrupt()
                    if (reads > 1) return -1
                    "{}".toByteArray().copyInto(buffer,offset)
                    return 2
                }
                override fun close() { closed = true }
            }
            try {
                if (interruptAt == 0) worker.interrupt()
                val failure = runCatching { http.readReceipt(stream,"2") }.exceptionOrNull()
                assertTrue(failure is InterruptedException)
                assertTrue(worker.isInterrupted)
                assertTrue(closed)
                assertEquals(interruptAt,reads)
            } finally {
                Thread.interrupted()
            }
            assertEquals("{}",http.readReceipt("{}".byteInputStream(),"2"))
        }
    }

    @Test fun interruptedCalendarWorkerStopsUntilCallerResumesIt() {
        val session=SessionRead<String>({"test" to "owner"},{true})
        val worker=Thread.currentThread()
        var visible:String?="stale"
        var calls=0
        fun refresh(load: (() -> Boolean) -> String) =
            session.refreshCurrent({visible=null},{visible=it}) { _,active ->
                calls++
                load(active)
            }
        try {
            refresh { throw InterruptedException() }
            assertNull(visible)
            assertTrue(worker.isInterrupted)
            refresh { "unexpected" }
            assertEquals(1,calls)
            assertNull(visible)
            Thread.interrupted()
            refresh { active ->
                worker.interrupt()
                assertFalse(active())
                "late"
            }
            assertNull(visible)
            assertTrue(worker.isInterrupted)
        } finally {
            Thread.interrupted()
        }
        refresh { "current" }
        assertEquals(3,calls)
        assertEquals("current",visible)
    }

    @Test fun malformedCalendarRefreshClearsStaleRowsUntilCleanRecovery() {
        val http=SharedBookingHttp()
        val date="2027-01-12"
        val valid="""{"slug":"kody-blends","date":"2027-01-12","previewOnly":true,"acceptingBookings":false,"appointments":[{"id":"synthetic-test","date":"2027-01-12","start":"09:00","end":"10:00","revision":1,"status":"cancelled","staffId":"kb-staff-001","staff":"Test","serviceId":"kb-service-001","service":"Styling"}]}"""
        val session=SessionRead<JSONObject>({"kody-blends" to "test"},{true})
        var shown:JSONObject?=null
        fun refresh(raw:String) = session.refresh({shown=null},{shown=it}) { (slug,_) ->
            http.parseCalendar(singleReply(raw),slug,date)
        }
        refresh(valid)
        assertNotNull(shown)
        for (bad in listOf(valid.replace("\"status\"","status"),valid.replace("true","TRUE"),
            valid.replace("}]","},]"),valid.replace("\"revision\":1","\"revision\":0,\"revision\":1"),
            valid.replace("\"revision\":1","\"revision\":1.0"),valid+valid)) {
            refresh(bad)
            assertNull(shown)
            refresh(valid)
            assertEquals("cancelled",shown!!.getJSONArray("appointments").getJSONObject(0).getString("status"))
        }
        val nested="{\"items\":"+"[".repeat(64)+"0"+"]".repeat(64)+"}"
        assertTrue(runCatching { singleReply(nested) }.isFailure)
    }

    @Test fun calendarLimitsClearStaleRowsAndRecoverOnTheNextValidRead() {
        val http=SharedBookingHttp()
        val date="2027-01-12"
        val ownerSlug="test-"+"a".repeat(32)
        var count=500
        var duplicateLast=false
        fun rows(staff:Boolean):org.json.JSONArray {
            val result=org.json.JSONArray()
            repeat(count) { i ->
                val key=if(duplicateLast && i==count-1) 0 else i
                val row=JSONObject().put("id","synthetic-$key").put("date",date)
                    .put("start","09:00").put("end","10:00").put("revision",1)
                    .put("status","cancelled").put("staff","Test staff").put("service","Cut")
                if(staff) row.put("staffId","staff-1").put("serviceId","cut")
                result.put(row)
            }
            return result
        }
        val employee=EmployeeReadPreview({"kody-blends" to "staff"},{true}) { _,slug,_ ->
            http.parseCalendar(body().put("date",date).put("previewOnly",true)
                .put("acceptingBookings",false).put("appointments",rows(true)),slug,date)
        }
        val owner=OnboardedCalendarReader(ownerSlug,{"owner"},{true}) {
            JSONObject().put("slug",ownerSlug).put("synthetic",true)
                .put("acceptingBookings",false).put("appointments",rows(false))
        }
        var staffCount:Int?=null
        var ownerCount:Int?=null
        fun refresh(expected:Int?) {
            employee.refresh("calendar",{staffCount=null},{staffCount=it.getJSONArray("appointments").length()})
            owner.refresh({ownerCount=null},{ownerCount=it.getJSONArray("appointments").length()})
            assertEquals(expected,staffCount)
            assertEquals(expected,ownerCount)
        }
        refresh(500)
        count=501
        refresh(null)
        count=500
        refresh(500)
        duplicateLast=true
        refresh(null)
        duplicateLast=false
        count=0
        refresh(0)
    }

    @Test fun staffCalendarRejectsMixedDatesPrivateFieldsAndInvalidRevisions() {
        val http=SharedBookingHttp()
        val date="2027-01-12"
        val visit=JSONObject().put("id","synthetic-test").put("date",date)
            .put("start","09:00").put("end","10:00").put("revision",0).put("status","confirmed")
            .put("staffId","kb-staff-001").put("staff","Test professional")
            .put("serviceId","kb-service-001").put("service","Styling")
        val data=body().put("date",date).put("previewOnly",true).put("acceptingBookings",false)
        fun read(vararg visits:JSONObject):JSONObject {
            val rows=org.json.JSONArray()
            visits.forEach { rows.put(it) }
            return http.parseCalendar(data.put("appointments",rows),"kody-blends",date)
        }
        assertEquals(1,read(visit).getJSONArray("appointments").length())
        assertEquals(0,read().getJSONArray("appointments").length())
        assertThrows(IllegalStateException::class.java) { read(visit,visit) }
        for ((field,value) in listOf("email" to "private","owner" to "other","date" to "2027-01-13",
                "revision" to -1,"revision" to "0","end" to "09:00","serviceId" to "other/path")) {
            assertTrue(runCatching { read(JSONObject(visit.toString()).put(field,value)) }.isFailure)
        }
        data.put("customers",org.json.JSONArray())
        assertThrows(IllegalStateException::class.java) { read(visit) }
    }

    @Test fun customerDirectoryClearsInvalidOrOverexposedResponses() {
        val http=SharedBookingHttp()
        val customer=JSONObject().put("id","test-1").put("label","Zoë Test")
        val data=body().put("previewOnly",true).put("acceptingBookings",false)
        var shown:JSONObject?=null
        val preview=EmployeeReadPreview({"kody-blends" to "test"},{true}) { _,slug,_ ->
            http.parseCustomers(data,slug)
        }
        fun refresh(vararg customers:JSONObject) {
            val rows=org.json.JSONArray()
            customers.forEach { rows.put(it) }
            data.put("customers",rows)
            preview.refresh("customers",{shown=null},{shown=it})
        }
        refresh()
        assertEquals(0,shown!!.getJSONArray("customers").length())
        for ((field,value) in listOf("id" to "../other","id" to "a".repeat(129),"id" to 42,
                "label" to false,"label" to "  ","label" to "bad\nline","notes" to "private",
                "email" to "private@example.test","phone" to "private","appointments" to 1)) {
            refresh(customer)
            assertNotNull(shown)
            refresh(JSONObject(customer.toString()).put(field,value))
            assertNull(shown)
        }
        refresh(customer,customer)
        assertNull(shown)
        val batch=Array(501) { JSONObject().put("id","test-$it").put("label","Test customer") }
        refresh(*batch.take(500).toTypedArray())
        assertEquals(500,shown!!.getJSONArray("customers").length())
        refresh(*batch)
        assertNull(shown)
        data.put("slug","demo-boustio")
        refresh(customer)
        assertNull(shown)
        data.put("slug","kody-blends").put("appointments",org.json.JSONArray())
        refresh(customer)
        assertNull(shown)
    }

    @Test fun expenseIntervalsAndCategoriesMustFitTheSameLedger() {
        val slug="test-"+"a".repeat(32)
        val from=java.time.LocalDate.of(2026,12,3)
        fun interval(day:Int)=JSONObject().put("from",from.plusDays(day.toLong()).toString())
            .put("to",from.plusDays(day.toLong()).toString())
            .put("priorFrom",from.minusDays(2L-day).toString()).put("priorTo",from.minusDays(2L-day).toString())
            .put("amount",300).put("prior",100).put("difference",200)
        val rent=JSONObject().put("category","Rent").put("amount",600).put("prior",200).put("change",400)
        val data=JSONObject().put("synthetic",true).put("verified",false).put("currency","GBP").put("slug",slug)
            .put("from","2026-12-03").put("to","2026-12-04").put("priorFrom","2026-12-01").put("priorTo","2026-12-02")
            .put("amount",600).put("prior",200).put("categories",org.json.JSONArray().put(rent))
            .put("trend",org.json.JSONArray().put(interval(0)).put(interval(1)))
        val reader=OwnerExpensePreview({slug to "sample"},{true}) { _,_,_,_ -> data }
        var shown:OwnerExpenses?=null
        fun refresh(count:Int) {
            rent.put("count",count)
            reader.refresh(from,from.plusDays(1),{shown=null},{shown=it})
        }
        // Both days of each period have expenses. One record cannot span two days.
        for(count in listOf(1,499,500)){
            refresh(498)
            assertEquals(ExpensePair(600,200),shown!!.totals)
            refresh(count)
            assertNull(shown)
        }
        refresh(2)
        assertEquals(2,shown!!.trend.size)
        // A third prior category also needs its own record even across just two days.
        rent.put("prior",100).put("change",500)
        for(name in listOf("Fees","Other")){
            data.getJSONArray("categories").put(JSONObject().put("category",name).put("count",0)
                .put("amount",0).put("prior",50).put("change",-50))
        }
        refresh(498)
        assertNull(shown)
        refresh(497)
        assertEquals(3,shown!!.categories.size)
    }

    @Test fun expenseComparisonNeedsARepresentablePriorPeriodBeforeReading() {
        val first=java.time.LocalDate.of(1,1,1)
        var reads=0
        val reader=OwnerExpensePreview({"test-"+"a".repeat(32) to "sample"},{true}) { _,_,_,_ ->
            reads++
            error("Synthetic transport unavailable")
        }
        fun refresh(from:java.time.LocalDate,to:java.time.LocalDate) =
            reader.refresh(from,to,{},{fail("Unexpected report")})
        refresh(first,first)
        refresh(first.plusDays(1),first.plusDays(2))
        assertEquals(0,reads)
        refresh(first.plusDays(1),first.plusDays(1))
        assertEquals(1,reads)
    }

    @Test fun contradictoryActiveReceiptClearsTotalsUntilCleanRecovery() {
        val slug="test-"+"a".repeat(32)
        val row=JSONObject().put("source","a".repeat(64)).put("kind","shop").put("amount",2500)
            .put("method","cash").put("active",true).put("version",1)
        val reply=JSONObject().put("slug",slug).put("synthetic",true).put("verified",false)
            .put("owner",true).put("write",true).put("currency","GBP").put("total",2500)
            .put("rows",org.json.JSONArray().put(row)).put("byMethod",JSONObject().put("cash",2500))
            .put("byKind",JSONObject().put("shop",2500).put("appointment",0))
        val reader=OwnerReceiptPreview({slug to "fixture"},{true}) { _,_ -> reply }
        var shown:OwnerManualTotals?=null
        fun refresh() = reader.refresh({shown=null},{shown=it})
        refresh()
        assertEquals(2500L,shown!!.total)
        for(reason in listOf("duplicate",JSONObject.NULL)){
            row.put("reason",reason)
            refresh()
            assertNull(shown)
            row.remove("reason")
            refresh()
            assertEquals(2500L,shown!!.total)
        }
    }

    @Test fun paymentPreferenceClearsUnexpectedSetupDataAndRecovers() {
        val http=SharedBookingHttp()
        val details=JSONObject().put("service","Test service").put("duration",30)
            .put("hours",org.json.JSONArray().put("09:00").put("17:00"))
        val setup=JSONObject().put("name","Demo Salon").put("paymentPreference","square")
            .put("slug","test-"+"a".repeat(32)).put("details",details)
        val valid=JSONObject().put("synthetic",true).put("acceptingBookings",false).put("setup",setup)
        var reply=valid
        var shown:String?=null
        val preview=OwnerPreferencePreview({"owner" to "fixture"},{true}) { http.parsePreference(reply,setup.getString("slug")) }
        fun refresh(value:JSONObject) {
            reply=value
            preview.refresh({shown=null},{shown=it})
        }
        fun altered(change:(JSONObject)->Unit)=JSONObject(valid.toString()).also { change(it.getJSONObject("setup")) }
        for (bad in listOf(
            JSONObject(valid.toString()).put("liveBillingEnabled",true),
            altered { it.put("account","unexpected") },
            altered { it.remove("slug") },
            altered { it.remove("details") },
            altered { it.remove("slug"); it.remove("details") },
            altered { it.put("slug","another") },
            altered { it.put("slug","test-"+"b".repeat(32)) },
            altered { it.getJSONObject("details").put("contact","unexpected") },
            altered { it.getJSONObject("details").put("duration","30") },
            altered { it.getJSONObject("details").put("duration",481) },
            altered { it.getJSONObject("details").put("hours",org.json.JSONArray().put("09:00").put("09:15")) },
            altered { it.getJSONObject("details").put("hours",org.json.JSONArray().put("09:00").put("25:00")) }
        )) {
            refresh(valid)
            assertEquals("square",shown)
            refresh(bad)
            assertNull(shown)
        }
        refresh(altered { it.remove("paymentPreference") })
        assertEquals("later",shown)
    }

    @Test fun paymentChoicesStaySeparateFromActivationAndMissingSetup() {
        val http = SharedBookingHttp()
        val setup = JSONObject().put("name","Demo Salon")
        val response = JSONObject().put("synthetic",true).put("acceptingBookings",false)
        assertTrue(runCatching { http.parsePreference(response) }.isFailure)
        assertNull(http.parsePreference(response.put("setup",JSONObject.NULL)))
        assertEquals("later",http.parsePreference(response.put("setup",setup)))
        for (choice in listOf("later","existing","stripe","square","sumup","paypal","worldpay","other","cash","bank")) {
            setup.put("paymentPreference",choice)
            assertEquals(choice,http.parsePreference(response))
        }
        for (choice in listOf(JSONObject.NULL,1,true,"","Stripe","live")) {
            setup.put("paymentPreference",choice)
            assertTrue(runCatching { http.parsePreference(response) }.isFailure)
        }
        setup.put("paymentPreference","stripe")
        for ((key,value) in listOf("synthetic" to false,"acceptingBookings" to true,"synthetic" to "true")) {
            val unsafe = JSONObject(response.toString()).put(key,value)
            assertTrue(runCatching { http.parsePreference(unsafe) }.isFailure)
        }
    }

    @Test fun truncatedTransportRequiresRefreshEvenWithACompleteJsonPrefix() {
        val http=SharedBookingHttp()
        val bytes="""{"synthetic":true,"acceptingBookings":false,"id":"synthetic-test"}""".toByteArray()
        for (length in listOf("invalid",(bytes.size+2).toString())) {
            var sent=0
            val client=SharedBookingPreview({"kody-blends" to "test"},{true}) { _,_,_ ->
                sent++
                201 to http.readReceipt(bytes.inputStream(),length)
            }
            val failure=assertThrows(IllegalStateException::class.java) { client.submit("business-booking",bookingBody().put("key","test")) }
            assertTrue(failure.message.orEmpty().contains("Refresh the calendar"))
            assertEquals(1,sent)
        }
    }

    @Test fun malformedSuccessRequiresReconciliationAndNeverResubmits() {
        val valid="""{"synthetic":true,"acceptingBookings":false,"id":"synthetic-test"}"""
        for (reply in listOf(valid+valid,valid+" private",valid+"\u0000private","{","[]","{}","private","")) {
            var sent=0
            val client=SharedBookingPreview({"kody-blends" to "test"},{true}) { _,_,_ ->
                sent++
                200 to reply
            }
            val error=assertThrows(IllegalStateException::class.java) {
                client.submit("business-booking",bookingBody().put("key","test"))
            }
            assertEquals(1,sent)
            assertTrue(error.message.orEmpty().contains("Refresh the calendar"))
            assertFalse(error.message.orEmpty().contains("private"))
        }
        val client=SharedBookingPreview({"kody-blends" to "test"},{true}) { _,_,_ -> 201 to " \n"+valid+"\r\n" }
        assertEquals("synthetic-test",client.submit("business-booking",bookingBody().put("key","test")).getString("id"))
    }

    @Test fun invalidAppointmentReferencesNeverReachTransport() {
        var sent = 0
        val client = SharedBookingPreview({"kody-blends" to "test"},{true}) { _,_,_ ->
            sent++
            200 to """{"synthetic":true,"acceptingBookings":false,"revision":1}"""
        }
        for (action in listOf("cancel","reschedule")) {
            val change = body().put("action",action).put("revision",0)
            if (action == "reschedule") change.put("date","2027-01-14").put("start","11:00")
            for (id in listOf(null,JSONObject.NULL,42,"","synthetic-","other","synthetic-a/b","synthetic-"+"a".repeat(81))) {
                change.put("id",id)
                assertThrows(IllegalStateException::class.java) { client.submit("business-manage",change) }
            }
            assertEquals(0,sent)
            change.put("id","synthetic-"+"a".repeat(80))
            assertEquals(1,client.submit("business-manage",change).getInt("revision"))
            assertEquals(1,sent)
            sent = 0
        }
    }

    @Test fun interruptedSubmissionRequiresReconciliationWithoutReplaying() {
        for (route in listOf("business-booking","business-manage")) {
            var sent = 0
            val client = SharedBookingPreview({"kody-blends" to "test"},{true}) { _,_,_ ->
                sent++
                throw java.net.SocketTimeoutException("private response")
            }
            val request = if (route == "business-booking") bookingBody().put("key","request-1")
                else body().put("id","synthetic-test").put("action","cancel").put("revision",0)
            val failure = assertThrows(IllegalStateException::class.java) { client.submit(route,request) }
            assertEquals(1,sent)
            assertTrue(failure.message.orEmpty().contains("Refresh the calendar"))
            assertFalse(failure.message.orEmpty().contains("private response"))
        }
    }

    @Test fun cancellationWhileOpeningSubmissionDoesNotSendTheBody() {
        val worker = Thread.currentThread()
        for (phase in listOf("before","opening","writing","closing")) {
            var opened = 0
            var closed = 0
            val sent = object : java.io.ByteArrayOutputStream() {
                override fun write(bytes:ByteArray, offset:Int, length:Int) {
                    super.write(bytes,offset,length)
                    if (phase=="writing") worker.interrupt()
                }
                override fun close() {
                    closed++
                    if (phase=="closing") worker.interrupt()
                    super.close()
                }
            }
            val connection = object : java.net.HttpURLConnection(java.net.URI("http://127.0.0.1:5000/").toURL()) {
                override fun connect() = Unit
                override fun disconnect() = Unit
                override fun usingProxy() = false
                override fun getOutputStream():java.io.OutputStream {
                    opened++
                    if (phase=="opening") worker.interrupt()
                    return sent
                }
            }
            try {
                if (phase=="before") worker.interrupt()
                val failure=runCatching { SharedBookingHttp().writeSubmission(connection,"{}") }.exceptionOrNull()
                assertTrue(phase,failure is InterruptedException)
                assertTrue(phase,worker.isInterrupted)
                assertEquals(phase,if (phase=="before") 0 else 1,opened)
                assertEquals(phase,opened,closed)
                assertEquals(phase,if (phase=="writing" || phase=="closing") 2 else 0,sent.size())
            } finally {
                Thread.interrupted()
            }
        }
    }

    @Test fun submissionStreamsOnceWithUtf8ByteLength() {
        val sent = java.io.ByteArrayOutputStream()
        val request = """{"name":"Zoë","note":"£25"}"""
        val bytes = request.toByteArray(Charsets.UTF_8)
        var opened = 0
        val connection = object : java.net.HttpURLConnection(java.net.URI("http://127.0.0.1:5000/").toURL()) {
            override fun connect() = Unit
            override fun disconnect() = Unit
            override fun usingProxy() = false
            override fun getOutputStream(): java.io.OutputStream {
                assertEquals(bytes.size, fixedContentLength)
                opened++
                return sent
            }
        }
        SharedBookingHttp().writeSubmission(connection,request)
        assertEquals(1,opened)
        assertArrayEquals(bytes,sent.toByteArray())
    }

    private fun directoryPage(start: Int, count: Int, more: Boolean): JSONObject {
        val rows = org.json.JSONArray()
        repeat(count) { index ->
            val id = (start+index).toString().padStart(5,'0')
            rows.put(JSONObject().put("id",id).put("label","Synthetic $id"))
        }
        return body().put("previewOnly",true).put("acceptingBookings",false)
            .put("customers",rows).put("nextCursor",if (more) rows.getJSONObject(count-1).getString("id") else JSONObject.NULL)
    }

    @Test fun directoryTraversesOneThousandInOrder() {
        var calls = 0
        val result = SharedBookingHttp().collectCustomers("kody-blends",{true}) { cursor ->
            assertEquals(if (calls==0) null else (calls*100-1).toString().padStart(5,'0'),cursor)
            directoryPage(calls++*100,100,calls<10)
        }
        assertEquals(10,calls)
        assertFalse(result.has("nextCursor"))
        val rows = result.getJSONArray("customers")
        assertEquals(1000,rows.length())
        repeat(1000) { assertEquals(it.toString().padStart(5,'0'),rows.getJSONObject(it).getString("id")) }
    }

    @Test fun directoryRejectsInvalidPageChains() {
        val http = SharedBookingHttp()
        for (bad in listOf(directoryPage(99,2,false),directoryPage(100,0,false),
            directoryPage(100,1,true),directoryPage(100,101,false),
            directoryPage(100,100,true).put("nextCursor","other"),
            directoryPage(100,1,false).put("slug","demo-boustio"),
            directoryPage(100,1,false).put("nextCursor",false),
            directoryPage(100,1,false).also { it.remove("nextCursor") },
            directoryPage(100,1,false).also { it.getJSONArray("customers").getJSONObject(0).put("note","hidden") })) {
            assertTrue(runCatching {
                http.collectCustomers("kody-blends",{true}) { if (it==null) directoryPage(0,100,true) else bad }
            }.isFailure)
        }
        var reads = 0
        assertThrows(IllegalStateException::class.java) {
            http.collectCustomers("kody-blends",{true}) { directoryPage(reads++*100,100,true) }
        }
        assertEquals(50,reads)
    }

    @Test fun interruptedDirectoryNeverRendersPartialResults() {
        val http = SharedBookingHttp()
        var visible: JSONObject? = body()
        var reads = 0
        var active = true
        var mode = "timeout"
        val preview = EmployeeReadPreview({"kody-blends" to "test"},{active}) { _,slug,_ ->
            http.collectCustomers(slug,{active}) { cursor ->
                reads++
                if (cursor==null) {
                    if (mode=="offline") active=false
                    directoryPage(0,100,true)
                } else {
                    if (mode=="timeout") throw java.net.SocketTimeoutException()
                    if (mode=="denied") error("Forbidden")
                    directoryPage(100,1,false)
                }
            }
        }
        for (scenario in listOf("timeout","denied","offline","retry")) {
            mode=scenario
            reads=0
            active=true
            preview.refresh("customers",{visible=null},{visible=it})
            assertEquals(if (scenario=="offline") 1 else 2,reads)
            if (scenario=="retry") assertEquals(101,visible!!.getJSONArray("customers").length())
            else assertNull(visible)
        }
    }

    @Test fun exactCustomerLookupVerifiesIdentityAndScope() {
        val http = SharedBookingHttp()
        val id = "client +&?=£"
        fun match() = directoryPage(0,1,false).also {
            it.remove("nextCursor")
            it.getJSONArray("customers").getJSONObject(0).put("id",id)
        }
        val result = http.lookupCustomer("kody-blends",id,{true}) { path ->
            assertEquals("business-customers?slug=kody-blends&customerId=client+%2B%26%3F%3D%C2%A3",path)
            match()
        }
        assertEquals(1,result.getJSONArray("customers").length())
        for (bad in listOf(match().put("slug","demo-boustio"),match().put("extra",true),
            match().also { it.getJSONArray("customers").getJSONObject(0).put("id","other") },
            match().also { it.getJSONArray("customers").put(JSONObject().put("id","other").put("label","Other")) })) {
            assertTrue(runCatching { http.lookupCustomer("kody-blends",id,{true}) { bad } }.isFailure)
        }
        for (invalid in listOf(" ","a/b","a\nb","x".repeat(129))) {
            assertThrows(IllegalArgumentException::class.java) {
                http.lookupCustomer("kody-blends",invalid,{true}) { error("Unexpected read") }
            }
        }
    }

    @Test fun exactLookupClearsOnTimeoutAndSessionChangeThenRecovers() {
        val http = SharedBookingHttp()
        var session = "kody-blends" to "test"
        var visible: JSONObject? = body()
        var calls = 0
        val preview = EmployeeReadPreview({session},{true}) { _,slug,token ->
            http.lookupCustomer(slug,"00000",{session==(slug to token)}) {
                when (++calls) {
                    1 -> throw java.net.SocketTimeoutException()
                    2 -> session="kody-blends" to "next"
                }
                directoryPage(0,if (calls==3) 0 else 1,false).also { it.remove("nextCursor") }
            }
        }
        repeat(4) { index ->
            preview.refresh("customers",{visible=null},{visible=it})
            if (index<2) assertNull(visible) else assertEquals(index-2,visible!!.getJSONArray("customers").length())
        }
        assertEquals(4,calls)
    }

    @Test fun nameFilterSurvivesPaginationAndRejectsUnrelatedResults() {
        val http = SharedBookingHttp()
        val prefix = "business-customers?slug=kody-blends&pageSize=100&search=Zo%C3%AB+%26"
        var reads = 0
        val matches = http.customerPages("kody-blends","Zoë &",{true}) { path ->
            assertEquals(prefix+if (reads==0) "" else "&after=00099",path)
            val page = if (reads++==0) directoryPage(0,100,true) else directoryPage(100,1,false)
            val rows = page.getJSONArray("customers")
            repeat(rows.length()) { rows.getJSONObject(it).put("label","ZOe\u0308 & Company") }
            page
        }
        assertEquals(101,matches.getJSONArray("customers").length())
        assertEquals(2,reads)
        assertThrows(IllegalStateException::class.java) {
            http.customerPages("kody-blends","Zoë",{true}) { directoryPage(0,1,false) }
        }
        for (bad in listOf(" a ","\nsmith","x".repeat(81))) {
            assertThrows(IllegalArgumentException::class.java) {
                http.customerPages("kody-blends",bad,{true}) { error("Unexpected request") }
            }
        }
    }

    @Test fun interruptedSearchRestartsWithOnlyCurrentMatches() {
        val http = SharedBookingHttp()
        var visible: JSONObject? = body()
        var term = "synthetic"
        val preview = EmployeeReadPreview({"demo-boustio" to "test"},{true}) { _,slug,_ ->
            http.customerPages(slug,term,{true}) { path ->
                if ("&after=" in path) throw java.io.IOException()
                val initial = term=="synthetic"
                directoryPage(0,if (initial) 100 else 0,initial).put("slug",slug)
            }
        }
        preview.refresh("customers",{visible=null},{visible=it})
        assertNull(visible)
        term="unmatched"
        preview.refresh("customers",{visible=null},{visible=it})
        assertEquals(0,visible!!.getJSONArray("customers").length())
    }

    @Test fun supersededSearchStopsBeforeRequestingAnotherDirectoryPage() {
        val http=SharedBookingHttp()
        var visible:JSONObject?=null
        var oldReads=0
        var term="Synthetic"
        val preview=EmployeeReadPreview({"kody-blends" to "fixture"},{true}) { _,_,_ -> error("Unexpected read") }
        fun refresh(): Unit = preview.refreshDirectory({visible=null},{visible=it}) { slug,_,active ->
            http.customerPages(slug,term,active) { path ->
                if ("search=Synthetic" in path) {
                    oldReads++
                    if (oldReads==1) {
                        term="Latest"
                        refresh()
                        directoryPage(0,100,true)
                    } else directoryPage(100,1,false)
                } else {
                    val page=directoryPage(200,1,false)
                    page.getJSONArray("customers").getJSONObject(0).put("label","Latest match")
                    page
                }
            }
        }
        refresh()
        val rows=visible!!.getJSONArray("customers")
        assertEquals(1,rows.length())
        assertEquals("Latest match",rows.getJSONObject(0).getString("label"))
        assertEquals(1,oldReads)
    }

    @Test fun directorySessionChangeOrDisconnectionStopsBeforeNextPage() {
        for (switch in listOf(true,false)) {
            var session="kody-blends" to "first"
            var online=true
            var visible:JSONObject?=body()
            var calls=0
            val preview=EmployeeReadPreview({session},{online}) { _,_,_ -> error("Unexpected read") }
            val http=SharedBookingHttp()
            fun refresh() = preview.refreshDirectory({visible=null},{visible=it}) { slug,_,active ->
                http.customerPages(slug,null,active) { path ->
                    check("&after=" !in path)
                    if (++calls==1) {
                        if (switch) session="kody-blends" to "second" else online=false
                        directoryPage(0,100,true)
                    } else directoryPage(200,1,false)
                }
            }
            refresh()
            assertNull(visible)
            assertEquals(1,calls)
            online=true
            refresh()
            assertEquals(2,calls)
            assertEquals("00200",visible!!.getJSONArray("customers").getJSONObject(0).getString("id"))
        }
    }

    @Test fun directoryIdentifiersMustRoundTripWithoutReplacement() {
        val http=SharedBookingHttp()
        val slug="kody-blends"
        fun page(id:String)=directoryPage(0,1,false).also {
            it.getJSONArray("customers").getJSONObject(0).put("id",id)
        }
        var requests=0
        for (broken in listOf("bad\uD800","bad\uDC00")) {
            assertTrue(runCatching { http.lookupCustomer(slug,broken,{true}) {
                requests++
                page(broken).also { it.remove("nextCursor") }
            } }.isFailure)
            assertTrue(runCatching { http.customerPages(slug,broken,{true}) {
                requests++
                directoryPage(0,0,false)
            } }.isFailure)
            assertTrue(runCatching { http.parseCustomers(page(broken),slug,true) }.isFailure)
        }
        assertEquals(0,requests)
        val id="client +&?=£\uD83D\uDC87"
        val result=http.lookupCustomer(slug,id,{true}) { path ->
            assertEquals(id,java.net.URLDecoder.decode(path.substringAfter("customerId="),"UTF-8"))
            page(id).also { it.remove("nextCursor") }
        }
        assertEquals(id,result.getJSONArray("customers").getJSONObject(0).getString("id"))
    }

    @Test fun largeFilteredDirectoryStopsAtFirstInvalidPageAndRestartsFromZero() {
        val http=SharedBookingHttp()
        val preview=EmployeeReadPreview({"kody-blends" to "fixture"},{true}) { _,_,_ -> error("Unexpected read") }
        var shown:JSONObject?=body()
        var published=0
        fun run(mode:String):Int {
            var calls=0
            preview.refreshDirectory({shown=null},{shown=it; published++}) { slug,_,active ->
                http.customerPages(slug,"SYNTHETIC",active) { path ->
                    val offset=calls++*100
                    assertTrue(path.contains("&search=SYNTHETIC"))
                    if (offset==0) assertFalse(path.contains("&after="))
                    else assertTrue(path.endsWith("&after="+(offset-1).toString().padStart(5,'0')))
                    if (mode=="interrupted" && calls==49) throw java.io.IOException()
                    directoryPage(offset,100,calls<50).also { page ->
                        if (mode=="mismatch" && calls==2)
                            page.getJSONArray("customers").getJSONObject(99).put("label","Unrelated customer")
                    }
                }
            }
            return calls
        }
        assertEquals(2,run("mismatch"))
        assertNull(shown)
        assertEquals(49,run("interrupted"))
        assertNull(shown)
        assertEquals(0,published)
        assertEquals(50,run("complete"))
        assertEquals(1,published)
        val rows=shown!!.getJSONArray("customers")
        assertEquals(5000,rows.length())
        repeat(5000) { assertEquals(it.toString().padStart(5,'0'),rows.getJSONObject(it).getString("id")) }
    }

    @Test fun copiedDirectoryTextUsesWebsiteWhitespaceWithoutChangingIdentifiers() {
        val http=SharedBookingHttp()
        val slug="demo-boustio"
        val blank=" \uFEFF "
        var reads=0
        assertThrows(IllegalArgumentException::class.java) {
            http.lookupCustomer(slug,blank,{true}) { reads++; directoryPage(0,0,false) }
        }
        assertEquals(0,reads)
        for (field in listOf("label","id")) {
            val page=directoryPage(0,1,false)
            page.getJSONArray("customers").getJSONObject(0).put(field,blank)
            assertThrows(IllegalStateException::class.java) {
                http.parseCustomers(page,page.getString("slug"),paged=true)
            }
        }
        val id="\uFEFFdemo"
        val page=directoryPage(0,1,false).put("slug",slug)
        page.remove("nextCursor")
        page.getJSONArray("customers").getJSONObject(0).put("id",id)
        val result=http.lookupCustomer(slug,id,{true}) { path ->
            assertTrue(path.endsWith("customerId=%EF%BB%BFdemo"))
            page
        }
        assertEquals(id,result.getJSONArray("customers").getJSONObject(0).getString("id"))
    }

    @Test fun searchLengthAppliesAfterUnicodeNormalization() {
        val http=SharedBookingHttp()
        var reads=0
        for (term in listOf("e\u0301","\uFB03".repeat(27),"\uFEFFA\uFEFF")) {
            assertThrows(IllegalArgumentException::class.java) {
                http.customerPages("kody-blends",term,{true}) {
                    reads++
                    directoryPage(0,0,false)
                }
            }
        }
        assertEquals(0,reads)
        for (term in listOf("Él","E\u0301l","\uFEFFÉl\uFEFF")) {
            val data=http.customerPages("kody-blends",term,{true}) {
                directoryPage(0,1,false).also { page ->
                    page.getJSONArray("customers").getJSONObject(0).put("label","Élodie")
                }
            }
            assertEquals(1,data.getJSONArray("customers").length())
        }
    }
}
