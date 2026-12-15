package com.salonbook.pro

import org.json.JSONObject

// Isolated read boundary: never retain a previous successful response.
internal class EmployeeReadPreview(
    private val session: () -> Pair<String,String>?,
    private val online: () -> Boolean,
    private val read: (String,String,String) -> JSONObject
) {
    private val calendar = SessionRead<JSONObject>(session,online)
    private val customers = SessionRead<JSONObject>(session,online)

    fun refresh(route: String, clear: () -> Unit, render: (JSONObject) -> Unit) {
        val current = when (route) {
            "calendar" -> calendar
            "customers" -> customers
            else -> { clear(); throw IllegalArgumentException("Unknown route") }
        }
        current.refresh(clear,render) { (slug,token) ->
            val data = read(route,slug,token)
            check(data.getString("slug")==slug)
            check(data.get("previewOnly")==true && data.get("acceptingBookings")==false)
            data.getJSONArray(if(route=="calendar") "appointments" else "customers")
            data
        }
    }
}

// One instance per view. Never hold the lock during a network read.
internal class SessionRead<T : Any>(
    private val session: () -> Pair<String,String>?,
    private val online: () -> Boolean
) {
    private var latest: Any? = null

    fun refresh(clear: () -> Unit, render: (T) -> Unit, load: (Pair<String,String>) -> T?) {
        val request = Any()
        synchronized(this) {
            latest = request
            clear()
        }
        try {
            val before = session() ?: return
            if (before.first.isBlank() || before.second.isBlank() || !online()) return
            // Connectivity checks can change the session or trigger another refresh.
            if (session() != before || synchronized(this) { latest !== request }) return
            val value = load(before) ?: return
            if (!online()) return
            synchronized(this) {
                if (session() == before && latest === request) render(value)
            }
        } catch (e: Exception) {
            synchronized(this) { if (latest === request) clear() }
        }
    }
}

internal class OwnerPreferencePreview(
    session: () -> Pair<String,String>?,
    online: () -> Boolean,
    private val read: (String) -> String?
) {
    private val current = SessionRead<String>(session,online)
    fun refresh(clear: () -> Unit, render: (String) -> Unit) =
        current.refresh(clear,render) { (_,token) -> read(token) }
}
