package com.salonbook.pro

import java.time.LocalDate
import org.json.JSONObject

internal data class ReviewPopulation(val total:Int,val count:Int)

// Fee checks are drawn from matched visits, including those flagged for review.
internal data class OwnerReconciliation(
    val slug:String, val from:String, val to:String,
    val bookings:ReviewPopulation, val orders:ReviewPopulation, val fees:ReviewPopulation,
    val bookingReasons:Map<String,Int>, val orderReasons:Map<String,Int>
) {
    companion object {
        private val common = setOf("missing","stale","invalid")
        private val bookingTypes = common + setOf("cancelled","flagged")
        private val orderTypes = common + setOf("refund_pending","amount_mismatch","intent_mismatch",
            "fulfilled_without_payment","awaiting_binding")

        private fun JSONObject.population(key:String): ReviewPopulation {
            val row = getJSONObject(key)
            check(row.length()==3)
            val total = row.get("total") as Int
            val count = row.get("count") as Int
            check(total in 0..500 && count in 0..total)
            val percent = row.get("percent")
            if (total==0) check(percent===JSONObject.NULL)
            else {
                val tenths = (2000*count+total)/(2*total)
                check(percent is Number && percent.toString().toBigDecimal().compareTo(
                    java.math.BigDecimal.valueOf(tenths.toLong(),1))==0)
            }
            return ReviewPopulation(total,count)
        }
        private fun JSONObject.reasons(key:String, allowed:Set<String>, count:Int): Map<String,Int> {
            val row = getJSONObject(key)
            check(row.length()<=allowed.size)
            val reasons = mutableMapOf<String,Int>()
            for (name in row.keys()) {
                val n = row.get(name) as Int
                check(name in allowed && n in 1..count)
                reasons[name] = n
            }
            check(reasons.values.sum()==count)
            return reasons.toMap()
        }
        fun parse(slug:String,from:String,to:String,data:JSONObject): OwnerReconciliation {
            check(data.length()==8 && data.get("slug")==slug && data.get("synthetic")==true && data.get("verified")==false)
            check(data.get("from")==from && data.get("to")==to)
            val groups = data.getJSONObject("groups")
            check(groups.length()==3)
            val bookings = groups.population("bookings")
            val orders = groups.population("orders")
            val fees = groups.population("fees")
            val visits = data.reasons("bookingReasons",bookingTypes,bookings.count)
            val shop = data.reasons("orderReasons",orderTypes,orders.count)
            check(fees.total==bookings.total-common.sumOf { visits[it] ?: 0 })
            return OwnerReconciliation(slug,from,to,bookings,orders,fees,visits,shop)
        }
    }
}

internal class OwnerReconciliationPreview(
    session: () -> Pair<String,String>?, online: () -> Boolean,
    private val read: (String,String,String,String) -> JSONObject = SharedBookingHttp()::reconciliationSummary
) {
    private val current = SessionRead<OwnerReconciliation>(session,online)
    fun refresh(from:LocalDate?,to:LocalDate?,clear:()->Unit,render:(OwnerReconciliation)->Unit) =
        current.refresh(clear,render) { (slug,token) ->
            check(slug.matches(Regex("test-[a-f0-9]{32}")))
            check(from==null || to==null || from<=to)
            check(listOfNotNull(from,to).all { it.year in 1..9999 })
            val start = from?.toString().orEmpty()
            val end = to?.toString().orEmpty()
            OwnerReconciliation.parse(slug,start,end,read(slug,token,start,end))
        }
}
