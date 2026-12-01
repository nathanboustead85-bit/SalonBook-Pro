package com.salonbook.pro

import org.json.JSONObject
import org.junit.Test
import org.junit.Assert.*
import org.junit.Assume.assumeTrue
import java.net.HttpURLConnection
import java.net.URL
import java.util.concurrent.Executors

class SharedBookingRuntimeTest {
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
        fun web(path:String, body:JSONObject?=null):Pair<Int,JSONObject> {
            val c=URL("http://127.0.0.1:5000/api/"+path).openConnection() as HttpURLConnection
            try {
                c.instanceFollowRedirects=false
                c.connectTimeout=5000;c.readTimeout=5000
                c.setRequestProperty("Authorization","Bearer "+customer)
                c.setRequestProperty("X-Boustio-Synthetic","emulator-test")
                if(body!=null){c.requestMethod="POST";c.doOutput=true;c.setRequestProperty("Content-Type","application/json");c.outputStream.use{it.write(body.toString().toByteArray())}}
                val status=c.responseCode
                return status to if(status in 200..299) JSONObject(c.inputStream.bufferedReader().use{it.readText()}) else JSONObject()
            }finally{c.disconnect()}
        }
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
        native.submit("business-manage",move)
        assertEquals("15:00",record().getString("start"))
        assertEquals(200,web("synthetic-manage",JSONObject().put("slug",slug).put("id",id).put("action","cancel").put("revision",1)).first)
        assertEquals("cancelled",record().getString("status"))
        assertTrue(http.calendar(slug,date,business).getJSONArray("appointments").toString().contains("cancelled"))
    }
}
