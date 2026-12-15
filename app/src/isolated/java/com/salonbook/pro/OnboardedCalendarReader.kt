package com.salonbook.pro

import org.json.JSONObject

// CI loopback only. No persistent storage or production transport.
internal class OnboardedCalendarReader(
    private val slug: String,
    session: () -> String?,
    online: () -> Boolean,
    private val read: (String) -> JSONObject = SharedBookingHttp()::ownerCalendar
) {
    private val current = SessionRead<JSONObject>({ session()?.let { slug to it } },online)

    fun refresh(clear: () -> Unit, render: (JSONObject) -> Unit) =
        current.refresh(clear,render) { (expected,token) ->
            check(expected.matches(Regex("test-[a-f0-9]{32}")))
            val data = read(token)
            check(data.get("slug")==expected)
            check(data.get("synthetic")==true && data.get("acceptingBookings")==false)
            val rows = data.getJSONArray("appointments")
            check(rows.length() <= 500)
            val ids = mutableSetOf<String>()
            for (i in 0 until rows.length()) {
                val id = rows.getJSONObject(i).get("id")
                check(id is String && id.matches(Regex("synthetic-[a-zA-Z0-9-]{1,80}")) && ids.add(id))
            }
            data
        }
}
