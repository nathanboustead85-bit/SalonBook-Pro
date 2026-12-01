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
}
