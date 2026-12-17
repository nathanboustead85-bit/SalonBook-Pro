package com.salonbook.pro

import org.json.JSONObject

// Manual records only. No provider settlement, customer details or source IDs in the result.
internal data class OwnerManualTotals(
    val slug: String, val appointments: Long, val shop: Long,
    val byMethod: Map<String,Long>, val activeCount: Int, val voidCount: Int
) {
    val total get() = appointments + shop
    companion object {
        private val methods = setOf("existing","stripe","square","sumup","paypal","worldpay","other","cash","bank")
        private val sourceId = Regex("[a-f0-9]{64}")
        private fun JSONObject.integer(key: String): Long {
            val n = get(key)
            check(n is Int || n is Long)
            return (n as Number).toLong()
        }
        fun parse(slug: String, data: JSONObject): OwnerManualTotals {
            check(data.get("slug")==slug && data.get("synthetic")==true && data.get("verified")==false)
            check(data.get("owner")==true && data.get("write")==true && data.get("currency")=="GBP")
            val rows = data.getJSONArray("rows")
            check(rows.length() <= 500)
            val seen = mutableSetOf<String>()
            val groups = mutableMapOf("appointment" to 0L,"shop" to 0L)
            val sums = mutableMapOf<String,Long>()
            var active = 0
            repeat(rows.length()) {
                val row = rows.getJSONObject(it)
                val source = row.get("source") as String
                val method = row.get("method") as String
                val kind = row.get("kind") as String
                val amount = row.integer("amount")
                check(sourceId.matches(source) && seen.add(source))
                check(kind in groups && method in methods && amount in 1..99999999L)
                check(row.integer("version") in 1..9007199254740991L)
                if (row.get("active") as Boolean) {
                    check(!row.has("reason"))
                    active++
                    sums[method] = (sums[method] ?: 0L) + amount
                    groups[kind] = groups.getValue(kind) + amount
                } else {
                    check(row.get("reason") in setOf("wrong_amount","wrong_method","wrong_sale","duplicate"))
                }
            }
            fun reconcile(key: String, expected: Map<String,Long>) {
                val totals = data.getJSONObject(key)
                check(totals.length()==expected.size)
                for ((name,value) in expected) check(totals.integer(name)==value)
            }
            reconcile("byMethod",sums)
            reconcile("byKind",groups)
            check(data.integer("total")==groups.values.sum())
            return OwnerManualTotals(slug,groups.getValue("appointment"),groups.getValue("shop"),
                sums.toMap(),active,rows.length()-active)
        }
    }
}

internal class OwnerReceiptPreview(
    session: () -> Pair<String,String>?, online: () -> Boolean,
    private val read: (String,String) -> JSONObject = SharedBookingHttp()::manualRecords
) {
    private val current = SessionRead<OwnerManualTotals>(session,online)
    fun refresh(clear: () -> Unit, render: (OwnerManualTotals) -> Unit) =
        current.refresh(clear,render) { (slug,token) ->
            check(slug.matches(Regex("test-[a-f0-9]{32}")))
            OwnerManualTotals.parse(slug,read(slug,token))
        }
}
