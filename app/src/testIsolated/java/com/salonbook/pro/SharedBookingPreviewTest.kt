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
}
