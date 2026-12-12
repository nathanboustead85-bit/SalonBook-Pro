package com.salonbook.pro
import org.junit.Test
import org.junit.Assert.*
class DiaryReportingTest {
    private val entries = listOf(DiaryReporting.Entry("2026-11-26","£20.50","a"),DiaryReporting.Entry("2026-11-23","10",""),DiaryReporting.Entry("2026-11-01","invalid","a"),DiaryReporting.Entry("2026-01-01","5","a"),DiaryReporting.Entry("2025-12-31","99","a"))
    @Test fun periods() {
        assertEquals(listOf(1,2,3,4),(0..3).map { DiaryReporting.summarise(entries,"2026-11-26",it).count })
        val s=DiaryReporting.summarise(entries,"2026-11-26",2)
        assertEquals("30.50",s.total.toPlainString())
        assertEquals(1,s.unknown)
        assertEquals(1,s.unassigned)
    }
    @Test fun invalidPrices() {
        val s=DiaryReporting.summarise(listOf(DiaryReporting.Entry("2026-11-26","-1",""),DiaryReporting.Entry("2026-11-26","1.999","")),"2026-11-26",0)
        assertEquals(2,s.unknown)
        assertEquals(0,s.total.signum())
    }
    @Test fun averageIncludesFreeAppointmentsAndRoundsToPennies() {
        val day = "2026-11-26"
        val rows = listOf("£10.01", "0", "", "bad").map { DiaryReporting.Entry(day, it, "a") } +
            DiaryReporting.Entry("2026-11-25", "99", "a")
        val summary = DiaryReporting.summarise(rows, day, 0)
        assertEquals(2, summary.pricedCount)
        assertEquals("5.01", summary.averageScheduledValue?.toPlainString())
        assertEquals("0.00", DiaryReporting.summarise(rows.drop(1), day, 0).averageScheduledValue?.toPlainString())
    }

    @Test fun noValidPricesMeansUnknownAverage() {
        assertNull(DiaryReporting.summarise(entries, "2026-11-01", 0).averageScheduledValue)
        assertNull(DiaryReporting.summarise(emptyList(), "2026-11-01", 0).averageScheduledValue)
    }
    @Test fun compareFullMonthsAcrossLeapDay() {
        val rows = listOf("2024-01-31", "2024-02-01", "2024-02-29", "2024-03-31", "2024-04-01")
            .map { DiaryReporting.Entry(it, "£5.15", "a") }
        val result = DiaryReporting.compare(rows, "2024-03-10", 2)
        assertEquals("1 Feb 2024 – 29 Feb 2024", result.previousWindow.label())
        assertEquals(2, result.previous.count)
        assertEquals(1, result.current.count)
        assertEquals("-5.15", result.valueChange?.toPlainString())
    }

    @Test fun compareDayWeekAndYearAcrossNewYear() {
        val day = DiaryReporting.compare(entries, "2026-01-01", 0)
        assertEquals("31 Dec 2025", day.previousWindow.label())
        assertEquals("-94", day.valueChange?.toPlainString())
        val week = DiaryReporting.compare(entries, "2026-01-05", 1)
        assertEquals("29 Dec 2025 – 4 Jan 2026", week.previousWindow.label())
        assertEquals(2, week.previous.count)
        val year = DiaryReporting.compare(entries, "2026-01-01", 3)
        assertEquals(1, year.previous.count)
        assertEquals(4, year.current.count)
        assertNull(year.valueChange)
    }

    @Test fun incompletePreviousPeriodSuppressesChangeButFreeIsValid() {
        val day = "2026-11-02"
        assertNull(DiaryReporting.compare(entries, day, 0).valueChange)
        val free = listOf(DiaryReporting.Entry(day, "0", ""))
        assertEquals(0, DiaryReporting.compare(free, day, 0).valueChange?.signum())
    }
    @Test fun tillSeparatesFloatTipsAndOpposingDiscrepancies() {
        fun amount(s: String) = requireNotNull(DiaryReporting.tillAmount(s))
        val result = DiaryReporting.reconcile(amount("50"), amount("30.10"), amount("75.20"),
            amount("4.50"), amount("5"), amount("10"), amount("74.60"), amount("71.20"))
        assertEquals("75.60", result.expectedCash.toPlainString())
        assertEquals("70.20", result.expectedCard.toPlainString())
        assertEquals("-1.00", result.cashDifference.toPlainString())
        assertEquals("1.00", result.cardDifference.toPlainString())
        assertEquals("85.80", result.netExcludingTips.toPlainString())
    }

    @Test fun refundOnlyDayCanHaveNegativeTerminalTotal() {
        val zero = requireNotNull(DiaryReporting.tillAmount("0"))
        val refund = requireNotNull(DiaryReporting.tillAmount("9.25"))
        val terminal = requireNotNull(DiaryReporting.tillAmount("-9.25", signed = true))
        val result = DiaryReporting.reconcile(zero, zero, zero, zero, refund, zero, zero, terminal)
        assertEquals(0, result.cardDifference.signum())
        assertEquals("-9.25", result.netExcludingTips.toPlainString())
        assertThrows(IllegalArgumentException::class.java) {
            DiaryReporting.reconcile(zero, zero, zero, zero, zero, refund, zero, zero)
        }
    }

    @Test fun invalidAmountsAreNeverTreatedAsZero() {
        for (raw in listOf("", " ", "-1", "0.001", "1e3", "1,00", "1000000000", "NaN"))
            assertNull(DiaryReporting.tillAmount(raw))
        assertEquals("0.00", DiaryReporting.tillAmount("0")?.toPlainString())
    }
    @get:org.junit.Rule
    val storage = org.junit.rules.TemporaryFolder()

    private fun receipt(id: String, staff: String = "a", date: String = "2026-12-11") =
        PracticeLedger.Receipt(id, staff, java.time.LocalDate.parse(date),
            "4.25".toBigDecimal(), "10.50".toBigDecimal())

    @Test fun practicePaymentsReopenRejectDuplicatesAndRemoveIndependently() {
        val directory = storage.newFolder()
        val ledger = PracticeLedger(directory)
        ledger.save(receipt("one"))
        ledger.save(receipt("two"))
        val reopened = PracticeLedger(directory)
        assertEquals(listOf(receipt("one"), receipt("two")), reopened.read())
        assertThrows(IllegalArgumentException::class.java) { reopened.save(receipt("one", "b")) }
        reopened.remove(receipt("one"), receipt("one").date)
        assertEquals(listOf(receipt("two")), ledger.read())
        assertThrows(IllegalArgumentException::class.java) { ledger.save(receipt(" ")) }
        assertThrows(IllegalArgumentException::class.java) {
            ledger.save(receipt("zero").copy(cash = 0.toBigDecimal(), card = 0.toBigDecimal()))
        }
    }

    @Test fun receiptTotalsUsePaymentDatesAndPreserveUnassignedStaff() {
        val rows = listOf(receipt("one"), receipt("two"), receipt("three", ""),
            receipt("four", "a", "2026-12-12"), receipt("five", "a", "2026-12-10"))
        val totals = PracticeLedger.totals(rows, requireNotNull(DiaryReporting.window("2026-12-11", 0)))
        assertEquals(listOf("a", ""), totals.map { it.staffId })
        assertEquals(listOf(2, 1), totals.map { it.count })
        assertEquals("8.50", totals.first().cash.toPlainString())
        assertEquals("21.00", totals.first().card.toPlainString())
    }

    @Test fun unreadableLedgerBlocksWrites() {
        val directory = storage.newFolder()
        val file = java.io.File(directory, "practice-receipts-v1.json")
        file.writeText("[broken")
        assertThrows(org.json.JSONException::class.java) { PracticeLedger(directory).save(receipt("one")) }
        assertEquals("[broken", file.readText())
    }
    @Test fun originalLedgerSupportsDatedRefundsAndRejectsStaleWrites() {
        val directory = storage.newFolder()
        java.io.File(directory, "practice-receipts-v1.json").writeText(
            """[{"booking":"one","staff":"a","date":"2026-12-11","cash":"4.25","card":"10.50"}]""")
        val ledger = PracticeLedger(directory)
        val original = ledger.read().single()
        val day = original.date.plusDays(1)
        fun refund(cash: String, card: String) =
            PracticeLedger.Refund(day, cash.toBigDecimal(), card.toBigDecimal())
        ledger.refund(original, refund("2.00", "0.50"))
        assertThrows(IllegalArgumentException::class.java) { ledger.refund(original, refund("1.00", "0.00")) }
        val partial = PracticeLedger(directory).read().single()
        assertThrows(IllegalArgumentException::class.java) { ledger.refund(partial, refund("2.26", "0.00")) }
        assertThrows(IllegalArgumentException::class.java) { ledger.refund(partial, refund("0.00", "10.01")) }
        assertThrows(IllegalArgumentException::class.java) { ledger.remove(partial, day) }
        ledger.refund(partial, refund("2.25", "10.00"))
        val rows = PracticeLedger(directory).history()
        assertEquals(2, rows.single().refunds.size)
        val sale = PracticeLedger.totals(rows, DiaryReporting.Window(original.date, day)).single()
        val returns = PracticeLedger.totals(rows, DiaryReporting.Window(day, day.plusDays(1))).single()
        assertEquals("14.75", sale.net.toPlainString())
        assertEquals("-14.75", returns.net.toPlainString())
        assertEquals(0, returns.count)
        assertEquals("a", returns.staffId)
        assertEquals("4.25", returns.cashRefunds.toPlainString())
        assertEquals("10.50", returns.cardRefunds.toPlainString())
    }

    @Test fun voidPreservesHistoryWithoutDoubleCountingReplacement() {
        val ledger = PracticeLedger(storage.newFolder())
        val row = receipt("one")
        ledger.save(row)
        ledger.remove(row, row.date)
        ledger.save(row.copy(staffId = "b"))
        val history = ledger.history()
        assertEquals(row.date, history.first().voided)
        assertEquals(2, history.size)
        val totals = PracticeLedger.totals(history, DiaryReporting.Window(row.date, row.date.plusDays(1)))
        assertEquals("b", totals.single().staffId)
    }
    @Test fun practiceCsvHasDailyTotalsWithoutPersonalDataOrDoubleCounting() {
        val original = receipt("private-booking", "=private-staff")
        val start = original.date
        val next = start.plusDays(1)
        fun refund(day: java.time.LocalDate) = PracticeLedger.Refund(day, "0.25".toBigDecimal(), "1.00".toBigDecimal())
        val rows = listOf(receipt("void").copy(voided = start), receipt("two"),
            original.copy(refunds = listOf(refund(start), refund(next), refund(next))),
            receipt("outside", date = "2026-12-13"))
        val csv = requireNotNull(PracticeLedger.dailyCsv(rows, DiaryReporting.Window(start, next.plusDays(1))))
        val lines = csv.split("\r\n")
        assertEquals(4, lines.size)
        assertEquals(11, lines.first().split(",").size)
        assertEquals("Practice,2026-12-11,2026-12-12,2026-12-11,2,8.50,21.00,29.50,0.25,1.00,28.25", lines[1])
        assertEquals("Practice,2026-12-11,2026-12-12,2026-12-12,0,0.00,0.00,0.00,0.50,2.00,-2.50", lines[2])
        assertFalse(csv.contains("private"))
        assertTrue(lines.last().isEmpty())
        assertNull(PracticeLedger.dailyCsv(rows.take(1), DiaryReporting.Window(start, next)))
        assertNull(PracticeLedger.dailyCsv(emptyList(), DiaryReporting.Window(start, next)))
    }
    private fun sampleCashUp(): PracticeLedger.CashUp {
        fun pounds(raw: String) = raw.toBigDecimal()
        return PracticeLedger.CashUp(java.time.OffsetDateTime.parse("2026-12-11T23:57:00+01:00"),
            pounds("50.00"), pounds("30.00"), pounds("2.00"), pounds("1.00"),
            pounds("5.00"), pounds("4.00"), pounds("78.50"), pounds("-3.00"))
    }

    @Test fun savedCashUpsKeepCorrectionsAndSeparateLocalDaysWithoutChangingReceipts() {
        val directory = storage.newFolder()
        val ledger = PracticeLedger(directory)
        ledger.save(receipt("one"))
        val first = sampleCashUp()
        assertTrue(ledger.saveCashUp(first))
        assertFalse(ledger.saveCashUp(first.copy(savedAt = first.savedAt.plusSeconds(30))))
        val revised = first.copy(savedAt = first.savedAt.plusMinutes(1), counted = "79.00".toBigDecimal())
        assertTrue(ledger.saveCashUp(revised))
        val next = revised.copy(savedAt = revised.savedAt.plusMinutes(3))
        assertTrue(ledger.saveCashUp(next))
        val reopened = PracticeLedger(directory)
        val history = reopened.cashUps()
        assertEquals(listOf(first, revised, next), history)
        assertEquals("-0.50", history.first().result.cashDifference.toPlainString())
        assertEquals(0, history.last().result.cashDifference.signum())
        assertEquals(0, history.last().result.cardDifference.signum())
        assertEquals("22.00", history.first().result.netExcludingTips.toPlainString())
        assertEquals(listOf(receipt("one")), reopened.read())
    }

    @Test fun corruptCashUpDataIsNeverOverwritten() {
        val directory = storage.newFolder()
        val file = java.io.File(directory, "practice-cash-ups-v1.json")
        file.writeText("[{}]")
        assertThrows(org.json.JSONException::class.java) { PracticeLedger(directory).saveCashUp(sampleCashUp()) }
        assertEquals("[{}]", file.readText())
    }

    @Test fun rateChangesOnlyAffectNewReceiptsAndZeroDiffersFromMissing() {
        val ledger = PracticeLedger(storage.root)
        ledger.save(receipt("before"))
        ledger.setRate("a", "10.00".toBigDecimal())
        ledger.save(receipt("first"))
        ledger.setRate("a", "20.00".toBigDecimal())
        ledger.save(receipt("second"))
        ledger.setRate("b", "0.00".toBigDecimal())
        ledger.save(receipt("zero", "b"))
        ledger.setRate("a", null)
        val reopened = PracticeLedger(storage.root)
        assertNull(reopened.rates()["a"])
        val entries = reopened.read()
        val window = requireNotNull(DiaryReporting.window("2026-12-11", 0))
        val report = PracticeLedger.commissions(entries, window)
        assertEquals(1, report.getValue("a").missing)
        assertEquals("4.43", report.getValue("a").estimated.toPlainString())
        assertEquals(0, report.getValue("b").missing)
        assertEquals(0, report.getValue("b").estimated.signum())
        assertEquals("10.00", entries[1].rate?.toPlainString())
        assertThrows(IllegalArgumentException::class.java) { ledger.setRate("a", "100.01".toBigDecimal()) }
        assertThrows(IllegalArgumentException::class.java) { ledger.setRate("a", "-1.00".toBigDecimal()) }
        assertThrows(IllegalArgumentException::class.java) { ledger.setRate("a", "2.555".toBigDecimal()) }
        assertThrows(IllegalArgumentException::class.java) { ledger.setRate("", "1.00".toBigDecimal()) }
    }

    @Test fun roundedRefundReversalsReconcileAcrossPeriodsAndExcludeRetailVoidsAndUnassigned() {
        val ledger = PracticeLedger(storage.root)
        ledger.setRate("a", "50.00".toBigDecimal())
        val day = receipt("one").date
        val zero = "0.00".toBigDecimal()
        ledger.save(receipt("one").copy(cash = "0.03".toBigDecimal(), card = zero))
        ledger.setRate("a", "100.00".toBigDecimal())
        for (offset in 1L..3L) {
            ledger.refund(ledger.read().single(), PracticeLedger.Refund(day.plusDays(offset), "0.01".toBigDecimal(), zero))
        }
        val rows = ledger.read() + listOf(receipt("unassigned", ""), receipt("retail", PracticeShop.RETAIL),
            receipt("void").copy(voided = day))
        val amounts = (0L..3L).map {
            val window = DiaryReporting.Window(day.plusDays(it), day.plusDays(it + 1))
            val report = PracticeLedger.commissions(rows, window)
            assertEquals(setOf("a"), report.keys)
            report.getValue("a").estimated.toPlainString()
        }
        assertEquals(listOf("0.02", "-0.01", "0.00", "-0.01"), amounts)
        val full = PracticeLedger.commissions(rows, DiaryReporting.Window(day, day.plusDays(4)))
        assertEquals(0, full.getValue("a").estimated.signum())
    }

    @Test fun statementUsesOneStaffReferenceAndFlagsMissingRates() {
        val id = "=PRIVATE,\nSTAFF"
        val row = receipt("customer-secret", id)
        val range = DiaryReporting.Window(row.date, row.date.plusDays(1))
        val rows = listOf(row, receipt("other", "b"))
        val sales = PracticeLedger.totals(rows, range).single { it.staffId == id }
        val estimate = PracticeLedger.commissions(rows, range).getValue(id)
        val csv = PracticeLedger.statementCsv(id, range, sales, estimate)
        assertEquals(2, csv.trim().lines().size)
        assertEquals(PracticeLedger.staffReference(id) + ",2026-12-11,2026-12-11,1,14.75,0.00,14.75,0.00,1,Partial estimate",
            csv.trim().lines().last())
        assertFalse(csv.contains("PRIVATE") || csv.contains("customer-secret"))
        assertThrows(IllegalArgumentException::class.java) { PracticeLedger.statementCsv("b", range, sales, estimate) }
    }

    @Test fun recurringTargetsStayIndependentByStaffAndPeriod() {
        val ledger = PracticeLedger(storage.root)
        ledger.setTarget(2, "a", "150.00".toBigDecimal())
        ledger.setTarget(2, "b", "250.00".toBigDecimal())
        ledger.setTarget(1, "a", "40.00".toBigDecimal())
        val reopened = PracticeLedger(storage.root)
        assertEquals("150.00", reopened.targets(2).getValue("a").toPlainString())
        reopened.setTarget(2, "a", null)
        assertEquals(setOf("b"), ledger.targets(2).keys)
        assertEquals("40.00", ledger.targets(1).getValue("a").toPlainString())
        assertTrue(ledger.targets(0).isEmpty())
        for (bad in listOf("0", "-1", "1.001")) {
            assertThrows(IllegalArgumentException::class.java) { ledger.setTarget(1, "a", bad.toBigDecimal()) }
        }
        assertThrows(IllegalArgumentException::class.java) { ledger.setTarget(1, PracticeShop.RETAIL, null) }
        assertThrows(IllegalArgumentException::class.java) { ledger.targets(4) }
    }

    @Test fun attendanceClipsOvernightShiftsAndCountsActualLondonSpringHours() {
        val zone = java.time.ZoneId.of("Europe/London")
        val date = java.time.LocalDate.parse("2026-03-29")
        val range = DiaryReporting.Window(date, date.plusDays(1))
        val start = date.atStartOfDay(zone).toEpochSecond()
        val end = date.plusDays(1).atStartOfDay(zone).toEpochSecond()
        val ledger = PracticeLedger(storage.root)
        ledger.punch("a", 0, PracticeLedger.Duty.WORK, start - 3600)
        ledger.punch("a", 1, PracticeLedger.Duty.BREAK, start + 3600)
        ledger.punch("a", 2, PracticeLedger.Duty.WORK, start + 5400)
        ledger.punch("b", 0, PracticeLedger.Duty.WORK, start)
        val open = PracticeLedger(storage.root).hours(range, zone, start + 7200)
        assertEquals(5400L, open.getValue("a").worked)
        assertEquals(1800L, open.getValue("a").paused)
        assertEquals(7200L, open.getValue("b").worked)
        ledger.punch("a", 3, PracticeLedger.Duty.OFF, end + 3600)
        val closed = ledger.hours(range, zone, end + 7200).getValue("a")
        assertEquals(23L * 3600 - 1800, closed.worked)
        assertEquals(PracticeLedger.Duty.OFF, closed.state)
    }

    @Test fun punchesRejectStaleActionsInvalidTransitionsAndClockRollback() {
        val ledger = PracticeLedger(storage.root)
        val work = PracticeLedger.Duty.WORK
        val pause = PracticeLedger.Duty.BREAK
        assertThrows(IllegalArgumentException::class.java) { ledger.punch("a", 0, pause, 100) }
        ledger.punch("a", 0, work, 100)
        assertThrows(IllegalArgumentException::class.java) { ledger.punch("a", 1, work, 101) }
        assertThrows(IllegalArgumentException::class.java) { ledger.punch("a", 0, pause, 102) }
        assertThrows(IllegalArgumentException::class.java) { ledger.punch("a", 1, pause, 99) }
        ledger.punch("a", 1, pause, 110)
        ledger.punch("a", 2, PracticeLedger.Duty.OFF, 130)
        val day = java.time.LocalDate.ofEpochDay(0)
        val row = ledger.hours(DiaryReporting.Window(day, day.plusDays(1)), java.time.ZoneOffset.UTC, 160).getValue("a")
        assertEquals(10L, row.worked)
        assertEquals(20L, row.paused)
    }

    @Test fun timesheetSplitsDaysAndRoundsWagesOnceWithCommission() {
        val ledger = PracticeLedger(storage.root)
        val now = java.time.ZonedDateTime.parse("2026-12-12T00:01:00Z")
        val range = DiaryReporting.Window(now.toLocalDate().minusDays(1), now.toLocalDate().plusDays(1))
        val end = now.toEpochSecond()
        ledger.punch("a", 0, PracticeLedger.Duty.WORK, end - 61)
        ledger.punch("a", 1, PracticeLedger.Duty.BREAK, end - 59)
        ledger.setRate("a", "20.00".toBigDecimal())
        ledger.save(receipt("private-client"))
        ledger.save(receipt("other-client", "b"))
        val sheet = ledger.timesheet("a", range, now, "12.00".toBigDecimal())
        assertEquals("0.01", sheet.wages?.toPlainString())
        assertEquals("2.96", sheet.combined?.toPlainString())
        val lines = sheet.csv.trim().lines()
        assertEquals(4, lines.size)
        assertTrue(lines.all { it.split(",").size == 13 })
        assertTrue(lines[1].contains(",2026-12-11,1,0,"))
        assertTrue(lines[2].contains(",2026-12-12,1,59,"))
        assertFalse(sheet.csv.contains("client"))
        assertNull(ledger.timesheet("a", range, now, null).combined)
        val incomplete = ledger.timesheet("b", range, now, "0.00".toBigDecimal())
        assertEquals(1, incomplete.commission.missing)
        assertNull(incomplete.combined)
        assertThrows(IllegalArgumentException::class.java) { ledger.timesheet("a", range, now, "-1".toBigDecimal()) }
    }

    @Test fun savedRatesSplitOpenShiftsExcludeBreaksAndMatchStaffCosts() {
        val ledger = PracticeLedger(storage.root)
        val now = java.time.ZonedDateTime.parse("2026-12-11T12:00:00Z")
        val range = DiaryReporting.Window(now.toLocalDate(), now.toLocalDate().plusDays(1))
        val start = now.toEpochSecond() - 7200
        ledger.changeHourly("a", "10".toBigDecimal(), 0, start)
        ledger.punch("a", 0, PracticeLedger.Duty.WORK, start)
        ledger.changeHourly("a", "20".toBigDecimal(), 1, start + 1800)
        ledger.punch("a", 1, PracticeLedger.Duty.BREAK, start + 3600)
        ledger.changeHourly("a", "30".toBigDecimal(), 2, start + 4500)
        ledger.punch("a", 2, PracticeLedger.Duty.WORK, start + 5400)
        ledger.setRate("a", "20.00".toBigDecimal())
        ledger.save(receipt("one"))
        ledger.punch("b", 0, PracticeLedger.Duty.WORK, start)
        ledger.changeHourly("b", "0".toBigDecimal(), 0, start + 60)
        val reopened = PracticeLedger(storage.root)
        val costs = reopened.staffCosts(range, now)
        assertEquals("30.00", costs.getValue("a").wages.toPlainString())
        assertEquals("32.95", costs.getValue("a").combined?.toPlainString())
        assertEquals(60L, costs.getValue("b").missingSeconds)
        assertNull(costs.getValue("b").combined)
        val sheet = reopened.timesheet("a", range, now, null, true)
        assertEquals(costs.getValue("a").combined, sheet.combined)
        assertNull(reopened.timesheet("b", range, now, null, true).wages)
        reopened.changeHourly("a", null, 3, now.toEpochSecond())
        assertEquals(costs, reopened.staffCosts(range, now))
        assertEquals(120L, reopened.staffCosts(range, now.plusMinutes(2)).getValue("a").missingSeconds)
        assertThrows(IllegalArgumentException::class.java) { reopened.changeHourly("a", "2".toBigDecimal(), 3, now.toEpochSecond() + 2) }
        assertThrows(IllegalArgumentException::class.java) { reopened.changeHourly("a", "2".toBigDecimal(), 4, start) }
        assertThrows(IllegalArgumentException::class.java) { reopened.changeHourly("b", "-1".toBigDecimal(), 1, now.toEpochSecond()) }
    }

    @Test fun retentionUsesDistinctPaymentDaysAndConsecutiveNinetyDayWindows() {
        val day = receipt("one").date
        fun payment(id: String, age: Long) = receipt("$id-$age").copy(customerId = id, date = day.minusDays(age))
        val full = PracticeLedger.Refund(day, "4.25".toBigDecimal(), "10.50".toBigDecimal())
        val rows = listOf(payment("a", 90), payment("a", 89), payment("b", 0),
            payment("b", 0).copy(bookingId = "another"), payment("c", 179), payment("d", 180),
            payment("d", 0).copy(refunds = listOf(full)), payment("d", 3).copy(voided = day),
            payment("d", -1), receipt("legacy"), payment("deleted", 1))
        val result = PracticeLedger.retention(rows, setOf("a","b","c","d"), day)
        assertEquals(2, result.active)
        assertEquals(1, result.returning)
        assertEquals(2, result.previous)
        assertEquals(1, result.retained)
        assertEquals(setOf("c","d"), result.inactive.map { it.id }.toSet())
        assertEquals(2, result.excluded)
        assertEquals("50.0%", result.percent(result.retained, result.previous))
        assertEquals("22.13", result.average?.toPlainString())
        assertNull(PracticeLedger.retention(rows, emptySet(), day).average)
    }

    @Test fun customerReceiptSurvivesRefundAndReopeningWithoutChangingLegacyRows() {
        val ledger = PracticeLedger(storage.root)
        val row = receipt("linked").copy(customerId = "stable")
        ledger.save(receipt("legacy"))
        ledger.save(row)
        ledger.refund(row, PracticeLedger.Refund(row.date, "1.00".toBigDecimal(), "0.00".toBigDecimal()))
        val result = PracticeLedger.retention(PracticeLedger(storage.root).read(), setOf("stable"), row.date)
        assertEquals("13.75", result.customers.single().value.toPlainString())
        assertEquals(1, result.excluded)
    }
}
