package com.salonbook.pro

import org.json.JSONObject
import java.net.HttpURLConnection
import java.net.URL

// CI loopback only. No persistent storage or production transport.
internal class OnboardedCalendarReader(private val session: () -> String?, private val online: () -> Boolean) {
    fun refresh(clear: () -> Unit, render: (JSONObject) -> Unit) {
        clear()
        val token = session() ?: return
        if (!online()) return
        try {
            val connection = URL("http://127.0.0.1:5000/api/business-setup?calendar=1").openConnection() as HttpURLConnection
            val data = try {
                connection.instanceFollowRedirects = false
                connection.connectTimeout = 5000
                connection.readTimeout = 5000
                connection.setRequestProperty("Authorization", "Bearer "+token)
                connection.setRequestProperty("X-Boustio-Synthetic", "emulator-test")
                check(connection.responseCode == 200)
                JSONObject(connection.inputStream.bufferedReader().use { it.readText() })
            } finally { connection.disconnect() }
            check(data.get("synthetic")==true && data.get("acceptingBookings")==false)
            val rows = data.getJSONArray("appointments")
            val ids = mutableSetOf<String>()
            for (i in 0 until rows.length()) check(ids.add(rows.getJSONObject(i).getString("id")))
            if (session()==token && online()) render(data)
        } catch (e: Exception) { clear() }
    }
}
