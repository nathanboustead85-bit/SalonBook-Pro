package com.salonbook.pro

import java.io.File
import java.math.BigDecimal
import java.nio.file.Files
import java.nio.file.StandardCopyOption.ATOMIC_MOVE
import java.time.LocalDate
import org.json.JSONArray
import org.json.JSONObject

/** One split receipt per appointment. The diary is never a write target. */
internal class PracticeLedger(directory: File) {
    private val file = File(directory, "practice-receipts-v1.json")

    data class Receipt(val bookingId: String, val staffId: String, val date: LocalDate,
                       val cash: BigDecimal, val card: BigDecimal) {
        init {
            require(bookingId.isNotBlank())
            require(listOf(cash, card).all { DiaryReporting.tillAmount(it.toPlainString()) != null })
            require(cash + card > BigDecimal.ZERO)
        }
    }

    data class Total(val staffId: String, val count: Int, val cash: BigDecimal, val card: BigDecimal)

    companion object {
        fun totals(rows: List<Receipt>, range: DiaryReporting.Window): List<Total> =
            rows.filter { it.date >= range.start && it.date < range.endExclusive }
                .groupBy { it.staffId }.map { (id, group) ->
                    Total(id, group.size, group.fold(BigDecimal.ZERO) { sum, r -> sum + r.cash },
                        group.fold(BigDecimal.ZERO) { sum, r -> sum + r.card })
                }.sortedByDescending { it.cash + it.card }
    }

    fun read(): List<Receipt> {
        if (Files.notExists(file.toPath())) return emptyList()
        val array = JSONArray(file.readText())
        val ids = mutableSetOf<String>()
        return (0 until array.length()).map { i ->
            val row = array.getJSONObject(i)
            fun field(key: String) = row.get(key) as String
            val id = field("booking")
            require(ids.add(id))
            Receipt(id, field("staff"), LocalDate.parse(field("date")),
                requireNotNull(DiaryReporting.tillAmount(field("cash"))),
                requireNotNull(DiaryReporting.tillAmount(field("card"))))
        }
    }

    fun save(receipt: Receipt) = synchronized(PracticeLedger::class.java) {
        val rows = read()
        require(rows.none { it.bookingId == receipt.bookingId })
        write(rows + receipt)
    }

    fun remove(receipt: Receipt) = synchronized(PracticeLedger::class.java) {
        val rows = read()
        require(receipt in rows)
        write(rows - receipt)
    }

    private fun write(rows: List<Receipt>) {
        val array = JSONArray()
        rows.forEach { r ->
            array.put(JSONObject().put("booking", r.bookingId).put("staff", r.staffId)
                .put("date", r.date.toString()).put("cash", r.cash.toPlainString())
                .put("card", r.card.toPlainString()))
        }
        val temp = File.createTempFile("practice-", ".tmp", file.parentFile)
        try {
            temp.outputStream().use { out ->
                out.write(array.toString().toByteArray())
                out.fd.sync()
            }
            Files.move(temp.toPath(), file.toPath(), ATOMIC_MOVE)
        } finally {
            temp.delete()
        }
    }
}
