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
        fun waitFor(calendar:Boolean,customers:Boolean){
            val deadline=android.os.SystemClock.elapsedRealtime()+25000
            while(android.os.SystemClock.elapsedRealtime()<deadline){
                var matches=false
                instrumentation.runOnMainSync{
                    val labels=views().filterIsInstance<android.widget.TextView>().map{it.text.toString()}
                    matches=labels.any{it.startsWith("Calendar appointments:")}==calendar &&
                        labels.any{it.startsWith("Customer records:")}==customers &&
                        (if(!calendar&&!customers) labels.any{it=="Access unavailable"||it=="Signed out"} else labels.any{it=="Emulator read verified"})
                }
                if(matches)return
                Thread.sleep(200)
            }
            fail("Screen did not reach expected permission state")
        }
        fun stage(mode:String){
            val c=java.net.URL("http://10.0.2.2:18765/"+mode).openConnection() as java.net.HttpURLConnection
            try{c.connectTimeout=5000;c.readTimeout=5000;c.requestMethod="POST";assertEquals(200,c.responseCode)}finally{c.disconnect()}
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
            stage("offline");waitFor(false,false)
            stage("online");waitFor(true,true)
            instrumentation.runOnMainSync{
                views().filterIsInstance<android.widget.Button>().single{it.text.toString()=="Sign out"}.performClick()
            }
            waitFor(false,false)
        }finally{instrumentation.runOnMainSync{activity.finish()}}
    }
}
