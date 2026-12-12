package com.salonbook.pro

import java.io.InputStream
import java.util.Locale
import java.util.UUID
import org.json.JSONArray
import org.json.JSONObject

internal object SmartImport {
    const val template = "First Name,Surname,Phone,Email,Notes\r\n"
    val fields = listOf("Name", "First name", "Surname", "Phone", "Email", "Notes")
    data class Source(val rows: List<List<String>>, val suggested: Map<String, Int>, val ambiguous: Set<String>) {
        val header get() = rows.first()
    }

    data class Contact(val name: String, val phone: String, val email: String, val notes: String)
    data class Review(val row: Int, val contact: Contact, val issue: String?)
    data class Preview(val mapping: String, val rows: List<Review>) {
        val issues = rows.mapNotNull { row -> row.issue?.let { "Record ${row.row}: $it" } }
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
        require(n < bytes.size) { "Choose a CSV or XLSX up to 1 MB." }
        if (n >= 4 && bytes[0] == 80.toByte() && bytes[1] == 75.toByte() &&
            bytes[2] == 3.toByte() && bytes[3] == 4.toByte()) {
            return ExcelImport.read(bytes.inputStream(0, n))
        }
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
                    require(rows.size <= 501) { "Choose up to 500 records at a time." }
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

    private fun key(s: String) = java.text.Normalizer.normalize(s, java.text.Normalizer.Form.NFC)
        .trim().lowercase(Locale.ROOT).replace(Regex("[\\s\\p{Z}]+"), " ")
    private fun phoneKey(s: String): String {
        val digits = s.filter { it in '0'..'9' }.removePrefix("00")
        return when {
            digits.startsWith("440") -> "44" + digits.drop(3)
            digits.startsWith("0") -> "44" + digits.drop(1)
            else -> digits
        }
    }

    fun source(text: String): Source {
        val rows = parse(text)
        val header = rows.first()
        val columns = mutableMapOf<String, Int>()
        require(header.all { it.length <= 100 && it.none { ch -> ch.isISOControl() } }) {
            "Use single-line column headings up to 100 characters."
        }
        val ambiguous = mutableSetOf<String>()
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
            if (columns.put(field, index) != null) ambiguous.add(field)
        }
        ambiguous.forEach { columns.remove(it) }
        if ("Name" in columns) { columns.remove("First name"); columns.remove("Surname") }
        return Source(rows, columns, ambiguous)
    }

    fun preview(text: String, clients: String, bookings: String): Preview {
        val source = source(text)
        require(source.ambiguous.isEmpty()) { "Choose between matching columns." }
        return preview(source, source.suggested, clients, bookings)
    }

    fun validate(header: List<String>, columns: Map<String, Int>) {
        require(columns.all { (field, index) -> field in fields && index in header.indices }) { "Invalid column selection." }
        require(columns.values.distinct().size == columns.size) { "Use each source column only once." }
        require("Name" in columns || "First name" in columns) { "Choose Name or First name." }
        require("Name" !in columns || ("First name" !in columns && "Surname" !in columns)) {
            "Choose either a full name or separate first name and surname columns."
        }
    }

    fun preview(source: Source, columns: Map<String, Int>, clients: String, bookings: String): Preview {
        val rows = source.rows
        val header = source.header
        validate(header, columns)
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
            Review(index + 2, c, issue)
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

    data class Batch(val lines: List<String>, val count: Int, val updated: String?)

    data class DiarySource(val bookings: String, val clients: String, val staff: String,
                           val services: String, val waiting: String) {
        fun links() = listOf(clients, staff, services, waiting).joinToString(":") { fingerprint(it) }
    }

    fun undoDiary(source: DiarySource, token: String, paid: Set<String>): String {
        val previous = undo(source.bookings, source.links(), token)
        val start = JSONArray(previous).length()
        val current = JSONArray(source.bookings)
        require(start < current.length())
        for (i in start until current.length()) require(current.getJSONObject(i).getString("id") !in paid)
        return previous
    }

    fun appointments(csv: String, source: DiarySource): Batch {
        val rows = parse(csv)
        val header = rows.first().map { key(it) }
        require(header.sorted() == listOf("customer", "date", "service", "staff", "time"))
        fun records(raw: String): List<JSONObject> {
            require(raw.trim().let { it.startsWith("[") && it.endsWith("]") })
            val array = JSONArray(raw)
            return (0 until array.length()).map { array.getJSONObject(it) }
        }
        fun index(raw: String, idsRequired: Boolean = true): Map<String, List<JSONObject>> {
            val ids = mutableSetOf<String>()
            return records(raw).groupBy {
                if (idsRequired) require(it.optString("id").isNotBlank() && ids.add(it.getString("id")))
                key(it.get("name") as String).also { name -> require(name.isNotBlank()) }
            }
        }
        val clients = index(source.clients, false)
        val staff = index(source.staff)
        val services = index(source.services)
        val diary = records(source.bookings)
        val days = diary.groupBy {
            val date = it.getString("date")
            require(java.time.LocalDate.parse(date).toString() == date && it.getString("client").isNotBlank())
            date
        }
        data class Slot(val record: JSONObject, val staffId: String, val customer: String,
                        val date: String, val start: Int, val end: Int)
        val pending = mutableMapOf<Int, Slot>()
        val lines = MutableList(rows.size - 1) { "Skip • Wrong column count" }
        rows.drop(1).forEachIndexed { i, row ->
            if (row.size != header.size) return@forEachIndexed
            fun field(name: String) = row[header.indexOf(name)]
            val client = clients[key(field("customer"))]?.singleOrNull()
            val member = staff[key(field("staff"))]?.singleOrNull()
            val service = services[key(field("service"))]?.singleOrNull()
            val date = field("date")
            val time = field("time")
            val issue = when {
                client == null -> "Missing or ambiguous customer"
                member == null -> "Missing or ambiguous staff"
                service == null -> "Missing or ambiguous service"
                !Regex("[0-9]{4}-[0-9]{2}-[0-9]{2}").matches(date) ||
                    runCatching { java.time.LocalDate.parse(date) }.isFailure -> "Invalid date"
                !Regex("([01][0-9]|2[0-3]):[0-5][0-9]").matches(time) -> "Invalid time"
                service.optString("duration").toIntOrNull() == null -> "Invalid service duration"
                !Regex("[0-9]{1,7}([.][0-9]{1,2})?").matches(service.optString("price")) -> "Invalid service price"
                else -> null
            }
            if (issue != null) {
                lines[i] = "Skip • $issue"
                return@forEachIndexed
            }
            val customer = requireNotNull(client).getString("name")
            val staffId = requireNotNull(member).getString("id")
            val serviceId = requireNotNull(service).getString("id")
            // Treat the customer's other appointments as busy even with different staff.
            val busy = JSONArray()
            days[date].orEmpty().forEach { saved ->
                if (key(saved.getString("client")) == key(customer))
                    busy.put(JSONObject(saved.toString()).put("staffId", staffId))
                else busy.put(saved)
            }
            val check = AvailabilityEngine.checkAvailability(date, time, staffId, serviceId,
                source.services, source.staff, busy.toString())
            if (!check.available) {
                lines[i] = "Skip • ${check.reason}"
                return@forEachIndexed
            }
            val minutes = service.getInt("duration")
            val start = time.take(2).toInt() * 60 + time.takeLast(2).toInt()
            val price = service.optString("price").toBigDecimal().setScale(2).toPlainString()
            val treatment = service.getString("name")
            val record = JSONObject().put("id", UUID.randomUUID().toString()).put("client", customer)
                .put("staffId", staffId).put("serviceId", serviceId).put("service", treatment)
                .put("date", date).put("time", time).put("price", price).put("duration", minutes).put("notes", "")
            pending[i] = Slot(record, staffId, customer, date, start, start + minutes)
            lines[i] = "$date $time • $customer • ${member.getString("name")} • $treatment • $minutes min • £$price"
        }
        val accepted = pending.mapNotNull { (i, slot) ->
            if (pending.values.any { other -> other !== slot && other.date == slot.date &&
                    (other.staffId == slot.staffId || other.customer == slot.customer) &&
                    other.start < slot.end && slot.start < other.end }) {
                lines[i] = "Skip • Staff or customer overlap in CSV"
                null
            } else slot.record
        }
        val updated = if (accepted.isEmpty()) null else source.bookings.trimEnd().dropLast(1) +
            (if (diary.isEmpty()) "" else ",") + accepted.joinToString(",") + "]"
        return Batch(lines, accepted.size, updated)
    }

    fun serviceBatch(csv: String, original: String): Batch {
        val preview = services(csv, original)
        val lines = preview.rows.map { row ->
            val status = row.issue?.let { "Skip • $it" } ?: "£${row.price} • ${row.minutes} min"
            "${row.name} — $status"
        }
        return Batch(lines, preview.ready.size,
            if (preview.ready.isEmpty()) null else appendServices(original, preview))
    }

    fun staffBatch(csv: String, original: String, catalogue: String): Batch {
        val rows = parse(csv)
        val header = rows.first().map { key(it) }
        val nameAt = header.indices.single { header[it] in listOf("name", "staff name") }
        val roleAt = header.indices.single { header[it] in listOf("role", "job title") }
        require(header.size == 2 || (header.size == 3 && "services" in header))
        val servicesAt = header.indexOf("services")
        require(original.trim().let { it.startsWith("[") && it.endsWith("]") })
        val team = JSONArray(original)
        val existing = (0 until team.length()).map {
            key(team.getJSONObject(it).get("name") as String).also { n -> require(n.isNotBlank()) }
        }.toSet()
        val saved = JSONArray(catalogue)
        val ids = mutableSetOf<String>()
        val byName = (0 until saved.length()).map {
            val service = saved.getJSONObject(it)
            val id = service.get("id") as String
            require(id.isNotBlank() && ids.add(id))
            key(service.get("name") as String) to id
        }.groupBy({ it.first }, { it.second })
        val data = rows.drop(1)
        val counts = data.groupingBy { key(it.getOrNull(nameAt).orEmpty()) }.eachCount()
        val additions = mutableListOf<JSONObject>()
        fun valid(value: String) = value.isNotBlank() && value.length <= 120 && value.none { it.isISOControl() }
        val lines = data.map { row ->
            val name = row.getOrNull(nameAt).orEmpty()
            val role = row.getOrNull(roleAt).orEmpty()
            val requested = row.getOrNull(servicesAt).orEmpty()
            val labels = if (requested.isBlank()) emptyList() else requested.split('|').map { it.trim() }
            val matches = labels.mapNotNull { byName[key(it)]?.singleOrNull() }
            val issue = when {
                row.size != header.size -> "Wrong column count"
                !valid(name) -> "Invalid name"
                !valid(role) -> "Invalid role"
                key(name) in existing -> "Already saved"
                counts[key(name)] != 1 -> "Repeated in file"
                !labels.all(::valid) || matches.size != labels.size -> "Unknown or ambiguous service"
                matches.distinct().size != matches.size -> "Repeated service"
                else -> null
            }
            if (issue != null) {
                (if (valid(name)) name else "Staff") + " — Skip • $issue"
            } else {
                additions.add(JSONObject().put("id", UUID.randomUUID().toString())
                    .put("name", name).put("role", role).put("publicVisible", false)
                    .put("serviceIds", JSONArray(matches)).put("weeklySchedule", JSONObject())
                    .put("weeklyBreaks", JSONArray()).put("timeOff", JSONArray()).put("hours", "No working days"))
                "$name — $role • " + labels.joinToString(", ").ifEmpty { "No services" }
            }
        }
        val separator = if (team.length() == 0) "" else ","
        val updated = if (additions.isEmpty()) null else
            original.trimEnd().dropLast(1) + separator + additions.joinToString(",") + "]"
        return Batch(lines, additions.size, updated)
    }

    data class ServiceRow(val name: String, val price: String, val minutes: Int, val issue: String?)
    data class ServicePreview(val originalHash: String, val rows: List<ServiceRow>) {
        val ready = rows.filter { it.issue == null }
    }

    fun services(text: String, original: String): ServicePreview {
        val csv = parse(text)
        val header = csv.first().map { key(it) }
        fun column(vararg aliases: String) = header.indices.single { header[it] in aliases }
        val nameIndex = column("name", "service", "service name")
        val priceIndex = column("price", "price (£)", "price gbp")
        val durationIndex = column("duration", "minutes", "duration (minutes)", "duration minutes")
        require(original.trim().let { it.startsWith("[") && it.endsWith("]") })
        val saved = JSONArray(original)
        val names = mutableSetOf<String>()
        for (i in 0 until saved.length()) {
            val name = saved.getJSONObject(i).get("name") as String
            require(name.isNotBlank())
            names.add(key(name))
        }
        val data = csv.drop(1)
        val counts = data.groupingBy { key(it.getOrNull(nameIndex).orEmpty()) }.eachCount()
        val money = Regex("[0-9]{1,7}([.][0-9]{1,2})?")
        return ServicePreview(fingerprint(original), data.map { row ->
            val name = row.getOrNull(nameIndex).orEmpty()
            val amount = row.getOrNull(priceIndex).orEmpty().removePrefix("£").trim()
            val minutes = row.getOrNull(durationIndex)?.toIntOrNull() ?: 0
            val issue = when {
                row.size != header.size -> "Wrong column count"
                name.isBlank() || name.length > 120 || name.any { it.isISOControl() } -> "Invalid name"
                key(name) in names -> "Already saved"
                counts[key(name)] != 1 -> "Repeated in file"
                !money.matches(amount) -> "Invalid GBP price"
                minutes !in 1..1440 -> "Expected 1–1440 minutes"
                else -> null
            }
            ServiceRow(name.take(120).replace(Regex("[\\p{Cntrl}]"), " "),
                if (issue == null) amount.toBigDecimal().setScale(2).toPlainString() else "", minutes, issue)
        })
    }

    fun appendServices(original: String, preview: ServicePreview): String {
        require(preview.ready.isNotEmpty() && fingerprint(original) == preview.originalHash)
        val separator = if (JSONArray(original).length() == 0) "" else ","
        return original.trimEnd().dropLast(1) + separator + preview.ready.joinToString(",") {
            JSONObject().put("id", UUID.randomUUID().toString()).put("name", it.name)
                .put("price", it.price).put("duration", it.minutes).put("publicVisible", false).toString()
        } + "]"
    }

    fun fingerprint(value: String) = java.security.MessageDigest.getInstance("SHA-256")
        .digest(value.toByteArray()).joinToString("") { "%02x".format(it) }

    fun token(original: String, updated: String, bookings: String) =
        listOf(original.trimEnd().length - 1, fingerprint(updated), fingerprint(bookings),
            fingerprint(original.trimEnd())).joinToString(":")

    class LinkedProfile : IllegalStateException()

    fun checkedUndo(current: String, bookings: String, token: String, waiting: String,
                    directory: java.io.File): String {
        val restored = undo(current, bookings, token)
        val rows = JSONArray(current)
        val offset = JSONArray(restored).length()
        require(offset < rows.length())
        val imported = (offset until rows.length()).map { rows.getJSONObject(it).get("id") as String }.toSet()
        require(imported.size == rows.length() - offset && imported.none { it.isBlank() })
        require((0 until offset).none { rows.getJSONObject(it).optString("id") in imported })
        val queue = JSONArray(waiting)
        val ledger = PracticeLedger(directory)
        if ((0 until queue.length()).any { queue.getJSONObject(it).optString("customerId") in imported } ||
            ledger.history().any { it.customerId in imported } ||
            PracticeShop(directory).read().sales.any { it.customerId in imported } ||
            ledger.preferences().events.any { it.id in imported } ||
            ledger.hasRedemptions(imported)) {
            throw LinkedProfile()
        }
        return restored
    }

    fun undo(current: String, bookings: String, token: String): String {
        val fields = token.split(":")
        require(fields.size == 4 && fields[1] == fingerprint(current) && fields[2] == fingerprint(bookings))
        val previous = current.take(fields.first().toInt()) + "]"
        require(fingerprint(previous) == fields[3])
        JSONArray(previous)
        return previous
    }
}
