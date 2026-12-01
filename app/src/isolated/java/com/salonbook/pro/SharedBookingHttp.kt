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
                c.outputStream.use { it.write(body.toByteArray(Charsets.UTF_8)) }
            }
            val status = c.responseCode
            if (status !in 200..299) return status to ""
            val output = java.io.ByteArrayOutputStream()
            c.inputStream.use { stream ->
                val buffer = ByteArray(4096)
                while (true) {
                    val n = stream.read(buffer)
                    if (n < 0) break
                    check(output.size() + n <= 1048576)
                    output.write(buffer,0,n)
                }
            }
            return status to output.toString("UTF-8")
        } finally { c.disconnect() }
    }
    fun submit(route: String, token: String, body: String): Pair<Int,String> {
        require(route in setOf("business-booking","business-manage"))
        return request(route,token,body)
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

}
