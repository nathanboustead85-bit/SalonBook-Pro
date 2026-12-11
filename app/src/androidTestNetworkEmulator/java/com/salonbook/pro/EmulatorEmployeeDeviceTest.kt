package com.salonbook.pro

import androidx.test.ext.junit.runners.AndroidJUnit4
import androidx.test.platform.app.InstrumentationRegistry
import org.junit.Test
import org.junit.Assert.*
import org.junit.runner.RunWith

@RunWith(AndroidJUnit4::class)
class EmulatorEmployeeDeviceTest {
    @Test fun authenticatedReads() {
        val args=InstrumentationRegistry.getArguments()
        org.junit.Assume.assumeTrue(args.getString("permissionMode") != "screen")
        val mode=args.getString("permissionMode") ?: error("Missing permission mode")
        val transport=EmulatorEmployeeTransport()
        val token=transport.signIn("device-employee@example.test","Synthetic-test-123!")
        for(route in listOf("calendar","customers")){
            val result=runCatching{transport.read(route,"2027-01-04",token)}
            if(mode=="both"||mode==route){
                assertTrue(result.exceptionOrNull()?.toString(),result.isSuccess)
                assertEquals("kody-blends",result.getOrThrow().getString("slug"))
            }else assertTrue("Restricted read must fail",result.isFailure)
        }
    }
    @Test fun activeScreenWithdrawal() {
        val args=InstrumentationRegistry.getArguments()
        org.junit.Assume.assumeTrue(args.getString("permissionMode")=="screen")
        val instrumentation=InstrumentationRegistry.getInstrumentation()
        val intent=android.content.Intent(instrumentation.targetContext,EmulatorEmployeeActivity::class.java)
            .addFlags(android.content.Intent.FLAG_ACTIVITY_NEW_TASK)
        val activity=instrumentation.startActivitySync(intent)
        fun views():List<android.view.View>{
            val result=mutableListOf<android.view.View>()
            fun walk(v:android.view.View){result.add(v);if(v is android.view.ViewGroup)for(i in 0 until v.childCount)walk(v.getChildAt(i))}
            walk(activity.window.decorView);return result
        }
        fun waitFor(calendar:Boolean,customers:Boolean,populated:Boolean=false){
            val deadline=android.os.SystemClock.elapsedRealtime()+25000
            while(android.os.SystemClock.elapsedRealtime()<deadline){
                var matches=false
                instrumentation.runOnMainSync{
                    val labels=views().filterIsInstance<android.widget.TextView>().map{it.text.toString()}
                    matches=labels.any{it.startsWith("Calendar appointments:")}==calendar &&
                        labels.any{it.startsWith("Customer records:")}==customers &&
                        (!populated || labels.any{it.matches(Regex("Calendar appointments: [1-9][0-9]*"))}) &&
                        (if(!calendar&&!customers) labels.any{it=="Access unavailable"||it=="Signed out"} else labels.any{it=="Emulator read verified"})
                }
                if(matches)return
                Thread.sleep(200)
            }
            fail("Screen did not reach expected permission state")
        }
        fun stage(mode:String):String{
            val c=java.net.URL("http://10.0.2.2:18765/"+mode).openConnection() as java.net.HttpURLConnection
            try{c.connectTimeout=5000;c.readTimeout=20000;c.requestMethod="POST";assertEquals(200,c.responseCode);return c.inputStream.bufferedReader().use{it.readText()}}finally{c.disconnect()}
        }
        try{
            instrumentation.runOnMainSync{
                val fields=views().filterIsInstance<android.widget.EditText>()
                fields[0].setText("device-employee@example.test")
                fields[1].setText("Synthetic-test-123!")
                fields[2].setText("2027-01-04")
                views().filterIsInstance<android.widget.Button>().single{it.text.toString()=="Sign in"}.performClick()
            }
            waitFor(true,true)
            stage("calendar");waitFor(true,false)
            stage("customers");waitFor(false,true)
            stage("none");waitFor(false,false)
            stage("both");waitFor(true,true)
            stage("offline");waitFor(false,false)
            stage("calendar");stage("online");waitFor(true,false)
            stage("both");waitFor(true,true)
            waitFor(true,true,populated=true)
            stage("offline");waitFor(false,false)
            stage("customers");stage("online");waitFor(false,true)
            stage("both");waitFor(true,true,populated=true)
            // Withdraw both grants while disconnected; reconnect must not restore cached counts.
            stage("offline");waitFor(false,false)
            stage("none");stage("online");waitFor(false,false)
            repeat(30){
                instrumentation.runOnMainSync{
                    val labels=views().filterIsInstance<android.widget.TextView>().map{it.text.toString()}
                    assertFalse("Withdrawn calendar reappeared",labels.any{it.startsWith("Calendar appointments:")})
                    assertFalse("Withdrawn customers reappeared",labels.any{it.startsWith("Customer records:")})
                }
                Thread.sleep(200)
            }
            stage("both");waitFor(true,true,populated=true)
            android.util.Log.i("BoustioEmployee","OFFLINE_PERMISSION_WITHDRAWAL_VERIFIED")
            val searchTransport=EmulatorEmployeeTransport()
            val searchToken=searchTransport.signIn("device-employee@example.test","Synthetic-test-123!")
            val directory=searchTransport.read("customers","2027-01-04",searchToken).getJSONArray("customers")
            assertTrue(directory.length()>0)
            val label=directory.getJSONObject(0).getString("label")
            fun enterSearch(value:String){
                instrumentation.runOnMainSync{
                    views().filterIsInstance<android.widget.EditText>().single{it.hint.toString()=="Search customer name"}.setText(value)
                    views().filterIsInstance<android.widget.Button>().single{it.text.toString()=="Search customers"}.performClick()
                }
            }
            fun waitSearch(value:String,present:Boolean){
                val deadline=android.os.SystemClock.elapsedRealtime()+25000
                while(android.os.SystemClock.elapsedRealtime()<deadline){
                    var found=false
                    instrumentation.runOnMainSync{
                        found=views().filterIsInstance<android.widget.TextView>().filterNot{it is android.widget.EditText}.any{it.text.toString().lines().contains(value)}
                    }
                    if(found==present)return
                    Thread.sleep(100)
                }
                fail("Unexpected customer search display state")
            }
            enterSearch(label.uppercase());waitSearch(label,true)
            enterSearch("no-such-synthetic-customer-987654");waitSearch("No matching customers",true);waitSearch(label,false)
            enterSearch(label);waitSearch(label,true)
            stage("offline");waitFor(false,false);waitSearch(label,false)
            stage("online");waitFor(true,true);waitSearch(label,true)
            stage("calendar");waitFor(true,false);waitSearch(label,false)
            assertTrue(runCatching{searchTransport.searchCustomers(label,searchToken)}.isFailure)
            stage("both");waitFor(true,true);waitSearch(label,true)
            stage("large-directory")
            try{
                assertTrue("Legacy directory must reject overflow",runCatching{searchTransport.read("customers","2027-01-04",searchToken)}.isFailure)
                enterSearch(label);waitFor(true,false);waitSearch(label,true)
                stage("calendar");waitSearch(label,false)
                assertTrue(runCatching{searchTransport.searchCustomers(label,searchToken)}.isFailure)
                stage("both");waitSearch(label,true)
                enterSearch("no-such-synthetic-customer-987654");enterSearch(label);enterSearch("no-such-synthetic-customer-987654")
                waitSearch("No matching customers",true);waitSearch(label,false)
                android.util.Log.i("BoustioEmployee","LARGE_DIRECTORY_SEARCH_VERIFIED")
            }finally{stage("restore-directory")}
            waitFor(true,true)
            enterSearch("");waitSearch(label,false)
            android.util.Log.i("BoustioEmployee","CUSTOMER_SEARCH_SCREEN_VERIFIED")
            stage("offline");waitFor(false,false)
            stage("online");waitFor(true,true)
            val transport=EmulatorEmployeeTransport()
            val token=transport.signIn("device-employee@example.test","Synthetic-test-123!")
            for((index,action) in listOf("sync-create","sync-move","sync-cancel").withIndex()){
                val fixture=org.json.JSONObject(stage(action))
                val rows=transport.read("calendar",fixture.getString("date"),token).getJSONArray("appointments")
                val matches=(0 until rows.length()).map{rows.getJSONObject(it)}.filter{it.getString("id")==fixture.getString("id")}
                assertEquals(1,matches.size)
                assertEquals(index,matches.single().getInt("revision"))
                assertEquals(if(index==0)"09:00" else "15:00",matches.single().getString("start"))
                assertEquals(if(index==2)"cancelled" else "confirmed",matches.single().getString("status"))
                val customers=transport.read("customers",fixture.getString("date"),token).getJSONArray("customers")
                assertEquals(1,(0 until customers.length()).count{customers.getJSONObject(it).getString("id")==fixture.getString("customer")})
            }
            val race=org.json.JSONObject(stage("race-book"))
            val raceRows=transport.read("calendar",race.getString("date"),token).getJSONArray("appointments")
            val winners=(0 until raceRows.length()).map{raceRows.getJSONObject(it)}.filter{
                it.getString("staffId")==race.getString("staff") && it.getString("start")==race.getString("start") && it.getString("status")=="confirmed"
            }
            assertEquals(1,winners.size)
            assertEquals(race.getString("id"),winners.single().getString("id"))
            assertEquals(0,winners.single().getInt("revision"))
            val modification=org.json.JSONObject(stage("race-modify"))
            val modifiedRows=transport.read("calendar",modification.getString("date"),token).getJSONArray("appointments")
            val modified=(0 until modifiedRows.length()).map{modifiedRows.getJSONObject(it)}.filter{it.getString("id")==modification.getString("id")}
            assertEquals(1,modified.size)
            for(field in listOf("date","start","status"))assertEquals(modification.getString(field),modified.single().getString(field))
            assertEquals(1,modified.single().getInt("revision"))
            val recovery=org.json.JSONObject(stage("retry-book"))
            val recoveredRows=transport.read("calendar",recovery.getString("date"),token).getJSONArray("appointments")
            val recovered=(0 until recoveredRows.length()).map{recoveredRows.getJSONObject(it)}.filter{
                it.getString("staffId")==recovery.getString("staff") && it.getString("start")=="09:00" && it.getString("status")=="confirmed"
            }
            assertEquals(1,recovered.size)
            assertEquals(recovery.getString("id"),recovered.single().getString("id"))
            assertEquals(0,recovered.single().getInt("revision"))
            val manageRecovery=org.json.JSONObject(stage("retry-manage"))
            val manageRows=transport.read("calendar",manageRecovery.getString("date"),token).getJSONArray("appointments")
            val managed=(0 until manageRows.length()).map{manageRows.getJSONObject(it)}.filter{it.getString("id")==manageRecovery.getString("id")}
            assertEquals(1,managed.size)
            assertEquals("cancelled",managed.single().getString("status"))
            assertEquals("15:00",managed.single().getString("start"))
            assertEquals(2,managed.single().getInt("revision"))
            instrumentation.runOnMainSync{
                views().filterIsInstance<android.widget.Button>().single{it.text.toString()=="Sign out"}.performClick()
            }
            waitFor(false,false)
            fun waitLabel(value:String){
                val deadline=android.os.SystemClock.elapsedRealtime()+25000
                while(android.os.SystemClock.elapsedRealtime()<deadline){
                    var found=false
                    instrumentation.runOnMainSync{found=views().filterIsInstance<android.widget.TextView>().any{it.text.toString().contains(value)}}
                    if(found)return
                    Thread.sleep(200)
                }
                fail("Missing screen state: "+value)
            }
            instrumentation.runOnMainSync{
                val fields=views().filterIsInstance<android.widget.EditText>()
                fields[0].setText("device-onboard@example.test")
                fields[1].setText("Synthetic-test-123!")
                views().filterIsInstance<android.widget.Button>().single{it.text.toString()=="New business calendar"}.performClick()
                views().filterIsInstance<android.widget.Button>().single{it.text.toString()=="Sign in"}.performClick()
            }
            waitLabel("New business calendar verified")
            stage("new-create");waitLabel("09:00 · 09:30 · Haircut")
            stage("offline");waitLabel("Access unavailable")
            stage("online");waitLabel("09:00 · 09:30 · Haircut")
            stage("offline");waitLabel("Access unavailable")
            stage("new-move")
            waitLabel("Access unavailable")
            // Keep the device disconnected across both website mutations.
            stage("new-cancel")
            waitLabel("Access unavailable")
            Thread.sleep(6500) // Span multiple calendar polling intervals.
            instrumentation.runOnMainSync{
                assertFalse(views().filterIsInstance<android.widget.TextView>().any{it.text.toString().contains("Haircut")})
            }
            stage("online");waitLabel("cancelled")
            waitLabel("10:00 · 10:30 · Haircut")
            instrumentation.runOnMainSync{
                val labels=views().filterIsInstance<android.widget.TextView>().map{it.text.toString()}
                assertFalse(labels.any{it.contains("09:00 · 09:30 · Haircut")})
                assertEquals(1,labels.count{it.contains("10:00 · 10:30 · Haircut")})
            }
            instrumentation.runOnMainSync{
                views().filterIsInstance<android.widget.Button>().single{it.text.toString()=="Sign out"}.performClick()
                assertFalse(views().filterIsInstance<android.widget.TextView>().any{it.text.toString().contains("Haircut")})
            }
        }finally{instrumentation.runOnMainSync{activity.finish()}}
    }
}
