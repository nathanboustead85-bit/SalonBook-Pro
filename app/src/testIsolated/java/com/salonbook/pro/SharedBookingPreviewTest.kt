package com.salonbook.pro
import org.json.JSONObject
import org.junit.Test
import org.junit.Assert.*

class SharedBookingPreviewTest {
    private fun body() = JSONObject().put("slug","kody-blends")
    @Test fun acceptsSyntheticReceipt() {
        val client=SharedBookingPreview({ "kody-blends" to "test" },{true}) { route,_,_ ->
            assertEquals("business-booking",route)
            201 to """{"synthetic":true,"acceptingBookings":false,"id":"synthetic-test"}"""
        }
        assertEquals("synthetic-test",client.submit("business-booking",body()).getString("id"))
    }
    @Test fun offlineDoesNotSend() {
        val client=SharedBookingPreview({"kody-blends" to "test"},{false}) { _,_,_ -> fail("Offline transport invoked"); 500 to "" }
        assertThrows(IllegalStateException::class.java){client.submit("business-booking",body())}
    }
    @Test fun rejectsConflict() {
        val client=SharedBookingPreview({"kody-blends" to "test"},{true}) { _,_,_ -> 409 to "{}" }
        assertThrows(IllegalStateException::class.java){client.submit("business-manage",body())}
    }
    @Test fun rejectsOtherBusiness() {
        val client=SharedBookingPreview({"demo-boustio" to "test"},{true}) { _,_,_ -> fail("Cross-business transport invoked"); 500 to "" }
        assertThrows(IllegalArgumentException::class.java){client.submit("business-manage",body())}
    }

    @Test fun rejectsUnrelatedOrMissingBookingReceipts() {
        val payload = body().put("key","fixture-1")
        for (id in listOf(null, "synthetic-other", "invalid", 42)) {
            val client = SharedBookingPreview({"kody-blends" to "test"},{true}) { _,_,_ ->
                200 to JSONObject().put("synthetic",true).put("acceptingBookings",false)
                    .put("id",id).toString()
            }
            assertThrows(IllegalStateException::class.java){client.submit("business-booking",payload)}
        }
    }

    @Test fun refusesCancelledReplayAndAcceptsOnlyMatchingRetry() {
        val payload = body().put("key","fixture-1")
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

    @Test fun onlyRepeatedCancellationCanReturnCurrentOrLaterRevision() {
        for (revision in listOf(2,4)) {
            assertThrows(IllegalStateException::class.java) { manage("reschedule",revision) }
            assertEquals(revision,manage("cancel",revision).getInt("revision"))
        }
    }
}
