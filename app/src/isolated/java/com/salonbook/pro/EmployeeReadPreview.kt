package com.salonbook.pro

import org.json.JSONObject

// Isolated read boundary: never retain a previous successful response.
internal class EmployeeReadPreview(
    private val session: () -> Pair<String,String>?,
    private val online: () -> Boolean,
    private val read: (String,String,String) -> JSONObject
) {
    fun refresh(route: String, clear: () -> Unit, render: (JSONObject) -> Unit) {
        clear()
        require(route in setOf("calendar","customers"))
        val before = session() ?: return
        if (!online()) return
        try {
            val data = read(route,before.first,before.second)
            if (session() != before || !online()) return
            check(data.getString("slug")==before.first)
            check(data.get("previewOnly")==true && data.get("acceptingBookings")==false)
            data.getJSONArray(if(route=="calendar") "appointments" else "customers")
            render(data)
        } catch (e: Exception) {
            clear()
        }
    }
}
