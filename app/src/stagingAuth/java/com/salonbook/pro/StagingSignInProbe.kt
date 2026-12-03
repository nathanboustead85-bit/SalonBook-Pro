package com.salonbook.pro

import org.json.JSONObject

// Injectable transport allows isolated tests without any Firebase credentials.
internal class StagingSignInProbe(private val request: (String, String, JSONObject?) -> JSONObject) {
    fun verify(apiKey: String, address: String, password: String, now: Long): Boolean {
        val uid = address.removeSuffix("@example.com")
        if (address != uid+"@example.com" || !uid.matches(Regex("phase78-auth-[0-9a-f]{32}"))) return false
        if (!apiKey.matches(Regex("[A-Za-z0-9_-]{20,100}")) || password.isEmpty()) return false
        return try {
            val config = request("projects", apiKey, null)
            if (!StagingAuthBoundary.acceptsProject(config.getString("projectId"))) return false
            val login = request("accounts:signInWithPassword", apiKey, JSONObject().put("email",address).put("password",password).put("returnSecureToken",true))
            login.getString("localId") == uid && StagingAuthBoundary.acceptsClaims(login.getString("idToken"),uid,now)
        } catch (_: Exception) { false }
    }
}
