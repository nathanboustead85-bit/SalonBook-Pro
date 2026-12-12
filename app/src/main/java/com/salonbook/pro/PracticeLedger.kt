package com.salonbook.pro

import java.io.File
import java.math.BigDecimal
import java.nio.file.Files
import java.nio.file.StandardCopyOption.ATOMIC_MOVE
import java.time.LocalDate
import org.json.JSONArray
import org.json.JSONObject

/** Dated appointment payments with separate cash and card amounts. The diary is never a write target. */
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
                       val refunds: List<Refund> = emptyList(), val voided: LocalDate? = null,
                       val rate: BigDecimal? = null, val customerId: String? = null,
                       val paymentId: String? = null, val agreed: BigDecimal? = null, val deposit: Boolean = false) {
        val cashLeft = refunds.fold(cash) { balance, r -> balance - r.cash }
        val cardLeft = refunds.fold(card) { balance, r -> balance - r.card }

        init {
            require(rate == null || (staffId.isNotBlank() && validRate(rate)))
            require(cashLeft.signum() >= 0 && cardLeft.signum() >= 0)
            require(voided == null || (refunds.isEmpty() && voided >= date))
            require(refunds.firstOrNull()?.date?.let { it >= date } != false)
            require(refunds.zipWithNext().all { (a, b) -> b.date >= a.date })
            require(bookingId.isNotBlank())
            require((paymentId == null) == (agreed == null))
            require(paymentId == null || paymentId.isNotBlank())
            require(!deposit || agreed != null)
            if (agreed != null) require(DiaryReporting.tillAmount(agreed.toPlainString()) != null && agreed >= cash + card)
            require(listOf(cash, card).all { DiaryReporting.tillAmount(it.toPlainString()) != null })
            require(cash + card > BigDecimal.ZERO)
        }
    }

    data class Total(val staffId: String, val count: Int, val cash: BigDecimal, val card: BigDecimal,
                     val cashRefunds: BigDecimal, val cardRefunds: BigDecimal) {
        val net = cash + card - cashRefunds - cardRefunds
    }

    data class Commission(val estimated: BigDecimal, val missing: Int)

    data class ServiceOrder(val payments: List<Receipt>, val through: LocalDate) {
        val customerId = payments.first().customerId
        val day = payments.first().date
        val gross = payments.sumOf { it.cash + it.card }
        val refunds = payments.flatMap { it.refunds }.filter { it.date <= through }.sortedBy { it.date }
        val net = gross - refunds.sumOf { it.cash + it.card }
    }

    data class CustomerValue(val id: String, val days: Int, val last: LocalDate, val value: BigDecimal)
    data class Retention(val customers: List<CustomerValue>, val excluded: Int, val active: Int,
                         val returning: Int, val previous: Int, val retained: Int, val start: LocalDate) {
        fun percent(count: Int, base: Int) = if (base == 0) "Unavailable" else
            count.toBigDecimal().movePointRight(2).divide(base.toBigDecimal(), 1, java.math.RoundingMode.HALF_UP).toPlainString() + "%"
        val inactive = customers.filter { it.last < start }
        val average = if (customers.isEmpty()) null else customers.sumOf { it.value }
            .divide(customers.size.toBigDecimal(), 2, java.math.RoundingMode.HALF_UP)
    }

    data class BookingPolicy(val percent: Int = 0, val hours: Int = 0, val retainLateDeposit: Boolean = false) {
        init { require(percent in 0..100 && hours in 0..720) }

        fun required(price: BigDecimal) = price.multiply(percent.toBigDecimal()).movePointLeft(2)
            .setScale(2, java.math.RoundingMode.HALF_UP)

        fun shortfall(price: BigDecimal, paid: BigDecimal) = (required(price) - paid).max(BigDecimal("0.00"))

        fun notice(start: java.time.Instant?, cancelled: java.time.Instant): String = when {
            hours == 0 -> "No notice rule"
            start == null -> "Unknown notice"
            cancelled.isAfter(start.minusSeconds(hours * 3600L)) -> "Late"
            else -> "On time"
        }

        fun suggestedRefund(receipts: List<Receipt>, notice: String): BigDecimal? {
            if (notice !in listOf("No notice rule", "Late", "On time")) return null
            return receipts.filter { it.voided == null && !(notice == "Late" && retainLateDeposit && it.deposit) }
                .sumOf { it.cashLeft + it.cardLeft }.setScale(2)
        }

        fun canMarkAbsent(start: java.time.Instant?, minutes: Int, now: java.time.Instant) =
            start != null && minutes in 1..1440 && !now.isBefore(start.plusSeconds(minutes * 60L))
    }

    data class Vacancy(val day: String, val start: String, val minutes: Int, val staff: String) {
        fun fits(requestDay: String, earliest: String, slot: AvailabilityEngine.Slot, now: java.time.LocalDateTime): Boolean {
            if (requestDay != day || slot.date != day || staff.isBlank() || slot.staffId != staff ||
                minutes !in 1..1440 || slot.durationMinutes !in 1..minutes) return false
            return runCatching {
                val opened = java.time.LocalDateTime.parse(day + "T" + start)
                val candidate = java.time.LocalDateTime.parse(day + "T" + slot.time)
                val minimum = java.time.LocalDateTime.parse(day + "T" + earliest)
                candidate > now && candidate >= opened && candidate >= minimum &&
                    candidate.plusMinutes(slot.durationMinutes.toLong()) <= opened.plusMinutes(minutes.toLong())
            }.getOrDefault(false)
        }
    }

    data class DiaryVisit(val booking: String, val name: String, val day: LocalDate)
    data class FollowUp(val id: String, val last: LocalDate, val interval: Long, val estimated: Boolean,
                        val possibleBooking: Boolean) {
        val due = last.plusDays(interval)
        fun ready(today: LocalDate) = !possibleBooking && due <= today
    }

    companion object {
        fun followUps(receipts: List<Receipt>, visits: List<DiaryVisit>, names: Map<String, String>,
                      today: LocalDate, fallback: Int = 42): List<FollowUp> {
            require(fallback in 1..365)
            fun key(name: String) = name.trim().lowercase().replace(Regex("\\s+"), " ")
            val byBooking = visits.groupBy { it.booking }
            val upcoming = visits.filter { it.day >= today }.map { key(it.name) }.toSet()
            val days = mutableMapOf<String, MutableSet<LocalDate>>()
            for (r in receipts) {
                val id = r.customerId ?: continue
                if (id.isBlank() || names[id].isNullOrBlank() || r.voided != null ||
                    r.staffId == PracticeShop.RETAIL || r.date > today) continue
                val visit = byBooking[r.bookingId]?.singleOrNull() ?: continue
                if (visit.day > today) continue
                val net = r.refunds.filter { it.date <= today }.fold(r.cash + r.card) { n, refund ->
                    n - refund.cash - refund.card
                }
                if (net.signum() > 0) days.getOrPut(id) { mutableSetOf() }.add(visit.day)
            }
            return days.map { (id, dates) ->
                val recent = dates.sorted().takeLast(4)
                val gaps = recent.zipWithNext { a, b -> b.toEpochDay() - a.toEpochDay() }.sorted()
                val interval = when (gaps.size) {
                    0 -> fallback.toLong()
                    2 -> (gaps.sum() + 1) / 2
                    else -> gaps[gaps.size / 2]
                }
                FollowUp(id, recent.last(), interval, gaps.isNotEmpty(), key(names.getValue(id)) in upcoming)
            }.sortedWith(compareBy<FollowUp> { it.possibleBooking }.thenBy { it.due })
        }

        private fun contactKey(id: String, channel: MarketingChannel, contact: String): String =
            java.security.MessageDigest.getInstance("SHA-256")
                .digest("${id.length}:$id:${channel.name}:${contact.trim()}".toByteArray(Charsets.UTF_8))
                .joinToString("") { "%02x".format(it) }

        // Customer activity counts an appointment once. Cash reports still use each receipt date.
        fun serviceOrders(rows: List<Receipt>, today: LocalDate): List<ServiceOrder> =
            rows.filter { it.voided == null && it.staffId != PracticeShop.RETAIL && it.date <= today }
                .groupBy { it.bookingId to it.customerId }.values.map { payments ->
                    ServiceOrder(payments.sortedBy { it.date }, today)
                }

        fun retention(rows: List<Receipt>, ids: Set<String>, today: LocalDate): Retention {
            val start = today.minusDays(89)
            val prior = start.minusDays(90)
            val paid = serviceOrders(rows, today).filter { it.net.signum() > 0 }
            val linked = paid.filter { !it.customerId.isNullOrBlank() && it.customerId in ids }
            var active = 0
            var returning = 0
            var previous = 0
            var retained = 0
            val customers = linked.groupBy { requireNotNull(it.customerId) }.map { (id, entries) ->
                val dates = entries.map { it.day }.toSet()
                val last = dates.maxOrNull()!!
                val recent = last >= start
                if (recent) {
                    active++
                    if (dates.size > 1) returning++
                }
                if (dates.any { it >= prior && it < start }) {
                    previous++
                    if (recent) retained++
                }
                CustomerValue(id, dates.size, last, entries.sumOf { it.net })
            }.sortedByDescending { it.value }
            return Retention(customers, paid.size - linked.size, active, returning, previous, retained, start)
        }

        private fun validRate(rate: BigDecimal) = rate.scale() in 0..2 &&
            rate.signum() >= 0 && rate <= BigDecimal("100")

        // Compare rounded entitlements at both boundaries so a full refund reverses every penny.
        fun staffReference(id: String): String = "Staff-" + java.security.MessageDigest.getInstance("SHA-256")
            .digest(id.toByteArray(Charsets.UTF_8)).take(8).joinToString("") { "%02x".format(it) }

        fun statementCsv(id: String, range: DiaryReporting.Window, sales: Total, estimate: Commission): String {
            require(id.isNotBlank() && id != PracticeShop.RETAIL && sales.staffId == id)
            fun gbp(value: BigDecimal) = value.setScale(2).toPlainString()
            return "Practice commission only,From,Through,Receipts,Gross GBP,Refunds GBP,Net GBP,Estimated commission GBP,Receipts missing rates,Status\r\n" +
                listOf(staffReference(id), range.start, range.endExclusive.minusDays(1), sales.count,
                    gbp(sales.cash + sales.card), gbp(sales.cashRefunds + sales.cardRefunds), gbp(sales.net),
                    gbp(estimate.estimated), estimate.missing, if (estimate.missing == 0) "Estimate" else "Partial estimate")
                    .joinToString(",") + "\r\n"
        }

        fun commissions(receipts: List<Receipt>, range: DiaryReporting.Window): Map<String, Commission> {
            val rows = receipts.filter { r ->
                r.voided == null && r.staffId.isNotBlank() && r.staffId != PracticeShop.RETAIL &&
                    ((r.date >= range.start && r.date < range.endExclusive) ||
                        r.refunds.any { it.date >= range.start && it.date < range.endExclusive })
            }
            return rows.groupBy { it.staffId }.mapValues { (_, entries) ->
                var amount = BigDecimal("0.00")
                for (entry in entries) {
                    val rate = entry.rate ?: continue
                    fun before(day: LocalDate): BigDecimal {
                        if (entry.date >= day) return BigDecimal.ZERO
                        val balance = entry.refunds.filter { it.date < day }
                            .fold(entry.cash + entry.card) { sum, event -> sum - event.cash - event.card }
                        return balance.multiply(rate).movePointLeft(2).setScale(2, java.math.RoundingMode.HALF_UP)
                    }
                    amount += before(range.endExclusive) - before(range.start)
                }
                Commission(amount, entries.count { it.rate == null })
            }
        }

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

    data class Reward(val label: String, val points: Int) {
        init {
            require(label.isNotBlank() && label.length <= 120 && label.none { it.isISOControl() })
            require(points in 1..999999)
        }
    }
    data class Redemption(val date: LocalDate, val reward: Reward)
    data class Points(val id: String, val earned: Long, val history: List<Redemption>) {
        val balance = earned - history.sumOf { it.reward.points.toLong() }
    }
    data class Loyalty(val revision: Int, val reward: Reward?, val accounts: List<Points>)

    private val loyaltyFile = File(directory, "practice-loyalty-v1.json")
    private fun loyaltyRows() = if (Files.notExists(loyaltyFile.toPath())) JSONArray() else JSONArray(loyaltyFile.readText())

    private fun redemptionHistory(rows: JSONArray): Pair<Reward?, Map<String, List<Redemption>>> {
        var reward: Reward? = null
        val history = mutableMapOf<String, MutableList<Redemption>>()
        for (i in 0 until rows.length()) {
            val row = rows.getJSONObject(i)
            when (row.getString("type")) {
                "reward" -> reward = Reward(row.getString("label"), row.get("points") as Int)
                "redeem" -> {
                    val id = row.getString("customer")
                    require(id.isNotBlank())
                    history.getOrPut(id) { mutableListOf() }.add(
                        Redemption(LocalDate.parse(row.getString("date")), requireNotNull(reward)))
                }
                else -> error("Unknown practice reward entry")
            }
        }
        return reward to history
    }

    fun hasRedemptions(ids: Set<String>) = redemptionHistory(loyaltyRows()).second.keys.any { it in ids }

    private fun loyaltyState(rows: JSONArray, ids: Set<String>, today: LocalDate): Loyalty {
        require(ids.none { it.isBlank() })
        val (reward, history) = redemptionHistory(rows)
        val purchases = ShopReports(PracticeShop(targetDirectory).read()).purchases(read(), ids, today).first
            .associateBy { it.id }
        val accounts = ids.map { id ->
            val earned = purchases[id]?.lifetime?.setScale(0, java.math.RoundingMode.DOWN)?.longValueExact() ?: 0L
            Points(id, earned, history[id].orEmpty())
        }
        return Loyalty(rows.length(), reward, accounts)
    }

    fun loyalty(ids: Set<String>, today: LocalDate): Loyalty = loyaltyState(loyaltyRows(), ids, today)

    fun configureReward(reward: Reward, revision: Int) = synchronized(PracticeLedger::class.java) {
        val rows = loyaltyRows()
        require(rows.length() == revision)
        loyaltyState(rows, emptySet(), LocalDate.now())
        rows.put(JSONObject().put("type", "reward").put("label", reward.label).put("points", reward.points))
        writeAtomic(loyaltyFile, rows)
    }

    fun redeem(id: String, revision: Int, today: LocalDate) = synchronized(PracticeLedger::class.java) {
        synchronized(PracticeShop::class.java) {
            val rows = loyaltyRows()
            require(rows.length() == revision)
            val current = loyaltyState(rows, setOf(id), today)
            require(current.accounts.single().balance >= requireNotNull(current.reward).points)
            rows.put(JSONObject().put("type", "redeem").put("customer", id).put("date", today.toString()))
            writeAtomic(loyaltyFile, rows)
        }
    }

    enum class MarketingChannel(val label: String, val field: String) {
        EMAIL("Email", "email"), SMS("SMS", "phone")
    }
    enum class MarketingChoice(val label: String) {
        UNKNOWN("Unconfirmed"), GRANTED("Opt-in recorded"), WITHDRAWN("Withdrawn")
    }
    enum class MarketingSource(val label: String) {
        PERSON("In person"), WRITTEN("Written request"), PHONE("Phone request")
    }
    data class MarketingEvent(val id: String, val channel: MarketingChannel, val choice: MarketingChoice,
                              val source: MarketingSource, val recorded: java.time.Instant, val fingerprint: String)
    data class Audience(val total: Int, val included: Int, val withdrawn: Int, val unknown: Int,
                        val invalid: Int, val shared: Int, val draftSaved: Boolean) {
        val previewReady = draftSaved && included > 0
    }

    data class Preferences(val events: List<MarketingEvent>) {
        private val latest = events.associateBy { it.id to it.channel }

        fun audience(members: Set<String>, contacts: List<Pair<String, String>>, channel: MarketingChannel,
                     draft: String?): Audience {
            fun destination(raw: String): String {
                val value = raw.trim()
                if (channel == MarketingChannel.EMAIL) {
                    return if (value.matches(Regex("[^@\\s]+@[^@\\s.]+(?:[.][^@\\s.]+)+"))) value.lowercase() else ""
                }
                if (!value.matches(Regex("[+]?[0-9 ()-]+"))) return ""
                val digits = value.filter { it.isDigit() }.removePrefix("00")
                if (digits.length !in 7..15) return ""
                return if (digits.length == 11 && digits.startsWith("07")) "44" + digits.drop(1) else digits
            }
            val byId = contacts.groupBy { it.first }
            val counts = contacts.groupingBy { destination(it.second) }.eachCount()
            var included = 0
            var withdrawn = 0
            var unknown = 0
            var shared = 0
            var invalid = 0
            for (id in members) {
                val raw = byId[id]?.singleOrNull()?.second.orEmpty()
                val key = destination(raw)
                val choice = status(id, channel, raw)
                when {
                    choice == MarketingChoice.WITHDRAWN -> withdrawn++
                    id.isBlank() || key.isEmpty() -> invalid++
                    counts[key] != 1 -> shared++
                    choice != MarketingChoice.GRANTED -> unknown++
                    else -> included++
                }
            }
            return Audience(members.size, included, withdrawn, unknown, invalid, shared,
                !draft.isNullOrBlank() && draft.length <= 500)
        }

        fun status(id: String, channel: MarketingChannel, contact: String): MarketingChoice {
            val last = latest[id to channel] ?: return MarketingChoice.UNKNOWN
            if (last.choice == MarketingChoice.WITHDRAWN) return last.choice
            return if (contact.isNotBlank() && last.fingerprint == contactKey(id, channel, contact))
                MarketingChoice.GRANTED else MarketingChoice.UNKNOWN
        }
    }

    data class PromotionResult(val reached: Int, val converted: Int, val revenue: BigDecimal, val spend: BigDecimal) {
        init {
            require(reached in 0..999999 && converted in 0..reached)
            require(listOf(revenue, spend).all { it.signum() >= 0 && DiaryReporting.tillAmount(it.toPlainString()) != null })
            require(converted > 0 || revenue.signum() == 0)
        }
        val net = revenue - spend
        val conversion = if (reached == 0) null else converted.toBigDecimal().movePointRight(2)
            .divide(reached.toBigDecimal(), 1, java.math.RoundingMode.HALF_UP)
    }

    data class Campaign(val id: String, val day: LocalDate, val segment: ShopReports.Segment,
                        val channel: MarketingChannel, val draft: String, val cancelled: Boolean = false,
                        val result: PromotionResult? = null) {
        init {
            require(id.isNotBlank() && draft.isNotBlank() && draft.length <= 500)
            require(!cancelled || result == null)
        }
    }

    private val campaignFile = File(directory, "practice-campaigns-v1.json")

    fun campaigns(): List<Campaign> {
        if (Files.notExists(campaignFile.toPath())) return emptyList()
        val rows = JSONArray(campaignFile.readText())
        val seen = mutableSetOf<String>()
        return (0 until rows.length()).map { i ->
            val row = rows.getJSONObject(i)
            fun field(key: String) = row.get(key) as String
            require(seen.add(field("id")))
            val result = if (row.has("result")) {
                val r = row.getJSONObject("result")
                PromotionResult(r.get("reached") as Int, r.get("converted") as Int,
                    requireNotNull(DiaryReporting.tillAmount(r.get("revenue") as String)),
                    requireNotNull(DiaryReporting.tillAmount(r.get("spend") as String)))
            } else null
            Campaign(field("id"), LocalDate.parse(field("day")), ShopReports.Segment.valueOf(field("segment")),
                MarketingChannel.valueOf(field("channel")), field("draft"), row.get("cancelled") as Boolean, result)
        }.sortedBy { it.day }
    }

    fun saveCampaign(old: Campaign?, next: Campaign, today: LocalDate = LocalDate.now()) =
        synchronized(PracticeLedger::class.java) {
            val plans = campaigns().toMutableList()
            require(plans.singleOrNull { it.id == next.id } == old)
            if (old == null) {
                require(next.day >= today && next.result == null && !next.cancelled)
            } else {
                require(old.id == next.id && !old.cancelled)
                when {
                    next.result != null -> require(next.day <= today && next == old.copy(result = next.result))
                    next.cancelled -> require(old.result == null && next == old.copy(cancelled = true))
                    else -> require(old.result == null && next.day >= today)
                }
                plans.remove(old)
            }
            plans.add(next)
            val rows = JSONArray()
            for (plan in plans) {
                val row = JSONObject().put("id", plan.id).put("day", plan.day.toString())
                    .put("channel", plan.channel.name).put("segment", plan.segment.name)
                    .put("draft", plan.draft).put("cancelled", plan.cancelled)
                plan.result?.let {
                    row.put("result", JSONObject().put("reached", it.reached).put("converted", it.converted)
                        .put("revenue", it.revenue.toPlainString()).put("spend", it.spend.toPlainString()))
                }
                rows.put(row)
            }
            writeAtomic(campaignFile, rows)
        }

    private val preferencesFile = File(directory, "practice-marketing-preferences-v1.json")
    private fun preferenceRows() = if (Files.notExists(preferencesFile.toPath())) JSONArray()
        else JSONArray(preferencesFile.readText())

    private fun parsePreferences(rows: JSONArray) = Preferences((0 until rows.length()).map { i ->
        val row = rows.getJSONObject(i)
        fun field(key: String) = row.get(key) as String
        MarketingEvent(field("id"), MarketingChannel.valueOf(field("channel")), MarketingChoice.valueOf(field("choice")),
            MarketingSource.valueOf(field("source")), java.time.Instant.parse(field("recorded")), field("fingerprint")).also {
            require(it.id.isNotBlank() && it.choice != MarketingChoice.UNKNOWN)
            require(if (it.choice == MarketingChoice.GRANTED) it.fingerprint.matches(Regex("[a-f0-9]{64}"))
                else it.fingerprint.isEmpty())
        }
    })

    fun preferences() = parsePreferences(preferenceRows())

    fun recordPreference(id: String, channel: MarketingChannel?, contact: String, choice: MarketingChoice,
                         source: MarketingSource, revision: Int) = synchronized(PracticeLedger::class.java) {
        require(id.isNotBlank() && choice != MarketingChoice.UNKNOWN)
        require(choice == MarketingChoice.WITHDRAWN || (channel != null && contact.isNotBlank()))
        val rows = preferenceRows()
        val before = parsePreferences(rows)
        require(before.events.size == revision)
        val now = java.time.Instant.now().toString()
        val channels = if (channel == null) MarketingChannel.values().toList() else listOf(channel)
        for (item in channels) {
            if (before.status(id, item, contact) == choice) continue
            val key = if (choice == MarketingChoice.GRANTED) contactKey(id, item, contact) else ""
            rows.put(JSONObject().put("id", id).put("channel", item.name).put("choice", choice.name)
                .put("source", source.name).put("recorded", now).put("fingerprint", key))
        }
        require(rows.length() > revision)
        writeAtomic(preferencesFile, rows)
    }

    private val businessGoalFile = File(directory, "practice-business-goals-v1.json")

    fun businessGoals(): Map<java.time.YearMonth, BigDecimal> {
        if (Files.notExists(businessGoalFile.toPath())) return emptyMap()
        val rows = JSONArray(businessGoalFile.readText())
        val goals = mutableMapOf<java.time.YearMonth, BigDecimal>()
        for (i in 0 until rows.length()) {
            val row = rows.getJSONObject(i)
            val month = java.time.YearMonth.parse(row.get("month") as String)
            val amount = requireNotNull(DiaryReporting.tillAmount(row.get("amount") as String))
            require(month !in goals && amount.signum() > 0)
            goals[month] = amount
        }
        return goals
    }

    fun setBusinessGoal(month: java.time.YearMonth, amount: BigDecimal?) = synchronized(PracticeLedger::class.java) {
        val goals = businessGoals().toMutableMap()
        if (amount == null) goals.remove(month) else {
            require(amount.signum() > 0 && DiaryReporting.tillAmount(amount.toPlainString()) != null)
            goals[month] = amount.setScale(2)
        }
        val rows = JSONArray()
        goals.forEach { (key, value) ->
            rows.put(JSONObject().put("month", key.toString()).put("amount", value.toPlainString()))
        }
        writeAtomic(businessGoalFile, rows)
    }

    private val targetDirectory = directory

    private fun targetFile(period: Int): File {
        require(period in 0..3)
        return File(targetDirectory, "practice-net-targets-v1-$period.json")
    }

    fun targets(period: Int): Map<String, BigDecimal> {
        val source = targetFile(period)
        if (Files.notExists(source.toPath())) return emptyMap()
        val rows = JSONArray(source.readText())
        val result = mutableMapOf<String, BigDecimal>()
        for (i in 0 until rows.length()) {
            val row = rows.getJSONObject(i)
            val id = row.get("staff") as String
            val amount = requireNotNull(DiaryReporting.tillAmount(row.get("amount") as String))
            require(id.isNotBlank() && id != PracticeShop.RETAIL && id !in result && amount.signum() > 0)
            result[id] = amount
        }
        return result
    }

    fun setTarget(period: Int, id: String, amount: BigDecimal?) = synchronized(PracticeLedger::class.java) {
        require(id.isNotBlank() && id != PracticeShop.RETAIL)
        val values = targets(period).toMutableMap()
        if (amount == null) values.remove(id) else {
            require(amount.signum() > 0 && DiaryReporting.tillAmount(amount.toPlainString()) != null)
            values[id] = amount.setScale(2)
        }
        val rows = JSONArray()
        values.forEach { (staff, value) ->
            rows.put(JSONObject().put("staff", staff).put("amount", value.toPlainString()))
        }
        writeAtomic(targetFile(period), rows)
    }

    private val rateFile = File(directory, "practice-commission-rates-v1.json")

    fun rates(): Map<String, BigDecimal> {
        if (Files.notExists(rateFile.toPath())) return emptyMap()
        val array = JSONArray(rateFile.readText())
        val rates = mutableMapOf<String, BigDecimal>()
        for (i in 0 until array.length()) {
            val row = array.getJSONObject(i)
            val id = row.get("staff") as String
            val rate = requireNotNull(DiaryReporting.tillAmount(row.get("rate") as String))
            require(id.isNotBlank() && id != PracticeShop.RETAIL && validRate(rate) && id !in rates)
            rates[id] = rate
        }
        return rates
    }

    fun setRate(id: String, rate: BigDecimal?) = synchronized(PracticeLedger::class.java) {
        require(id.isNotBlank() && id != PracticeShop.RETAIL)
        val current = rates().toMutableMap()
        if (rate == null) current.remove(id) else {
            require(validRate(rate))
            current[id] = rate.setScale(2)
        }
        val rows = JSONArray()
        current.forEach { (staff, value) ->
            rows.put(JSONObject().put("staff", staff).put("rate", value.toPlainString()))
        }
        writeAtomic(rateFile, rows)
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
            val paymentId = if (row.has("paymentId")) field("paymentId") else null
            if (paymentId != null) require(ids.add("payment:$paymentId"))
            else if (voided == null) require(ids.add("legacy:$id"))
            val events = if (row.has("refunds")) row.getJSONArray("refunds") else JSONArray()
            val refunds = (0 until events.length()).map { index ->
                val event = events.getJSONObject(index)
                Refund(LocalDate.parse(event.get("date") as String),
                    requireNotNull(DiaryReporting.tillAmount(event.get("cash") as String)),
                    requireNotNull(DiaryReporting.tillAmount(event.get("card") as String)))
            }
            Receipt(id, field("staff"), LocalDate.parse(field("date")),
                requireNotNull(DiaryReporting.tillAmount(field("cash"))),
                requireNotNull(DiaryReporting.tillAmount(field("card"))), refunds, voided,
                if (row.has("rate")) requireNotNull(DiaryReporting.tillAmount(field("rate"))) else null,
                if (row.has("customerId")) field("customerId") else null,
                paymentId, if (row.has("agreed")) requireNotNull(DiaryReporting.tillAmount(field("agreed"))) else null,
                if (row.has("deposit")) row.get("deposit") as Boolean else false)
        }
    }

    fun save(receipt: Receipt) = synchronized(PracticeLedger::class.java) {
        val rows = history()
        require(receipt.refunds.isEmpty() && receipt.voided == null)
        require(rows.none { it.voided == null && it.bookingId == receipt.bookingId })
        require(receipt.rate == null && receipt.paymentId == null)
        val rate = if (receipt.staffId.isBlank()) null else rates()[receipt.staffId]
        write(rows + receipt.copy(rate = rate))
    }

    fun instalment(receipt: Receipt, price: BigDecimal, expected: List<Receipt>, deposit: Boolean) =
        synchronized(PracticeLedger::class.java) {
            val rows = history()
            val active = rows.filter { it.bookingId == receipt.bookingId && it.voided == null }
            require(active == expected)
            require(receipt.paymentId == null && receipt.voided == null && receipt.rate == null && receipt.refunds.isEmpty())
            require(active.all { it.customerId == receipt.customerId && it.date <= receipt.date &&
                (it.agreed == null || it.agreed == price) && it.refunds.all { event -> event.date <= receipt.date } })
            val paid = active.sumOf { it.cashLeft + it.cardLeft }
            val amount = receipt.cash + receipt.card
            require(amount <= price - paid)
            require(!deposit || (active.isEmpty() && amount < price))
            val rate = if (receipt.staffId.isBlank()) null else rates()[receipt.staffId]
            write(rows + receipt.copy(paymentId = java.util.UUID.randomUUID().toString(),
                agreed = price.setScale(2), rate = rate, deposit = deposit))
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
            array.put(JSONObject().put("paymentId", r.paymentId).put("agreed", r.agreed?.toPlainString())
                .put("deposit", r.deposit).put("customerId", r.customerId).put("rate", r.rate?.toPlainString()).put("refunds", events).put("voided", r.voided?.toString()).put("booking", r.bookingId).put("staff", r.staffId)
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

    enum class Duty(val label: String) { OFF("Off duty"), WORK("Working"), BREAK("On break") }
    data class Hours(val state: Duty = Duty.OFF, val since: Long = 0, val worked: Long = 0,
                     val paused: Long = 0, val revision: Int = 0)

    private val attendanceFile = File(directory, "practice-attendance-v1.json")

    private fun attendanceRows() = if (Files.notExists(attendanceFile.toPath())) JSONArray()
        else JSONArray(attendanceFile.readText())

    private fun allowed(from: Duty, to: Duty) = from != to && !(from == Duty.OFF && to == Duty.BREAK)

    private fun events(rows: JSONArray): Map<String, List<Pair<Long, Duty>>> {
        val result = mutableMapOf<String, MutableList<Pair<Long, Duty>>>()
        for (i in 0 until rows.length()) {
            val row = rows.getJSONObject(i)
            val id = row.get("staff") as String
            val time = (row.get("epoch") as String).toLong()
            val state = Duty.valueOf(row.get("state") as String)
            val history = result.getOrPut(id) { mutableListOf() }
            val last = history.lastOrNull()
            require(id.isNotBlank() && id != PracticeShop.RETAIL && time >= (last?.first ?: 1L))
            require(allowed(last?.second ?: Duty.OFF, state))
            history.add(time to state)
        }
        return result
    }

    fun punch(id: String, expectedRevision: Int, next: Duty, now: Long) = synchronized(PracticeLedger::class.java) {
        require(id.isNotBlank() && id != PracticeShop.RETAIL)
        val rows = attendanceRows()
        val history = events(rows)[id].orEmpty()
        val last = history.lastOrNull()
        require(history.size == expectedRevision && now >= (last?.first ?: 1L))
        require(allowed(last?.second ?: Duty.OFF, next))
        rows.put(JSONObject().put("staff", id).put("epoch", now.toString()).put("state", next.name))
        writeAtomic(attendanceFile, rows)
    }

    fun hours(range: DiaryReporting.Window, zone: java.time.ZoneId, now: Long): Map<String, Hours> =
        events(attendanceRows()).mapValues { (_, history) -> interval(history, range, zone, now) }

    private fun interval(history: List<Pair<Long, Duty>>, range: DiaryReporting.Window,
                         zone: java.time.ZoneId, now: Long): Hours {
        if (history.isEmpty()) return Hours()
        val start = range.start.atStartOfDay(zone).toEpochSecond()
        val end = minOf(now, range.endExclusive.atStartOfDay(zone).toEpochSecond())
        var work = 0L
        var breaks = 0L
        history.forEachIndexed { index, (time, state) ->
            require(time <= now)
            val until = minOf(end, history.getOrNull(index + 1)?.first ?: now)
            val seconds = (until - maxOf(time, start)).coerceAtLeast(0L)
            if (state == Duty.WORK) work += seconds
            if (state == Duty.BREAK) breaks += seconds
        }
        return Hours(history.last().second, history.last().first, work, breaks, history.size)
    }

    data class HourlyChange(val at: Long, val rate: BigDecimal?)
    private val hourlyFile = File(directory, "practice-hourly-history-v1.json")
    private fun hourlyRows() = if (Files.notExists(hourlyFile.toPath())) JSONArray() else JSONArray(hourlyFile.readText())

    private fun changes(rows: JSONArray): Map<String, List<HourlyChange>> {
        val result = mutableMapOf<String, MutableList<HourlyChange>>()
        for (i in 0 until rows.length()) {
            val row = rows.getJSONObject(i)
            val id = row.get("staff") as String
            val at = (row.get("at") as String).toLong()
            val raw = row.get("rate") as String
            val rate = if (raw.isEmpty()) null else requireNotNull(DiaryReporting.tillAmount(raw))
            val list = result.getOrPut(id) { mutableListOf() }
            require(id.isNotBlank() && id != PracticeShop.RETAIL && at > (list.lastOrNull()?.at ?: 0L))
            list.add(HourlyChange(at, rate))
        }
        return result
    }

    fun hourlyHistory(id: String) = changes(hourlyRows())[id].orEmpty()

    fun changeHourly(id: String, rate: BigDecimal?, revision: Int, at: Long) = synchronized(PracticeLedger::class.java) {
        val rows = hourlyRows()
        val list = changes(rows)[id].orEmpty()
        require(id.isNotBlank() && id != PracticeShop.RETAIL && list.size == revision)
        require(at > (list.lastOrNull()?.at ?: 0L))
        require(at >= (events(attendanceRows())[id]?.lastOrNull()?.first ?: 0L))
        require(rate == null || DiaryReporting.tillAmount(rate.toPlainString()) != null)
        val normalized = rate?.setScale(2)
        require(normalized != list.lastOrNull()?.rate)
        rows.put(JSONObject().put("staff", id).put("at", at.toString()).put("rate", normalized?.toPlainString().orEmpty()))
        writeAtomic(hourlyFile, rows)
    }

    data class StaffCost(val wages: BigDecimal, val missingSeconds: Long, val commission: Commission) {
        val combined = if (missingSeconds == 0L && commission.missing == 0) wages + commission.estimated else null
    }

    private fun cost(history: List<Pair<Long, Duty>>, rates: List<HourlyChange>, range: DiaryReporting.Window,
                     asOf: java.time.ZonedDateTime, commission: Commission): StaffCost {
        val start = range.start.atStartOfDay(asOf.zone).toEpochSecond()
        val end = minOf(asOf.toEpochSecond(), range.endExclusive.atStartOfDay(asOf.zone).toEpochSecond())
        var weighted = BigDecimal.ZERO
        var missing = 0L
        var index = 0
        history.forEachIndexed { i, (time, state) ->
            require(time <= asOf.toEpochSecond())
            if (state != Duty.WORK) return@forEachIndexed
            var cursor = maxOf(start, time)
            val until = minOf(end, history.getOrNull(i + 1)?.first ?: end)
            while (cursor < until) {
                while (index < rates.size && rates[index].at <= cursor) index++
                val rate = rates.getOrNull(index - 1)?.rate
                val next = minOf(until, rates.getOrNull(index)?.at ?: until)
                if (rate == null) missing += next - cursor
                else weighted += rate.multiply(BigDecimal.valueOf(next - cursor))
                cursor = next
            }
        }
        return StaffCost(weighted.divide(BigDecimal.valueOf(3600L), 2, java.math.RoundingMode.HALF_UP), missing, commission)
    }

    fun staffCosts(range: DiaryReporting.Window, asOf: java.time.ZonedDateTime,
                   receipts: List<Receipt> = read()): Map<String, StaffCost> =
        staffCostPeriods(listOf(range), asOf, receipts).single()

    fun staffCostPeriods(ranges: List<DiaryReporting.Window>, asOf: java.time.ZonedDateTime,
                         receipts: List<Receipt>): List<Map<String, StaffCost>> {
        val shifts = events(attendanceRows())
        val rates = changes(hourlyRows())
        return ranges.map { range ->
            val estimates = commissions(receipts, range)
            (shifts.keys + estimates.keys).mapNotNull { id ->
                val history = shifts[id].orEmpty()
                if (id !in estimates && interval(history, range, asOf.zone, asOf.toEpochSecond()).worked == 0L) null
                else id to cost(history, rates[id].orEmpty(), range, asOf, estimates[id] ?: Commission(BigDecimal("0.00"), 0))
            }.toMap()
        }
    }

    data class Timesheet(val hours: Hours, val wages: BigDecimal?, val commission: Commission,
                         val combined: BigDecimal?, val csv: String)

    fun timesheet(id: String, range: DiaryReporting.Window, asOf: java.time.ZonedDateTime,
                  hourly: BigDecimal?, useHistory: Boolean = false): Timesheet {
        require(!useHistory || hourly == null)
        require(id.isNotBlank() && id != PracticeShop.RETAIL)
        require(hourly == null || (hourly.signum() >= 0 && DiaryReporting.tillAmount(hourly.toPlainString()) != null))
        val history = events(attendanceRows())[id].orEmpty()
        val now = asOf.toEpochSecond()
        val totals = interval(history, range, asOf.zone, now)
        val commission = commissions(read(), range)[id] ?: Commission(BigDecimal("0.00"), 0)
        val saved = if (useHistory) cost(history, hourlyHistory(id), range, asOf, commission) else null
        val wages = if (saved != null) saved.wages.takeIf { saved.missingSeconds == 0L } else hourly?.multiply(BigDecimal.valueOf(totals.worked))
            ?.divide(BigDecimal.valueOf(3600L), 2, java.math.RoundingMode.HALF_UP)
        val combined = if (commission.missing == 0) wages?.plus(commission.estimated) else null
        val ref = staffReference(id)
        val csv = buildString {
            append("Practice timesheet,Date,Work seconds,Break seconds,From,Through,As of,Shift status,Hourly GBP,Wage estimate GBP,Known commission GBP,Missing rates,Combined estimate GBP\r\n")
            var day = range.start
            while (day < range.endExclusive && day <= asOf.toLocalDate()) {
                val row = interval(history, DiaryReporting.Window(day, day.plusDays(1)), asOf.zone, now)
                if (row.worked + row.paused > 0)
                    append("$ref,$day,${row.worked},${row.paused},,,,,,,,,\r\n")
                day = day.plusDays(1)
            }
            append(listOf(ref, "Total", totals.worked, totals.paused, range.start, range.endExclusive.minusDays(1),
                asOf.withNano(0), totals.state.label, if (useHistory) "Saved rates (missing ${saved?.missingSeconds} seconds)" else hourly?.setScale(2)?.toPlainString().orEmpty(),
                wages?.toPlainString().orEmpty(), commission.estimated.toPlainString(), commission.missing,
                combined?.toPlainString().orEmpty()).joinToString(","))
            append("\r\n")
        }
        return Timesheet(totals, wages, commission, combined, csv)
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
