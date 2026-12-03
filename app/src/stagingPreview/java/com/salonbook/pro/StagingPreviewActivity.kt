package com.salonbook.pro

import android.app.Activity
import android.os.Bundle
import android.widget.TextView

class StagingPreviewActivity : Activity() {
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        setContentView(TextView(this).apply {
            text = "Boustio STAGING\n\nTarget: boustio-staging\nConnection disabled pending approval.\nNo DEV access or live bookings."
            textSize = 20f
            setPadding(32, 48, 32, 32)
        })
    }
}
