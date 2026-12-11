package com.salonbook.pro

import java.io.InputStream
import java.util.Locale
import java.util.UUID
import org.json.JSONArray
import org.json.JSONObject

internal object SmartImport {
    data class Contact(val name: String, val phone: String, val email: String, val notes: String)
    data class Review(val row: Int, val contact: Contact, val issue: String?)
    data class Preview(val mapping: String, val rows: List<Review>) {
        val ready = rows.filter { it.issue == null }.map { it.contact }
    }

    fun read(input: InputStream): String {
        val bytes = ByteArray(1024 * 1024 + 1)
        var n = 0
        while (n < bytes.size) {
            val size = input.read(bytes, n, bytes.size - n)
            if (size < 0) break
            require(size > 0)
            n += size
        }
        require(n < bytes.size) { "Choose a CSV up to 1 MB." }
        return Charsets.UTF_8.newDecoder().decode(java.nio.ByteBuffer.wrap(bytes, 0, n)).toString()
    }

    private fun parse(input: String): List<List<String>> {
        val text = input.removePrefix("\uFEFF").replace("\r\n", "\n").replace('\r', '\n')
        val rows = mutableListOf<List<String>>()
        val row = mutableListOf<String>()
        val cell = StringBuilder()
        var quoted = false
        var closed = false
        var i = 0
        while (i <= text.length) {
            val c = if (i == text.length) '\n' else text[i]
            i++
            if (quoted) {
                if (c != '"') cell.append(c)
                else if (text.getOrNull(i) == '"') { cell.append('"'); i++ }
                else { quoted = false; closed = true }
            } else if (c == ',' || c == '\n') {
                row.add(cell.toString().trim())
                require(row.size <= 64) { "Too many columns." }
                closed = false
                cell.clear()
                if (c == '\n') {
                    if (row.any { it.isNotBlank() }) rows.add(row.toList())
                    require(rows.size <= 501) { "Choose up to 500 customers at a time." }
                    row.clear()
                }
            } else {
                require(!closed) { "Unexpected text after a quote." }
                if (c == '"') {
                    require(cell.isEmpty()) { "Unexpected quote in CSV." }
                    quoted = true
                } else cell.append(c)
            }
        }
        require(!quoted && rows.size > 1) { "Check CSV quotes, headers and data rows." }
        return rows
    }

    private fun key(s: String) = s.trim().lowercase(Locale.ROOT).replace(Regex("\\s+"), " ")
    private fun phoneKey(s: String): String {
        val digits = s.filter { it in '0'..'9' }.removePrefix("00")
        return if (digits.startsWith("0")) "44" + digits.drop(1) else digits
    }

    fun preview(text: String, clients: String, bookings: String): Preview {
        val rows = parse(text)
        val header = rows.first()
        val columns = mutableMapOf<String, Int>()
        header.forEachIndexed { index, title ->
            val field = when (key(title).replace(Regex("[ _-]"), "")) {
                "name", "fullname", "customername", "clientname" -> "Name"
                "first", "firstname", "givenname" -> "First name"
                "last", "lastname", "surname", "familyname" -> "Surname"
                "phone", "telephone", "mobile", "phonenumber", "mobilenumber" -> "Phone"
                "email", "emailaddress" -> "Email"
                "notes", "note", "clientnotes" -> "Notes"
                else -> return@forEachIndexed
            }
            require(columns.put(field, index) == null) { "Multiple columns match $field." }
        }
        require("Name" in columns || "First name" in columns) { "Include Name or First Name in a comma-separated header." }
        if ("Name" in columns) { columns.remove("First name"); columns.remove("Surname") }
        val names = mutableSetOf<String>()
        val phones = mutableSetOf<String>()
        val emails = mutableSetOf<String>()
        fun remember(c: Contact) {
            names.add(key(c.name))
            if (c.phone.isNotBlank()) phones.add(phoneKey(c.phone))
            if (c.email.isNotBlank()) emails.add(key(c.email))
        }
        val saved = JSONArray(clients)
        for (i in 0 until saved.length()) {
            val r = saved.getJSONObject(i)
            require(r.getString("name").isNotBlank())
            remember(Contact(r.getString("name"), r.optString("phone"), r.optString("email"), ""))
        }
        val diary = JSONArray(bookings)
        for (i in 0 until diary.length()) names.add(key(diary.getJSONObject(i).optString("client")))
        val review = rows.drop(1).mapIndexed { index, row ->
            fun get(field: String) = columns[field]?.let { row.getOrNull(it) }.orEmpty()
            val name = if ("Name" in columns) get("Name") else (get("First name") + " " + get("Surname")).trim()
            val c = Contact(name, get("Phone"), get("Email"), get("Notes"))
            val issue = when {
                row.size != header.size -> "Wrong column count"
                name.isBlank() || name.length > 120 || name.any { it.isISOControl() } -> "Invalid name"
                c.notes.length > 2000 -> "Notes too long"
                c.phone.isNotBlank() && (c.phone.length > 40 || !c.phone.matches(Regex("\\+?[0-9 ().-]+")) ||
                    phoneKey(c.phone).length !in 7..15) -> "Invalid phone"
                c.email.isNotBlank() && (c.email.length > 254 || !c.email.matches(Regex("[^@\\s]+@[^@\\s]+\\.[^@\\s]+"))) -> "Invalid email"
                key(name) in names -> "Name already listed"
                c.phone.isNotBlank() && phoneKey(c.phone) in phones -> "Phone already listed"
                c.email.isNotBlank() && key(c.email) in emails -> "Email already listed"
                else -> null
            }
            if (issue == null) remember(c)
            Review(index + 1, c, issue)
        }
        return Preview(columns.entries.joinToString { (field, i) -> "${header[i]} → $field" } +
            " • ${header.size - columns.size} ignored", review)
    }

    fun append(original: String, preview: Preview): String {
        require(preview.ready.isNotEmpty())
        val prefix = original.trimEnd()
        require(prefix.endsWith("]"))
        val separator = if (JSONArray(original).length() == 0) "" else ","
        return prefix.dropLast(1) + separator + preview.ready.joinToString(",") { c ->
            JSONObject().put("id", UUID.randomUUID().toString()).put("name", c.name)
                .put("phone", c.phone).put("email", c.email).put("notes", c.notes).toString()
        } + "]"
    }

    fun fingerprint(value: String) = java.security.MessageDigest.getInstance("SHA-256")
        .digest(value.toByteArray()).joinToString("") { "%02x".format(it) }

    fun token(original: String, updated: String, bookings: String) =
        listOf(original.trimEnd().length - 1, fingerprint(updated), fingerprint(bookings),
            fingerprint(original.trimEnd())).joinToString(":")

    fun undo(current: String, bookings: String, token: String): String {
        val fields = token.split(":")
        require(fields.size == 4 && fields[1] == fingerprint(current) && fields[2] == fingerprint(bookings))
        val previous = current.take(fields.first().toInt()) + "]"
        require(fingerprint(previous) == fields[3])
        JSONArray(previous)
        return previous
    }
}
