package com.salonbook.pro

import android.app.Activity
import android.app.AlertDialog
import android.os.Bundle
import android.os.Handler
import android.os.Looper
import android.graphics.Color
import android.widget.*
import android.view.View

// Offline Samsung UI rehearsal. Never connects to a server or legacy storage.
class SharedCalendarActivity : Activity() {
    private val handler=Handler(Looper.getMainLooper())
    private var connected=true
    private var cancelled=false
    private var time="09:00"
    private var revision=0
    private lateinit var status: TextView
    private lateinit var appointment: TextView
    private lateinit var move: Button
    private lateinit var cancel: Button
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
        button("Refresh preview"){render()}
        button("Simulate connection loss"){connected=false;render()}
        button("Restore simulated connection"){connected=true;render()}
        move=button("Reschedule test appointment"){confirm(false)}
        cancel=button("Cancel test appointment"){confirm(true)}
        setContentView(ScrollView(this).apply{addView(root)})
        render()
    }
    private fun confirm(isCancel:Boolean){
        if(!connected||cancelled)return
        val expected=revision
        AlertDialog.Builder(this).setTitle(if(isCancel)"Cancel synthetic appointment?" else "Move synthetic appointment to 15:00?")
            .setMessage("Preview only. No customer will be contacted.")
            .setNegativeButton("Go back",null)
            .setPositiveButton("Confirm"){_,_->
                if(connected&&!cancelled&&revision==expected){
                    if(isCancel)cancelled=true else time="15:00"
                    revision++
                }
                render()
            }.show()
    }
    private fun render(){
        status.text=if(connected)"Simulated connection ready" else "Offline — appointment data unavailable"
        appointment.text=if(connected)"Test haircut • "+time+" • "+(if(cancelled)"Cancelled" else "Confirmed")+" • Revision "+revision else ""
        move.isEnabled=connected&&!cancelled&&time!="15:00"
        cancel.isEnabled=connected&&!cancelled
    }
    override fun onResume(){super.onResume();handler.removeCallbacks(tick);handler.post(tick)}
    override fun onPause(){handler.removeCallbacks(tick);super.onPause()}
}
