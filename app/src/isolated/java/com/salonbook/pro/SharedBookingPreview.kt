package com.salonbook.pro

import org.json.JSONObject

// Isolated flavor only; no local appointment storage or production transport.
internal class SharedBookingPreview(
    private val session: () -> Pair<String, String>?,
    private val online: () -> Boolean,
    private val transport: (String, String, String) -> Pair<Int, String>
) {
    private fun currentSession() = try { session() } catch (e: Exception) {
        if (e is InterruptedException) Thread.currentThread().interrupt()
        null
    }
    private fun connected() = try { online() } catch (e: Exception) {
        if (e is InterruptedException) Thread.currentThread().interrupt()
        false
    }

    private fun validDay(date: String) = try {
        java.time.LocalDate.parse(date).year > 0
    } catch (_: java.time.format.DateTimeParseException) { false }

    fun submit(route: String, body: JSONObject): JSONObject {
        require(route in setOf("business-booking", "business-manage"))
        val worker = Thread.currentThread()
        check(!worker.isInterrupted) { "Cancelled before submission" }
        val before = currentSession()?.takeIf { it.first.isNotBlank() && it.second.isNotBlank() }
            ?: error("Test session required")
        val payload = body.toString()
        require(body.getString("slug") == before.first)
        val bookingKey = if (route == "business-booking") {
            val key = body.opt("key")
            require(key is String && key.matches(Regex("[a-zA-Z0-9-]{1,80}")))
            key
        } else null
        val revision = body.opt("revision")
        val action = body.opt("action")
        val appointment = body.opt("id")
        if (route == "business-manage") {
            // A confirmed change must still fit the calendar's integer revision.
            check(appointment is String && appointment.matches(Regex("synthetic-[a-zA-Z0-9-]{1,80}")) &&
                revision is Int && revision in 0 until Int.MAX_VALUE &&
                (action == "cancel" || action == "reschedule")) {
                "Invalid change request. Refresh the calendar before retrying."
            }
        } else {
            val identifier = Regex("[a-zA-Z0-9-]{1,80}")
            check(listOf("service", "staff").all { field ->
                val value = body.opt(field)
                value is String && identifier.matches(value)
            }) { "Select a service and professional before booking." }
        }
        if (route == "business-booking" || action == "reschedule") {
            val date = body.opt("date")
            val start = body.opt("start")
            // Both operations use the shared service's quarter-hour schedule.
            check(date is String && date.matches(Regex("[0-9]{4}-[0-9]{2}-[0-9]{2}")) &&
                validDay(date) && start is String &&
                start.matches(Regex("(?:[01][0-9]|2[0-3]):(?:00|15|30|45)"))) {
                "Choose a valid date and start time."
            }
        }
        check(connected()) { "Offline; no change submitted" }
        check(currentSession() == before && body.toString() == payload) {
            "Session or request changed. No change submitted."
        }
        check(!worker.isInterrupted) { "Cancelled before submission" }
        val (status, raw) = try {
            transport(route, before.second, payload)
        } catch (failure: Exception) {
            // A malformed length or broken stream can follow a successful server commit.
            if (failure is InterruptedException) worker.interrupt()
            // No transport exception proves the server did not commit. Keep
            // response and connection details out of the caller's recovery message.
            error("Change unconfirmed. Refresh the calendar before retrying.")
        }
        check(!worker.isInterrupted) { "Change unconfirmed. Refresh the calendar before retrying." }
        check(connected() && currentSession() == before) { "Session or connection changed; reconcile before retrying" }
        check(status == 200 || status == 201) { "Change not confirmed; refresh calendar" }
        val receipt = try {
            singleReply(raw, flatReceipt = true)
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
            check(id == "synthetic-" + bookingKey) {
                "Unexpected booking receipt. Refresh the calendar."
            }
        } else {
            val result = receipt.opt("revision")
            val repeatedLegacy = action == "cancel" && revision == 0 && result == 0 &&
                receipt.opt("alreadyCancelled") == true && receipt.opt("slug") == before.first &&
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
        check(!worker.isInterrupted) { "Change unconfirmed. Refresh the calendar before retrying." }
        return receipt
    }
}
