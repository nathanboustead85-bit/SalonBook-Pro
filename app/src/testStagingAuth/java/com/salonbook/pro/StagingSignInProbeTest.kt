package com.salonbook.pro

import org.junit.Assert.*
import org.junit.Test
import org.json.JSONObject
import java.util.Base64

class StagingSignInProbeTest {
    private val uid = "phase78-auth-"+"a".repeat(32)
    private val email = uid+"@example.com"
    private val key = "a".repeat(30)
    private fun response(verified: Boolean = true, subject: String = uid, expires: Long = 200): JSONObject {
        val claims = JSONObject().put("aud","boustio-staging").put("iss",StagingAuthBoundary.ISSUER).put("sub",subject).put("email_verified",verified).put("iat",50).put("exp",expires)
        val token = "header."+Base64.getUrlEncoder().withoutPadding().encodeToString(claims.toString().toByteArray())+".signature"
        return JSONObject().put("localId",uid).put("idToken",token)
    }
    @Test fun projectCheckPrecedesLogin() {
        val paths = mutableListOf<String>()
        val probe = StagingSignInProbe { path, _, body ->
            paths.add(path)
            if (path == "projects") { assertNull(body); JSONObject().put("projectId","1035453677284") }
            else { assertEquals(email,body!!.getString("email")); response() }
        }
        assertTrue(probe.verify(key,email,"synthetic",100))
        assertEquals(listOf("projects","accounts:signInWithPassword"),paths)
    }
    @Test fun wrongProjectNeverReceivesPassword() {
        val paths = mutableListOf<String>()
        val probe = StagingSignInProbe { path, _, body -> paths.add(path); assertNull(body); JSONObject().put("projectId","wrong") }
        assertFalse(probe.verify(key,email,"synthetic",100))
        assertEquals(listOf("projects"),paths)
    }
    @Test fun invalidInputNeverUsesTransport() {
        val probe = StagingSignInProbe { _,_,_ -> throw AssertionError("Unexpected request") }
        assertFalse(probe.verify(key,"ordinary@example.com","synthetic",100))
        assertFalse(probe.verify("bad",email,"synthetic",100))
        assertFalse(probe.verify(key,email,"",100))
    }
    @Test fun rejectedClaimsAndTransportFailure() {
        for (login in listOf(response(false),response(subject="wrong"),response(expires=100),JSONObject())) {
            val probe = StagingSignInProbe { path,_,_ -> if(path=="projects") JSONObject().put("projectId","1035453677284") else login }
            assertFalse(probe.verify(key,email,"synthetic",100))
        }
        val probe = StagingSignInProbe { _,_,_ -> throw java.io.IOException("offline") }
        assertFalse(probe.verify(key,email,"synthetic",100))
    }
}
