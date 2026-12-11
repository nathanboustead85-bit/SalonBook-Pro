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

    data class Refund(val date: LocalDate, val cash: BigDecimal, val card: BigDecimal) {
        init {
            require(listOf(cash, card).all { DiaryReporting.tillAmount(it.toPlainString()) != null })
            require(cash + card > BigDecimal.ZERO)
        }
    }

    data class Receipt(val bookingId: String, val staffId: String, val date: LocalDate,
                       val cash: BigDecimal, val card: BigDecimal,
                       val refunds: List<Refund> = emptyList(), val voided: LocalDate? = null) {
        val cashLeft = refunds.fold(cash) { balance, r -> balance - r.cash }
        val cardLeft = refunds.fold(card) { balance, r -> balance - r.card }

        init {
            require(cashLeft.signum() >= 0 && cardLeft.signum() >= 0)
            require(voided == null || (refunds.isEmpty() && voided >= date))
            require(refunds.firstOrNull()?.date?.let { it >= date } != false)
            require(refunds.zipWithNext().all { (a, b) -> b.date >= a.date })
            require(bookingId.isNotBlank())
            require(listOf(cash, card).all { DiaryReporting.tillAmount(it.toPlainString()) != null })
            require(cash + card > BigDecimal.ZERO)
        }
    }

    data class Total(val staffId: String, val count: Int, val cash: BigDecimal, val card: BigDecimal,
                     val cashRefunds: BigDecimal, val cardRefunds: BigDecimal) {
        val net = cash + card - cashRefunds - cardRefunds
    }

    companion object {
        /** Daily aggregates only. No user-entered text or identifiers enter the CSV. */
        fun dailyCsv(rows: List<Receipt>, range: DiaryReporting.Window): String? {
            val days = sortedMapOf<LocalDate, MutableList<Receipt>>()
            for (row in rows) {
                if (row.voided != null) continue
                val dates = row.refunds.mapTo(mutableSetOf(row.date)) { it.date }
                for (date in dates) {
                    if (date >= range.start && date < range.endExclusive)
                        days.getOrPut(date) { mutableListOf() }.add(row)
                }
            }
            if (days.isEmpty()) return null
            fun amount(n: BigDecimal) = n.setScale(2).toPlainString()
            return buildString {
                append("Mode,Period start,Period end,Date,Receipts,Cash GBP,Card GBP,Gross GBP,Cash refunds GBP,Card refunds GBP,Net GBP\r\n")
                for ((day, activity) in days) {
                    val values = totals(activity, DiaryReporting.Window(day, day.plusDays(1)))
                    val cash = values.sumOf { it.cash }
                    val card = values.sumOf { it.card }
                    append(listOf("Practice", range.start, range.endExclusive.minusDays(1), day,
                        values.sumOf { it.count }, amount(cash), amount(card), amount(cash + card),
                        amount(values.sumOf { it.cashRefunds }), amount(values.sumOf { it.cardRefunds }),
                        amount(values.sumOf { it.net })).joinToString(","))
                    append("\r\n")
                }
            }
        }

        fun totals(rows: List<Receipt>, range: DiaryReporting.Window): List<Total> {
            fun inside(day: LocalDate) = day >= range.start && day < range.endExclusive
            return rows.filter { it.voided == null }.groupBy { it.staffId }.mapNotNull { (id, group) ->
                val sales = group.filter { inside(it.date) }
                val returns = group.flatMap { it.refunds }.filter { inside(it.date) }
                if (sales.isEmpty() && returns.isEmpty()) null else Total(id, sales.size,
                    sales.sumOf { it.cash }, sales.sumOf { it.card },
                    returns.sumOf { it.cash }, returns.sumOf { it.card })
            }.sortedByDescending { it.net }
        }
    }

    fun read() = history().filter { it.voided == null }

    fun history(): List<Receipt> {
        if (Files.notExists(file.toPath())) return emptyList()
        val array = JSONArray(file.readText())
        val ids = mutableSetOf<String>()
        return (0 until array.length()).map { i ->
            val row = array.getJSONObject(i)
            fun field(key: String) = row.get(key) as String
            val id = field("booking")
            val voided = if (row.has("voided")) LocalDate.parse(field("voided")) else null
            if (voided == null) require(ids.add(id))
            val events = if (row.has("refunds")) row.getJSONArray("refunds") else JSONArray()
            val refunds = (0 until events.length()).map { index ->
                val event = events.getJSONObject(index)
                Refund(LocalDate.parse(event.get("date") as String),
                    requireNotNull(DiaryReporting.tillAmount(event.get("cash") as String)),
                    requireNotNull(DiaryReporting.tillAmount(event.get("card") as String)))
            }
            Receipt(id, field("staff"), LocalDate.parse(field("date")),
                requireNotNull(DiaryReporting.tillAmount(field("cash"))),
                requireNotNull(DiaryReporting.tillAmount(field("card"))), refunds, voided)
        }
    }

    fun save(receipt: Receipt) = synchronized(PracticeLedger::class.java) {
        val rows = history()
        require(receipt.refunds.isEmpty() && receipt.voided == null)
        require(rows.none { it.voided == null && it.bookingId == receipt.bookingId })
        write(rows + receipt)
    }

    fun remove(receipt: Receipt, day: LocalDate = LocalDate.now()) = replace(receipt, receipt.copy(voided = day))

    fun refund(receipt: Receipt, refund: Refund) =
        replace(receipt, receipt.copy(refunds = receipt.refunds + refund))

    private fun replace(original: Receipt, updated: Receipt) = synchronized(PracticeLedger::class.java) {
        val rows = history().toMutableList()
        val index = rows.indexOf(original)
        require(index >= 0 && original.voided == null)
        rows[index] = updated
        write(rows)
    }

    private fun write(rows: List<Receipt>) {
        val array = JSONArray()
        rows.forEach { r ->
            val events = JSONArray()
            r.refunds.forEach { event ->
                events.put(JSONObject().put("date", event.date.toString())
                    .put("cash", event.cash.toPlainString()).put("card", event.card.toPlainString()))
            }
            array.put(JSONObject().put("refunds", events).put("voided", r.voided?.toString()).put("booking", r.bookingId).put("staff", r.staffId)
                .put("date", r.date.toString()).put("cash", r.cash.toPlainString())
                .put("card", r.card.toPlainString()))
        }
        writeAtomic(file, array)
    }

    private fun writeAtomic(file: File, array: JSONArray) {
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

    private val cashUpFile = File(file.parentFile, "practice-cash-ups-v1.json")

    data class CashUp(val savedAt: java.time.OffsetDateTime, val opening: BigDecimal,
                      val cash: BigDecimal, val card: BigDecimal, val cashRefunds: BigDecimal,
                      val cardRefunds: BigDecimal, val tips: BigDecimal, val counted: BigDecimal,
                      val terminal: BigDecimal) {
        val day = savedAt.toLocalDate()
        val result = DiaryReporting.reconcile(opening, cash, card, cashRefunds, cardRefunds,
            tips, counted, terminal)

        init {
            require(listOf(opening, cash, card, cashRefunds, cardRefunds, tips, counted, terminal)
                .all { DiaryReporting.tillAmount(it.toPlainString(), signed = true) != null })
        }

        fun json() = JSONObject().put("savedAt", savedAt.toString())
            .put("opening", opening.toPlainString()).put("cash", cash.toPlainString())
            .put("card", card.toPlainString()).put("cashRefunds", cashRefunds.toPlainString())
            .put("cardRefunds", cardRefunds.toPlainString()).put("tips", tips.toPlainString())
            .put("counted", counted.toPlainString()).put("terminal", terminal.toPlainString())
    }

    fun cashUps(): List<CashUp> {
        if (Files.notExists(cashUpFile.toPath())) return emptyList()
        val rows = JSONArray(cashUpFile.readText())
        return (0 until rows.length()).map { i ->
            val row = rows.getJSONObject(i)
            fun amount(key: String) = requireNotNull(
                DiaryReporting.tillAmount(row.get(key) as String, signed = key == "terminal"))
            CashUp(java.time.OffsetDateTime.parse(row.get("savedAt") as String),
                amount("opening"), amount("cash"), amount("card"), amount("cashRefunds"),
                amount("cardRefunds"), amount("tips"), amount("counted"), amount("terminal"))
        }
    }

    fun saveCashUp(entry: CashUp): Boolean = synchronized(PracticeLedger::class.java) {
        val history = cashUps()
        val previous = history.lastOrNull { it.day == entry.day }
        if (previous?.copy(savedAt = entry.savedAt) == entry) return@synchronized false
        val rows = JSONArray()
        history.forEach { rows.put(it.json()) }
        rows.put(entry.json())
        writeAtomic(cashUpFile, rows)
        true
    }
}
