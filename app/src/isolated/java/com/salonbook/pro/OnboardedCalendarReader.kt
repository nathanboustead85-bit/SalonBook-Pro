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

    private val time = Regex("(?:[01][0-9]|2[0-3]):[0-5][0-9]")
    private val identifier = Regex("synthetic-[a-zA-Z0-9-]{1,80}")

    // The calendar contract excludes contact details, notes and import metadata.
    private fun checkedId(row: JSONObject): String {
        check(row.length() == 8)
        val id = row.get("id")
        val date = row.get("date")
        val start = row.get("start")
        val end = row.get("end")
        val revision = row.get("revision")
        check(id is String && identifier.matches(id))
        check(date is String && date.length == 10 && java.time.LocalDate.parse(date).toString() == date)
        check(start is String && end is String && time.matches(start) && time.matches(end) && start < end)
        check(revision is Int && revision >= 0)
        check(row.get("status") == "confirmed" || row.get("status") == "cancelled")
        for (key in listOf("staff","service")) {
            val label = row.get(key)
            check(label is String && label.isNotBlank() && label.length <= 80)
        }
        return id
    }

    fun refresh(clear: () -> Unit, render: (JSONObject) -> Unit) =
        current.refresh(clear,render) { (expected,token) ->
            check(expected.matches(Regex("test-[a-f0-9]{32}")))
            val data = read(token)
            check(data.length()==4 && data.get("slug")==expected)
            check(data.get("synthetic")==true && data.get("acceptingBookings")==false)
            val rows = data.getJSONArray("appointments")
            check(rows.length() <= 500)
            val ids = mutableSetOf<String>()
            for (i in 0 until rows.length()) {
                check(ids.add(checkedId(rows.getJSONObject(i))))
            }
            data
        }
}
