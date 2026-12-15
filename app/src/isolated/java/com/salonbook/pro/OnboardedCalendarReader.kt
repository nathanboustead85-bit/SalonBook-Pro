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
            check(data.length()==4 && data.get("slug")==expected)
            check(data.get("synthetic")==true && data.get("acceptingBookings")==false)
            CalendarRows.validate(data,null)
            data
        }
}
