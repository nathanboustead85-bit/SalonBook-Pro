package com.salonbook.pro

import java.time.LocalDate
import java.time.temporal.ChronoUnit
import org.json.JSONObject

// Amounts in pence. Percentage fields are advisory and never drive the comparison.
internal data class ExpensePair(val amount: Long, val prior: Long) {
    val change get() = amount - prior
}

internal data class ExpenseInterval(val from: LocalDate, val to: LocalDate, val totals: ExpensePair)

internal data class OwnerExpenses(
    val slug: String, val from: LocalDate, val to: LocalDate, val totals: ExpensePair,
    val categories: Map<String,ExpensePair>, val trend: List<ExpenseInterval>
) {
    companion object {
        private val allowed = setOf("Rent","Utilities","Payroll","Marketing","Software","Fees","Other")
        private fun JSONObject.integer(key:String): Long {
            val n = get(key)
            check(n is Int || n is Long)
            return (n as Number).toLong()
        }
        private const val MAX_PENCE = 99999999L
        private const val MAX_RECORDS = 500L
        private fun minimumRecords(pence:Long) = (pence+MAX_PENCE-1)/MAX_PENCE

        private fun JSONObject.pair(): ExpensePair {
            val result = ExpensePair(integer("amount"),integer("prior"))
            val range = 0L..(MAX_RECORDS*MAX_PENCE)
            check(result.amount in range && result.prior in range && result.amount+result.prior in range)
            return result
        }
        private fun JSONObject.dates(start:LocalDate,end:LocalDate,days:Long) {
            check(get("from")==start.toString() && get("to")==end.toString())
            check(get("priorFrom")==start.minusDays(days).toString() && get("priorTo")==end.minusDays(days).toString())
        }
        fun comparisonDays(from:LocalDate,to:LocalDate):Long {
            check(from<=to && from.year>=1 && to.year<=9999)
            val days=ChronoUnit.DAYS.between(from,to)+1
            check(from.minusDays(days).year>=1)
            return days
        }
        fun parse(slug:String,from:LocalDate,to:LocalDate,data:JSONObject): OwnerExpenses {
            check(data.get("slug")==slug && data.get("currency")=="GBP" &&
                data.get("synthetic")==true && data.get("verified")==false)
            val days = comparisonDays(from,to)
            data.dates(from,to,days)
            val totals = data.pair()
            fun reconcile(rows:Collection<ExpensePair>) {
                check(rows.sumOf { it.amount }==totals.amount && rows.sumOf { it.prior }==totals.prior)
            }
            val categories = mutableMapOf<String,ExpensePair>()
            val groups = data.getJSONArray("categories")
            check(groups.length()<=allowed.size)
            var records = 0L
            repeat(groups.length()) {
                val row = groups.getJSONObject(it)
                val name = row.get("category") as String
                val pair = row.pair()
                val count = row.integer("count")
                check(name in allowed && name !in categories && pair.change==row.integer("change"))
                check(count in 0L..MAX_RECORDS && pair.amount in count..(count*MAX_PENCE))
                check(pair.amount>0 || pair.prior>0)
                records += count
                categories[name] = pair
            }
            reconcile(categories.values)
            val trend = mutableListOf<ExpenseInterval>()
            val intervals = data.getJSONArray("trend")
            val step = (days+7)/8
            check(intervals.length().toLong()==(days+step-1)/step)
            repeat(intervals.length()) {
                val row = intervals.getJSONObject(it)
                val start = from.plusDays(it*step)
                val end = minOf(to,start.plusDays(step-1))
                row.dates(start,end,days)
                val pair = row.pair()
                check(row.integer("difference")==pair.change)
                trend.add(ExpenseInterval(start,end,pair))
            }
            reconcile(trend.map { it.totals })
            // Each expense belongs to one category and one date interval.
            // Both views describe the same rows, so use the larger lower bound.
            check(trend.sumOf { minimumRecords(it.totals.amount) } <= records)
            val priorMinimum = maxOf(categories.values.sumOf { minimumRecords(it.prior) },
                trend.sumOf { minimumRecords(it.totals.prior) })
            check(records + priorMinimum <= MAX_RECORDS)
            return OwnerExpenses(slug,from,to,totals,categories.toMap(),trend.toList())
        }
    }
}

internal class OwnerExpensePreview(
    session: () -> Pair<String,String>?, online: () -> Boolean,
    private val read: (String,String,String,String) -> JSONObject = SharedBookingHttp()::expenseSummary
) {
    private val current = SessionRead<OwnerExpenses>(session,online)
    fun refresh(from: LocalDate,to: LocalDate,clear: () -> Unit,render: (OwnerExpenses) -> Unit) =
        current.refresh(clear,render) { (slug,token) ->
            check(slug.matches(Regex("test-[a-f0-9]{32}")))
            OwnerExpenses.comparisonDays(from,to)
            OwnerExpenses.parse(slug,from,to,read(slug,token,from.toString(),to.toString()))
        }
}
