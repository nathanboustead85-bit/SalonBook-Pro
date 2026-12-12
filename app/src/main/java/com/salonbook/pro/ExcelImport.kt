package com.salonbook.pro

import java.io.ByteArrayOutputStream
import java.io.InputStream
import java.io.StringReader
import java.math.BigDecimal
import java.math.RoundingMode
import java.time.LocalDate
import java.time.LocalTime
import java.util.Locale
import java.util.zip.ZipInputStream
import javax.xml.parsers.SAXParserFactory
import org.xml.sax.Attributes
import org.xml.sax.InputSource
import org.xml.sax.helpers.DefaultHandler

/** Values-only Excel subset. No archive extraction, formula evaluation or relationship fetching. */
internal object ExcelImport {
    private const val LIMIT = 1024 * 1024
    private const val BOOK = "xl/workbook.xml"
    private const val RELS = "xl/_rels/workbook.xml.rels"
    private const val STRINGS = "xl/sharedStrings.xml"

    fun read(input: InputStream): String {
        try {
            val parts = mutableMapOf<String, ByteArray>()
            val names = mutableSetOf<String>()
            var remaining = 8 * LIMIT
            val buffer = ByteArray(8192)
            ZipInputStream(input).use { zip ->
                while (true) {
                    val name = zip.nextEntry?.name ?: break
                    require(names.size < 128 && names.add(name.lowercase(Locale.ROOT)))
                    require(!name.endsWith(".bin", true) && !name.startsWith("xl/externalLinks/"))
                    val keep = name in listOf(BOOK, RELS, STRINGS) ||
                        name.matches(Regex("xl/worksheets/sheet[0-9]+[.]xml"))
                    val out = if (keep) ByteArrayOutputStream() else null
                    while (true) {
                        val n = zip.read(buffer)
                        if (n < 0) break
                        remaining -= n
                        require(n > 0 && remaining >= 0)
                        out?.write(buffer, 0, n)
                    }
                    if (out != null) parts[name] = out.toByteArray()
                }
            }
            var sheetId: String? = null
            var epoch1904 = false
            xml(parts.getValue(BOOK), start = { tag, attrs ->
                when (tag) {
                    "workbookPr" -> epoch1904 = attrs.getValue("date1904") in listOf("1", "true")
                    "sheet" -> {
                        require(sheetId == null && (attrs.getValue("state") ?: "visible") == "visible")
                        sheetId = attrs.getValue("http://schemas.openxmlformats.org/officeDocument/2006/relationships", "id")
                        require(!sheetId.isNullOrBlank())
                    }
                }
            })
            require(sheetId != null)
            var path: String? = null
            xml(parts.getValue(RELS), start = { tag, attrs ->
                if (tag == "Relationship" && attrs.getValue("Id") == sheetId) {
                    require(path == null && attrs.getValue("TargetMode") != "External")
                    require(attrs.getValue("Type").endsWith("/worksheet"))
                    val target = attrs.getValue("Target")
                    path = if (target.startsWith("/")) target.drop(1) else "xl/$target"
                }
            })
            val sheet = parts.keys.single { it.startsWith("xl/worksheets/") }
            require(path == sheet)
            val strings = mutableListOf<String>()
            parts[STRINGS]?.let { bytes ->
                val value = StringBuilder()
                xml(bytes, start = { tag, _ ->
                    require(tag != "rPh")
                    if (tag == "si") value.clear()
                }, text = { tag, chunk -> if (tag == "t") value.append(chunk) },
                    end = { if (it == "si") {
                        require(strings.size < 33000 && value.length <= 32767)
                        strings.add(value.toString())
                    } })
            }
            return table(parts.getValue(sheet), strings, epoch1904)
        } catch (_: Exception) {
            throw IllegalArgumentException("Use one visible XLSX sheet with plain values, text phone numbers and no formulas.")
        }
    }

    private fun xml(bytes: ByteArray, start: (String, Attributes) -> Unit,
                    text: (String, String) -> Unit = { _, _ -> }, end: (String) -> Unit = {}) {
        val content = Charsets.UTF_8.newDecoder().decode(java.nio.ByteBuffer.wrap(bytes)).toString()
            .removePrefix("\uFEFF")
        // Parse the checked character stream directly. Reject DTDs and entity declarations
        // even on Android versions without configurable SAX security features.
        require("<!" !in content && '\u0000' !in content)
        val parser = SAXParserFactory.newInstance().apply { isNamespaceAware = true }.newSAXParser()
        val stack = mutableListOf<String>()
        var elements = 0
        parser.parse(InputSource(StringReader(content)), object : DefaultHandler() {
            override fun resolveEntity(publicId: String?, systemId: String?): InputSource = error("External reference")
            override fun startElement(uri: String, local: String, qName: String, attrs: Attributes) {
                require(stack.size < 32 && ++elements <= 200000 && attrs.length <= 128)
                stack.add(local)
                start(local, attrs)
            }
            override fun characters(ch: CharArray, offset: Int, length: Int) {
                if (stack.isNotEmpty()) text(stack.last(), String(ch, offset, length))
            }
            override fun endElement(uri: String, local: String, qName: String) {
                end(local)
                stack.removeAt(stack.lastIndex)
            }
        })
    }

    private fun table(bytes: ByteArray, strings: List<String>, epoch1904: Boolean): String {
        var header = emptyList<String>()
        val row = mutableListOf<String>()
        val output = StringBuilder()
        val value = StringBuilder()
        var type = ""
        var number = 0
        var rows = 0
        var inside = false
        var inCell = false
        val address = Regex("([A-Z]{1,2})([1-9][0-9]{0,6})")
        xml(bytes, start = { tag, attrs ->
            when (tag) {
                "f", "mergeCell", "rPh" -> error("Unsupported cell")
                "col" -> require(attrs.getValue("hidden") !in listOf("1", "true"))
                "row" -> {
                    require(!inside && ++rows <= 501 && attrs.getValue("hidden") !in listOf("1", "true"))
                    val next = attrs.getValue("r").toInt()
                    require(next > number)
                    number = next
                    inside = true
                    row.clear()
                }
                "c" -> {
                    require(inside && !inCell)
                    val ref = requireNotNull(address.matchEntire(attrs.getValue("r")))
                    require(ref.groupValues[2].toInt() == number)
                    val column = ref.groupValues[1].fold(0) { n, c -> n * 26 + (c - 'A') + 1 }
                    require(column in (row.size + 1)..64)
                    while (row.size < column - 1) row.add("")
                    type = attrs.getValue("t") ?: "n"
                    inCell = true
                    value.clear()
                }
            }
        }, text = { tag, chunk ->
            if (inCell && (tag == "v" || tag == "t")) {
                value.append(chunk)
                require(value.length <= 32767)
            }
        }, end = { tag ->
            when (tag) {
                "c" -> {
                    val raw = value.toString()
                    val field = header.getOrNull(row.size).orEmpty()
                    val cell = when (type) {
                        "inlineStr", "str" -> raw
                        "s" -> strings[raw.toInt()]
                        "n" -> if (raw.isBlank()) "" else numeric(raw, field, epoch1904)
                        else -> error("Unsupported value")
                    }
                    require(output.length + cell.length <= LIMIT)
                    row.add(cell)
                    inCell = false
                }
                "row" -> {
                    inside = false
                    if (row.any { it.isNotBlank() }) {
                        if (header.isEmpty()) header = row.map { it.trim().lowercase(Locale.ROOT) }
                        require(row.drop(header.size).all { it.isBlank() })
                        for (i in header.indices) {
                            if (i > 0) output.append(',')
                            output.append('"').append(row.getOrNull(i).orEmpty().replace("\"", "\"\"")).append('"')
                            require(output.length <= LIMIT)
                        }
                        output.append('\n')
                    }
                }
            }
        })
        return output.toString()
    }

    private fun numeric(raw: String, field: String, epoch1904: Boolean): String {
        require(raw.length <= 40)
        val n = BigDecimal(raw)
        require(n.scale() in -32..32)
        return when (field) {
            "date" -> {
                val day = n.intValueExact()
                require(day in 0..2958465)
                if (epoch1904) LocalDate.of(1904, 1, 1).plusDays(day.toLong()).toString()
                else {
                    require(day > 0 && day != 60)
                    LocalDate.of(1899, 12, 31).plusDays(if (day > 60) day - 1L else day.toLong()).toString()
                }
            }
            "time" -> {
                val minutes = n.multiply(BigDecimal(1440))
                val whole = minutes.setScale(0, RoundingMode.HALF_UP)
                require((minutes - whole).abs() < BigDecimal("0.0000001"))
                require(whole.intValueExact() in 0..1439 && n.signum() >= 0)
                LocalTime.ofSecondOfDay(whole.toLong() * 60).toString()
            }
            "price", "price (£)", "price gbp", "duration", "minutes", "duration minutes", "duration (minutes)" ->
                n.stripTrailingZeros().toPlainString()
            else -> error("Use text for identifiers and phone numbers")
        }
    }
}
