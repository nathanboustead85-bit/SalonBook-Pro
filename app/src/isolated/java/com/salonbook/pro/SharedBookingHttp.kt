package com.salonbook.pro

import java.net.HttpURLConnection
import java.net.URL
import java.net.URLEncoder
import org.json.JSONObject

// JVM integration harness only; no production host or Android permission changes.
internal class SharedBookingHttp {
    private fun request(path: String, token: String, body: String? = null): Pair<Int,String> {
        require(token.matches(Regex("[A-Za-z0-9_.-]{1,8192}")))
        require(body == null || body.toByteArray(Charsets.UTF_8).size <= 65536)
        val c = URL("http://127.0.0.1:5000/api/$path").openConnection() as HttpURLConnection
        try {
            c.instanceFollowRedirects = false
            c.connectTimeout = 5000
            c.readTimeout = 5000
            c.setRequestProperty("Authorization", "Bearer $token")
            c.setRequestProperty("X-Boustio-Synthetic", "emulator-test")
            c.useCaches = false
            if (body != null) {
                c.requestMethod = "POST"
                c.doOutput = true
                c.setRequestProperty("Content-Type", "application/json")
                writeSubmission(c,body)
            }
            val status = c.responseCode
            if (status !in 200..299) return status to ""
            return status to readReceipt(c.inputStream,c.getHeaderField("Content-Length"))
        } finally { c.disconnect() }
    }
    internal fun writeSubmission(connection: HttpURLConnection, body: String) {
        // Avoid buffered POST replay if the server commits then drops the response.
        val bytes = body.toByteArray(Charsets.UTF_8)
        connection.setFixedLengthStreamingMode(bytes.size)
        connection.outputStream.use { it.write(bytes) }
    }
    internal fun readReceipt(input: java.io.InputStream, length: String?): String {
        val output = java.io.ByteArrayOutputStream()
        input.use { stream ->
            val expected = length?.let {
                require(it.matches(Regex("[0-9]+")))
                it.toInt().also { size -> require(size <= 1048576) }
            }
            val buffer = ByteArray(4096)
            while (true) {
                val n = stream.read(buffer)
                if (n < 0) break
                check(output.size() + n <= 1048576)
                output.write(buffer,0,n)
            }
            check(expected == null || output.size() == expected)
        }
        return output.toByteArray().decodeToString(throwOnInvalidSequence = true)
    }
    fun submit(route: String, token: String, body: String): Pair<Int,String> {
        require(route in setOf("business-booking","business-manage"))
        return request(route,token,body)
    }
    internal fun reconciliationSummary(slug:String, token:String, from:String, to:String): JSONObject {
        require(slug.matches(Regex("test-[a-f0-9]{32}")))
        val query = JSONObject().put("slug",slug).put("action","reconciliationSummary").put("from",from).put("to",to)
        val (status,raw) = request("manual-payments",token,query.toString())
        check(status==200)
        return JSONObject(raw)
    }

    internal fun expenseSummary(slug:String, token:String, from:String, to:String): JSONObject {
        require(slug.matches(Regex("test-[a-f0-9]{32}")))
        val query = JSONObject().put("slug",slug).put("action","expenseSummary").put("from",from).put("to",to)
        val (status,raw) = request("manual-payments",token,query.toString())
        check(status==200)
        return JSONObject(raw)
    }

    internal fun manualRecords(slug: String, token: String): JSONObject {
        require(slug.matches(Regex("test-[a-f0-9]{32}")))
        val query = JSONObject().put("slug",slug).put("action","read")
        val (status,raw) = request("manual-payments",token,query.toString())
        check(status == 200)
        return JSONObject(raw)
    }

    internal fun ownerDeposits(slug: String, token: String): JSONObject {
        require(slug.matches(Regex("test-[a-f0-9]{32}")))
        val query = JSONObject().put("slug",slug).put("action","depositPolicy")
        val (status,raw) = request("manual-payments",token,query.toString())
        check(status == 200)
        return JSONObject(raw)
    }

    internal fun ownerShop(slug: String, token: String): JSONObject {
        require(slug.matches(Regex("test-[a-f0-9]{32}")))
        val (status,raw) = request("business-shop",token,
            JSONObject().put("slug",slug).put("action","inventory").toString())
        check(status == 200)
        return JSONObject(raw)
    }

    fun ownerCalendar(token: String): JSONObject {
        val (status,raw) = request("business-setup?calendar=1",token)
        check(status == 200)
        return JSONObject(raw)
    }
    fun calendar(slug: String, date: String, token: String): JSONObject {
        require(slug in setOf("kody-blends","demo-boustio"))
        require(java.time.LocalDate.parse(date).toString() == date)
        val (status,raw) = request("business-calendar?slug="+URLEncoder.encode(slug,"UTF-8")+"&date="+date,token)
        check(status == 200)
        return JSONObject(raw).also {
            check(it.getString("slug")==slug && it.getString("date")==date)
            check(it.get("previewOnly")==true && it.get("acceptingBookings")==false)
            it.getJSONArray("appointments")
        }
    }
    fun customers(slug: String, token: String): JSONObject {
        require(slug in setOf("kody-blends","demo-boustio"))
        val (status,raw) = request("business-customers?slug="+URLEncoder.encode(slug,"UTF-8"),token)
        check(status == 200)
        return JSONObject(raw).also {
            check(it.getString("slug")==slug)
            check(it.get("previewOnly")==true && it.get("acceptingBookings")==false)
            it.getJSONArray("customers")
        }
    }


    // Owner-scoped GET only. A saved preference grants no payment capability.
    fun paymentPreference(token: String): String? {
        val (status,raw) = request("business-setup",token)
        check(status == 200)
        return parsePreference(JSONObject(raw))
    }

    internal fun parsePreference(response: JSONObject): String? {
        check(response.get("synthetic") == true && response.get("acceptingBookings") == false)
        if (response.get("setup") === JSONObject.NULL) return null
        val setup = response.getJSONObject("setup")
        val name = setup.get("name")
        check(name is String && name.trim().length in 2..80)
        if (!setup.has("paymentPreference")) return "later"
        val preference = setup.get("paymentPreference")
        check(preference is String && preference in setOf(
            "later","existing","stripe","square","sumup","paypal","worldpay","other","cash","bank"
        ))
        return preference
    }
}
