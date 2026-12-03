package com.salonbook.pro

import android.app.Activity
import android.os.Bundle
import android.widget.*
import android.text.InputType
import org.json.JSONObject
import java.net.URL
import java.net.URLEncoder
import javax.net.ssl.HttpsURLConnection

class StagingSignInActivity : Activity() {
    private val attempts = StagingAttemptState()
    private lateinit var sign: Button
    private lateinit var status: TextView
    private lateinit var password: EditText
    private lateinit var key: EditText
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        val layout = LinearLayout(this).apply { orientation = LinearLayout.VERTICAL; setPadding(32,48,32,32) }
        status = TextView(this).apply { text = "Boustio STAGING — synthetic authentication only"; textSize = 20f }
        key = EditText(this).apply { hint = "Staging web API key"; inputType = 129; isSaveEnabled = false }
        val email = EditText(this).apply { hint = "Synthetic test email"; inputType = 33; isSaveEnabled = false }
        password = EditText(this).apply { hint = "Temporary password"; inputType = 129; isSaveEnabled = false }
        sign = Button(this).apply { text = "Test staging sign-in" }
        val clear = Button(this).apply { text = "Clear / sign out" }
        listOf(status,key,email,password,sign,clear).forEach { layout.addView(it) }
        setContentView(layout)
        window.addFlags(android.view.WindowManager.LayoutParams.FLAG_SECURE)
        clear.setOnClickListener { attempts.cancel(); sign.isEnabled = true; password.text.clear(); key.text.clear(); status.text = "Signed out" }
        sign.setOnClickListener {
            val address = email.text.toString().trim()
            val uid = address.removeSuffix("@example.com")
            if (address != uid+"@example.com" || !uid.matches(Regex("phase78-auth-[0-9a-f]{32}"))) { status.text = "Synthetic account required"; return@setOnClickListener }
            val apiKey = key.text.toString().trim()
            val pass = password.text.toString()
            password.text.clear()
            val attempt = attempts.begin() ?: return@setOnClickListener
            sign.isEnabled = false
            status.text = "Checking staging project…"
            Thread {
                val result = try {
                    require(StagingSignInProbe(::request).verify(apiKey,address,pass,System.currentTimeMillis()/1000))
                    "Verified staging sign-in succeeded. Token discarded; no database access."
                } catch (_: Exception) { "Sign-in rejected or unavailable. No session retained." }
                runOnUiThread { if (!isFinishing && !isDestroyed && attempts.complete(attempt)) { status.text = result; sign.isEnabled = true } }
            }.start()
        }
    }
    override fun onStop() { attempts.cancel(); sign.isEnabled = true; password.text.clear(); key.text.clear(); status.text = "Signed out"; super.onStop() }
    private fun request(path: String, apiKey: String, payload: JSONObject?): JSONObject {
        require(path == "projects" || path == "accounts:signInWithPassword")
        val connection = URL(StagingAuthBoundary.AUTH_BASE+path+"?key="+URLEncoder.encode(apiKey,"UTF-8")).openConnection() as HttpsURLConnection
        try {
            connection.instanceFollowRedirects = false
            connection.connectTimeout = 10000
            connection.readTimeout = 10000
            connection.useCaches = false
            if (payload != null) {
                connection.requestMethod = "POST"
                connection.doOutput = true
                connection.setRequestProperty("Content-Type","application/json")
                connection.outputStream.use { it.write(payload.toString().toByteArray(Charsets.UTF_8)) }
            }
            require(connection.responseCode == 200)
            val bytes = connection.inputStream.use { input ->
                val output = java.io.ByteArrayOutputStream()
                val buffer = ByteArray(4096)
                while (true) { val n = input.read(buffer); if (n < 0) break; require(output.size()+n <= 65536); output.write(buffer,0,n) }
                output.toByteArray()
            }
            return JSONObject(String(bytes,Charsets.UTF_8))
        } finally { connection.disconnect() }
    }
}
