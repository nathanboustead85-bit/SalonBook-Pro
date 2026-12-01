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
}
