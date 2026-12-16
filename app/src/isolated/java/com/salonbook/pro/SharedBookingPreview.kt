package com.salonbook.pro

import com.google.gson.Strictness
import com.google.gson.stream.JsonReader
import com.google.gson.stream.JsonToken
import org.json.JSONObject

// Isolated flavor only; no local appointment storage or production transport.
internal class SharedBookingPreview(
    private val session: () -> Pair<String, String>?,
    private val online: () -> Boolean,
    private val transport: (String, String, String) -> Pair<Int, String>
) {
    private fun currentSession() = try { session() } catch (_: Exception) { null }
    private fun connected() = try { online() } catch (_: Exception) { false }

    // Mutation receipts are flat. Reject duplicate names and lenient JSON syntax
    // before deciding whether a calendar change was confirmed.
    private fun readConfirmation(raw: String): JSONObject = JsonReader(raw.reader()).use { input ->
        input.strictness = Strictness.STRICT
        val receipt = JSONObject()
        input.beginObject()
        while (input.hasNext()) {
            val name = input.nextName()
            check(!receipt.has(name) && receipt.length() < 6)
            when (input.peek()) {
                JsonToken.BOOLEAN -> receipt.put(name, input.nextBoolean())
                JsonToken.STRING -> receipt.put(name, input.nextString())
                JsonToken.NUMBER -> receipt.put(name, input.nextString().toInt())
                else -> error("Unexpected receipt value")
            }
        }
        input.endObject()
        check(input.peek() == JsonToken.END_DOCUMENT)
        receipt
    }

    fun submit(route: String, body: JSONObject): JSONObject {
        require(route in setOf("business-booking", "business-manage"))
        val before = currentSession()?.takeIf { it.first.isNotBlank() && it.second.isNotBlank() }
            ?: error("Test session required")
        val payload = body.toString()
        require(body.getString("slug") == before.first)
        val bookingKey = if (route == "business-booking" && body.has("key")) {
            val key = body.opt("key")
            require(key is String && key.matches(Regex("[a-zA-Z0-9-]{1,80}")))
            key
        } else null
        val revision = body.opt("revision")
        val action = body.opt("action")
        val appointment = body.opt("id")
        if (route == "business-manage") {
            // A confirmed change must still fit the calendar's integer revision.
            check(revision is Int && revision in 0 until Int.MAX_VALUE &&
                (action == "cancel" || action == "reschedule")) {
                "Invalid change request. Refresh the calendar before retrying."
            }
        }
        check(connected()) { "Offline; no change submitted" }
        check(currentSession() == before && body.toString() == payload) {
            "Session or request changed. No change submitted."
        }
        val (status, raw) = try {
            transport(route, before.second, payload)
        } catch (failure: Exception) {
            // A malformed length or broken stream can follow a successful server commit.
            if (failure !is java.io.IOException && failure !is IllegalStateException &&
                failure !is IllegalArgumentException) throw failure
            error("Change unconfirmed. Refresh the calendar before retrying.")
        }
        check(connected() && currentSession() == before) { "Session or connection changed; reconcile before retrying" }
        check(status == 200 || status == 201) { "Change not confirmed; refresh calendar" }
        val receipt = try {
            readConfirmation(raw)
        } catch (_: Exception) {
            error("Change unconfirmed. Refresh the calendar before retrying.")
        }
        check(receipt.opt("synthetic") == true && receipt.opt("acceptingBookings") == false) {
            "Change unconfirmed. Refresh the calendar before retrying."
        }
        if (route == "business-booking") {
            check(receipt.length() == 3) { "Unexpected booking fields. Refresh the calendar." }
            val id = receipt.opt("id")
            check(id is String && id.matches(Regex("synthetic-[a-zA-Z0-9-]{1,80}"))) {
                "Missing booking receipt. Refresh the calendar."
            }
            check(bookingKey == null || id == "synthetic-" + bookingKey) {
                "Unexpected booking receipt. Refresh the calendar."
            }
        } else {
            val result = receipt.opt("revision")
            val repeatedLegacy = action == "cancel" && revision == 0 && result == 0 &&
                receipt.opt("alreadyCancelled") == true && receipt.opt("slug") == before.first &&
                appointment is String && appointment.matches(Regex("synthetic-[a-zA-Z0-9-]{1,80}")) &&
                receipt.opt("id") == appointment
            check(receipt.length() == (if (repeatedLegacy) 6 else 3)) {
                "Unexpected change fields. Refresh the calendar."
            }
            check(status == 200 && revision is Int && revision >= 0 && result is Int &&
                (result > 0 || repeatedLegacy)) {
                "Invalid change receipt. Refresh the calendar."
            }
            // The server returns the current revision for an already cancelled booking.
            check(when (action) {
                "reschedule" -> result - 1 == revision
                "cancel" -> result >= revision
                else -> false
            }) { "Unexpected booking revision. Refresh the calendar." }
        }
        // The original request may have committed while the caller edited the form.
        check(body.toString() == payload) {
            "Request changed during submission. Refresh the calendar before retrying."
        }
        return receipt
    }
}
