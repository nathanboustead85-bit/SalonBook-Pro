package com.salonbook.pro

import android.app.Activity
import android.os.Bundle
import android.widget.TextView

// CI-only entry point; no production Firebase initialization or legacy screens.
class EmulatorEmployeeActivity : Activity() {
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        setContentView(TextView(this).apply {
            text = "Boustio emulator only — no authenticated session"
        })
    }
}
