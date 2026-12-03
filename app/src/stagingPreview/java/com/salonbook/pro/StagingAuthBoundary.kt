package com.salonbook.pro

import org.json.JSONObject
import java.util.Base64

// Local claim validation is a routing guard, not signature verification.
// Only Firebase-issued tokens accepted by the staging server can authorise access.
object StagingAuthBoundary {
    const val PROJECT = "boustio-staging"
    const val PROJECT_NUMBER = "1035453677284"
    const val ISSUER = "https://securetoken.google.com/boustio-staging"
    const val AUTH_BASE = "https://identitytoolkit.googleapis.com/v1/"
    fun acceptsProject(projectNumber: String): Boolean = projectNumber == PROJECT_NUMBER
    fun acceptsClaims(token: String, expectedUid: String, nowSeconds: Long): Boolean {
        if (!expectedUid.matches(Regex("phase78-auth-[0-9a-f]{32}"))) return false
        return try {
            val parts = token.split('.')
            if (parts.size != 3 || parts.any { it.isBlank() } || token.length > 16384) return false
            val claims = JSONObject(String(Base64.getUrlDecoder().decode(parts[1]), Charsets.UTF_8))
            claims.optString("aud") == PROJECT &&
                claims.optString("iss") == ISSUER &&
                claims.optString("sub") == expectedUid &&
                claims.opt("email_verified") == true &&
                claims.optLong("exp", 0) > nowSeconds &&
                claims.optLong("iat", Long.MAX_VALUE) <= nowSeconds
        } catch (_: Exception) { false }
    }
}
