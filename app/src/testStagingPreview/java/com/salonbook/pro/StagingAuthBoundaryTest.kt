package com.salonbook.pro

import org.junit.Assert.*
import org.junit.Test
import org.json.JSONObject
import java.util.Base64

class StagingAuthBoundaryTest {
    private val uid = "phase78-auth-" + "a".repeat(32)
    private fun token(aud: String = "boustio-staging", iss: String = StagingAuthBoundary.ISSUER, sub: String = uid, verified: Boolean = true, exp: Long = 200, iat: Long = 50): String {
        val json = JSONObject().put("aud", aud).put("iss", iss).put("sub", sub).put("email_verified", verified).put("exp", exp).put("iat", iat)
        return "header." + Base64.getUrlEncoder().withoutPadding().encodeToString(json.toString().toByteArray()) + ".signature"
    }
    @Test fun projectBoundary() {
        assertTrue(StagingAuthBoundary.acceptsProject("1035453677284"))
        assertFalse(StagingAuthBoundary.acceptsProject("salonbook-pro-ad5ff"))
        assertFalse(StagingAuthBoundary.acceptsProject(""))
    }
    @Test fun claimBoundary() {
        fun check(t: String) = StagingAuthBoundary.acceptsClaims(t, uid, 100)
        assertTrue(check(token()))
        assertFalse(check(token(aud="salonbook-pro-ad5ff")))
        assertFalse(check(token(iss="https://securetoken.google.com/salonbook-pro-ad5ff")))
        assertFalse(check(token(sub="other")))
        assertFalse(check(token(verified=false)))
        assertFalse(check(token(exp=100)))
        assertFalse(check(token(iat=101)))
        assertFalse(check("malformed"))
        assertFalse(StagingAuthBoundary.acceptsClaims(token(sub="real-user"), "real-user", 100))
    }
}
