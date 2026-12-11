package com.salonbook.pro

import java.math.BigDecimal
import java.time.LocalDate
import java.time.DayOfWeek
import java.time.temporal.TemporalAdjusters

internal object DiaryReporting {
    data class Entry(val date: String, val price: String, val staffId: String)
    data class Summary(val count: Int, val total: BigDecimal, val unknown: Int, val unassigned: Int) {
        val pricedCount: Int get() = count - unknown
        val averageScheduledValue: BigDecimal?
            get() = if (pricedCount == 0) null
                else total.divide(BigDecimal.valueOf(pricedCount.toLong()), 2, java.math.RoundingMode.HALF_UP)
    }
    data class StaffSummary(val staffId: String, val summary: Summary)
    fun byStaff(entries: List<Entry>, today: String, period: Int): List<StaffSummary> =
        entries.groupBy { it.staffId.trim() }.map { (id, rows) -> StaffSummary(id, summarise(rows, today, period)) }
            .filter { it.summary.count > 0 }.sortedWith(compareByDescending<StaffSummary> { it.summary.total }.thenBy { it.staffId })

    data class Window(val start: LocalDate, val endExclusive: LocalDate) {
        fun label(): String {
            val format = java.time.format.DateTimeFormatter.ofPattern("d MMM yyyy", java.util.Locale.UK)
            val last = endExclusive.minusDays(1)
            return if (start == last) start.format(format)
                else "${start.format(format)} – ${last.format(format)}"
        }
    }

    data class Comparison(val currentWindow: Window, val previousWindow: Window,
                          val current: Summary, val previous: Summary) {
        val valueChange: BigDecimal?
            get() = if (current.unknown == 0 && previous.unknown == 0)
                current.total.subtract(previous.total) else null
    }

    fun compare(entries: List<Entry>, today: String, period: Int): Comparison {
        val current = requireNotNull(window(today, period))
        val previous = requireNotNull(window(current.start.minusDays(1).toString(), period))
        return Comparison(current, previous, summarise(entries, current), summarise(entries, previous))
    }

    private fun window(today: String, period: Int): Window? {
        val date = LocalDate.parse(today)
        val start = when(period) {
            0 -> date
            1 -> date.with(TemporalAdjusters.previousOrSame(DayOfWeek.MONDAY))
            2 -> date.withDayOfMonth(1)
            3 -> date.withDayOfYear(1)
            else -> return null
        }
        val end = when(period) { 0 -> start.plusDays(1); 1 -> start.plusWeeks(1); 2 -> start.plusMonths(1); else -> start.plusYears(1) }
        return Window(start, end)
    }

    fun summarise(entries: List<Entry>, today: String, period: Int): Summary {
        val range = window(today, period) ?: return Summary(0, BigDecimal.ZERO, 0, 0)
        return summarise(entries, range)
    }

    private fun summarise(entries: List<Entry>, range: Window): Summary {
        val (start, end) = range
        val selected = entries.filter { val d = runCatching { LocalDate.parse(it.date) }.getOrNull(); d != null && !d.isBefore(start) && d.isBefore(end) }
        val prices = selected.map { it.price.trim().removePrefix("£").trim().takeIf { p -> p.matches(Regex("[0-9]{1,9}(\\.[0-9]{1,2})?")) }?.toBigDecimalOrNull() }
        return Summary(selected.size, prices.filterNotNull().fold(BigDecimal.ZERO, BigDecimal::add), prices.count { it == null }, selected.count { it.staffId.isBlank() })
    }
    // Receipts include tips. Refunds may relate to an earlier trading day.
    data class TillCheck(
        val expectedCash: BigDecimal,
        val expectedCard: BigDecimal,
        val cashDifference: BigDecimal,
        val cardDifference: BigDecimal,
        val netExcludingTips: BigDecimal
    )

    fun tillAmount(raw: String, signed: Boolean = false): BigDecimal? {
        val value = raw.trim()
        val pattern = if (signed) "-?" else ""
        return value.takeIf { it.matches(Regex(pattern + "[0-9]{1,9}([.][0-9]{1,2})?")) }
            ?.toBigDecimal()?.setScale(2)
    }

    fun reconcile(opening: BigDecimal, cash: BigDecimal, card: BigDecimal,
                  cashRefunds: BigDecimal, cardRefunds: BigDecimal, tips: BigDecimal,
                  counted: BigDecimal, terminal: BigDecimal): TillCheck {
        require(listOf(opening, cash, card, cashRefunds, cardRefunds, tips, counted)
            .all { it.signum() >= 0 && it.scale() <= 2 } && terminal.scale() <= 2)
        require(tips <= cash + card)
        val expectedCash = opening + cash - cashRefunds
        val expectedCard = card - cardRefunds
        return TillCheck(expectedCash, expectedCard, counted - expectedCash,
            terminal - expectedCard, cash - cashRefunds + expectedCard - tips)
    }
}
