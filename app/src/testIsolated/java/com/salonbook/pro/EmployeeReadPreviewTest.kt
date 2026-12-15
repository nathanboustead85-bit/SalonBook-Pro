package com.salonbook.pro

import org.json.JSONObject
import org.junit.Test
import org.junit.Assert.*

class EmployeeReadPreviewTest {
    @Test fun rejectedAndChangedSessionsClearPreviousData() {
        var session: Pair<String,String>? = "kody-blends" to "token"
        var online = true
        var mode = 0
        var shown: JSONObject? = null
        val reader = EmployeeReadPreview({session},{online}) { route,slug,_ ->
            if(mode==1) error("Forbidden")
            if(mode==2) session=null
            JSONObject().put("slug",slug).put("previewOnly",true).put("acceptingBookings",false)
                .put(if(route=="calendar") "appointments" else "customers",org.json.JSONArray())
        }
        for(route in listOf("calendar","customers")) {
            mode=0;session="kody-blends" to "token";online=true
            reader.refresh(route,{shown=null},{shown=it});assertNotNull(shown)
            mode=1
            reader.refresh(route,{shown=null},{shown=it});assertNull(shown)
            mode=0
            reader.refresh(route,{shown=null},{shown=it});assertNotNull(shown)
            mode=2
            reader.refresh(route,{shown=null},{shown=it});assertNull(shown)
            session="kody-blends" to "token";mode=0;online=false
            reader.refresh(route,{shown=null},{shown=it});assertNull(shown)
        }
    }

    @Test fun aLateResponseOrFailureCannotReplaceANewerRead() {
        for (route in listOf("calendar","customers")) for (fail in listOf(false,true)) {
            var shown: JSONObject? = null
            var latest = false
            lateinit var reader: EmployeeReadPreview
            fun refresh() = reader.refresh(route,{ shown=null },{ shown=it })
            reader = EmployeeReadPreview({ "kody-blends" to "test" },{ true }) { _,slug,_ ->
                val old = !latest
                if (old) {
                    latest = true
                    refresh()
                    if (fail) error("Interrupted")
                }
                JSONObject().put("slug",slug).put("previewOnly",true).put("acceptingBookings",false)
                    .put(if (route=="calendar") "appointments" else "customers",org.json.JSONArray())
                    .put("old",old)
            }
            refresh()
            assertEquals(false,shown?.get("old"))
        }
    }

    @Test fun noStaleOwnerPreferenceAfterSwitchOfflineOrFailure() {
        var session: Pair<String,String>? = "a" to "first"
        var online = true
        var shown: String? = "stale"
        var mode = "switch"
        var reads = 0
        val preview = OwnerPreferencePreview({session},{online}) { token ->
            reads++
            when (mode) {
                "switch" -> session = "b" to "second"
                "offline" -> online = false
                "lost" -> session = null
                "failed" -> error("Unavailable")
            }
            if (token == "first") "stripe" else "cash"
        }
        fun refresh() = preview.refresh({shown=null},{shown=it})
        refresh()
        assertNull(shown)
        mode = "normal"
        refresh()
        assertEquals("cash",shown)
        mode = "failed"
        refresh()
        assertNull(shown)
        mode = "offline"
        refresh()
        assertNull(shown)
        refresh()
        assertEquals(4,reads)
        online = true
        mode = "lost"
        refresh()
        refresh()
        assertNull(shown)
        assertEquals(5,reads)
    }

    @Test fun onboardedCalendarRejectsOtherBusinessesAndOverlappingResponses() {
        val slug = "test-"+"a".repeat(32)
        val other = "test-"+"b".repeat(32)
        var token: String? = "first"
        var shown: JSONObject? = null
        var mode = "older"
        fun response(business: String, id: String) = JSONObject()
            .put("slug",business).put("synthetic",true).put("acceptingBookings",false)
            .put("appointments",org.json.JSONArray().put(JSONObject().put("id",id)))
        lateinit var reader: OnboardedCalendarReader
        fun refresh() = reader.refresh({shown=null},{shown=it})
        reader = OnboardedCalendarReader(slug,{token},{true}) {
            when (mode) {
                "older", "error" -> {
                    val fail = mode == "error"
                    mode = "newer"
                    refresh()
                    if (fail) error("Old read failed")
                    response(slug,"synthetic-old")
                }
                "foreign" -> response(other,"synthetic-other")
                "duplicate" -> response(slug,"synthetic-one").apply {
                    getJSONArray("appointments").put(JSONObject().put("id","synthetic-one"))
                }
                "switch" -> { token = "second"; response(slug,"synthetic-first") }
                else -> response(slug,"synthetic-new")
            }
        }
        for (scenario in listOf("older","error")) {
            mode = scenario
            refresh()
            assertEquals("synthetic-new",shown!!.getJSONArray("appointments").getJSONObject(0).getString("id"))
        }
        for (scenario in listOf("foreign","duplicate","switch")) {
            mode = scenario
            refresh()
            assertNull(shown)
        }
    }
}
