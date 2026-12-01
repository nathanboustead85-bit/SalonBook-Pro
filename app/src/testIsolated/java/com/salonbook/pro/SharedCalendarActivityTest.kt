package com.salonbook.pro
import android.widget.*
import org.junit.Test
import org.junit.Assert.*
import org.junit.runner.RunWith
import org.robolectric.Robolectric
import org.robolectric.RobolectricTestRunner
import org.robolectric.annotation.Config

@RunWith(RobolectricTestRunner::class)
@Config(sdk=[34])
class SharedCalendarActivityTest {
    @Test fun offlineRecovery(){
        val controller=Robolectric.buildActivity(SharedCalendarActivity::class.java).setup()
        val activity=controller.get()
        val scroll=activity.findViewById<android.view.ViewGroup>(android.R.id.content).getChildAt(0) as ScrollView
        val root=scroll.getChildAt(0) as LinearLayout
        val views=(0 until root.childCount).map{root.getChildAt(it)}
        fun button(text:String)=views.filterIsInstance<Button>().single{it.text.toString()==text}
        fun visibleText()=views.filterIsInstance<TextView>().filterNot{it is Button}.joinToString(" "){it.text.toString()}
        assertTrue(visibleText().contains("09:00"))
        button("Simulate connection loss").performClick()
        assertFalse(visibleText().contains("09:00"))
        assertFalse(button("Cancel test appointment").isEnabled)
        assertFalse(button("Reschedule test appointment").isEnabled)
        button("Restore simulated connection").performClick()
        assertTrue(visibleText().contains("09:00"))
        assertTrue(button("Cancel test appointment").isEnabled)
        controller.pause().stop().destroy()
    }
}
