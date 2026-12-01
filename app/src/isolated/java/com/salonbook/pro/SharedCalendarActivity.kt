package com.salonbook.pro

import android.app.Activity
import android.app.AlertDialog
import android.os.Bundle
import android.os.Handler
import android.os.Looper
import android.graphics.Color
import android.widget.*
import android.view.View
import org.json.JSONObject
import org.json.JSONArray

// Offline Samsung UI rehearsal. Never connects to a server or legacy storage.
class SharedCalendarActivity : Activity() {
    private val handler=Handler(Looper.getMainLooper())
    private var connected=true
    private var active=true
    private var calendarGrant=true
    private var customerGrant=true
    private var amendGrant=true
    private var cancelGrant=true
    private var permissionEpoch=0
    private lateinit var customer: TextView
    private fun changePermissions(change:()->Unit){change();permissionEpoch++;render()}
    private fun canRead()=connected&&active&&calendarGrant
    private fun canManage(isCancel:Boolean)=canRead()&&(if(isCancel)cancelGrant else amendGrant)&&!cancelled
    private var cancelled=false
    private var time="09:00"
    private var revision=0
    private lateinit var status: TextView
    private lateinit var appointment: TextView
    private lateinit var move: Button
    private lateinit var cancel: Button
    // The same fail-closed read boundary exercised against real Firebase in CI.
    // This downloadable APK deliberately retains its offline-only transport.
    private val employeeReads=EmployeeReadPreview(
        { if(active) "kody-blends" to "simulation-"+permissionEpoch else null },
        { connected },
        { route,slug,_ ->
            check(if(route=="calendar") calendarGrant else customerGrant)
            val rows=JSONArray()
            if(route=="calendar") rows.put(JSONObject().put("label","Test haircut • "+time+" • "+(if(cancelled)"Cancelled" else "Confirmed")+" • Revision "+revision))
            else rows.put(JSONObject().put("label","Synthetic customer directory: Test customer"))
            JSONObject().put("slug",slug).put("previewOnly",true).put("acceptingBookings",false)
                .put(if(route=="calendar") "appointments" else "customers",rows)
        }
    )
    private val tick=object:Runnable {
        override fun run(){render();handler.postDelayed(this,3000)}
    }
    override fun onCreate(savedInstanceState:Bundle?){
        super.onCreate(savedInstanceState)
        val root=LinearLayout(this).apply {
            orientation=LinearLayout.VERTICAL
            setPadding(24,32,24,24)
            setBackgroundColor(Color.WHITE)
        }
        fun label(value:String,size:Float)=TextView(this).apply{text=value;textSize=size;setTextColor(Color.rgb(13,92,87));root.addView(this)}
        fun button(value:String,action:()->Unit)=Button(this).apply{text=value;setOnClickListener{action()};root.addView(this)}
        label("Boustio | Shared calendar TEST",24f)
        label("Offline simulation • synthetic appointments only",16f)
        status=label("",18f)
        appointment=label("",20f)
        customer=label("",16f)
        button("Simulate customer permission withdrawal"){changePermissions{customerGrant=false}}
        button("Simulate calendar permission withdrawal"){changePermissions{calendarGrant=false}}
        button("Simulate appointment management withdrawal"){changePermissions{amendGrant=false;cancelGrant=false}}
        button("Simulate employee membership withdrawal"){changePermissions{active=false}}
        button("Restore simulated employee permissions"){changePermissions{active=true;calendarGrant=true;customerGrant=true;amendGrant=true;cancelGrant=true}}
        button("Refresh preview"){render()}
        button("Simulate connection loss"){changePermissions{connected=false}}
        button("Restore simulated connection"){changePermissions{connected=true}}
        move=button("Reschedule test appointment"){confirm(false)}
        cancel=button("Cancel test appointment"){confirm(true)}
        setContentView(ScrollView(this).apply{addView(root)})
        render()
    }
    private fun confirm(isCancel:Boolean){
        if(!canManage(isCancel))return
        val expected=revision
        val epoch=permissionEpoch
        AlertDialog.Builder(this).setTitle(if(isCancel)"Cancel synthetic appointment?" else "Move synthetic appointment to 15:00?")
            .setMessage("Preview only. No customer will be contacted.")
            .setNegativeButton("Go back",null)
            .setPositiveButton("Confirm"){_,_->
                if(canManage(isCancel)&&revision==expected&&permissionEpoch==epoch){
                    if(isCancel)cancelled=true else time="15:00"
                    revision++
                }
                render()
            }.show()
    }
    private fun render(){
        status.text=when { !connected -> "Offline — appointment data unavailable"; !active -> "Employee access withdrawn"; !calendarGrant -> "Calendar permission withdrawn"; else -> "Simulated connection ready" }
        employeeReads.refresh("calendar",{appointment.text=""},{data->
            appointment.text=data.getJSONArray("appointments").getJSONObject(0).getString("label")
        })
        employeeReads.refresh("customers",{customer.text=""},{data->
            customer.text=data.getJSONArray("customers").getJSONObject(0).getString("label")
        })
        move.isEnabled=canManage(false)&&time!="15:00"
        cancel.isEnabled=canManage(true)
    }
    override fun onResume(){super.onResume();handler.removeCallbacks(tick);handler.post(tick)}
    override fun onPause(){handler.removeCallbacks(tick);permissionEpoch++;appointment.text="";customer.text="";move.isEnabled=false;cancel.isEnabled=false;super.onPause()}
}
