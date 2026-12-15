package com.salonbook.pro

import org.json.JSONObject

// Owner estimates only. The server snapshots the actual terms when booking.
internal class OwnerDepositPolicy private constructor(
    val slug: String, val version: Long, val percent: Int,
    private val services: Set<String>, private val rules: Map<String,Rule>
) {
    private data class Rule(val fixed: Boolean, val value: Int)

    fun estimatePence(service: String, total: Int, returning: Boolean?): Int? {
        if (service !in services || total !in 1..99999999) return null
        val customer = when (returning) {
            true -> "returning"
            false -> "new"
            null -> null
        }
        val rule = rules["service:"+service] ?: when {
            customer != null -> rules[customer]
            "new" in rules || "returning" in rules -> return null
            else -> null
        } ?: rules["default"]
        if (rule?.fixed == true) return minOf(total,rule.value)
        return ((total.toLong() * (rule?.value ?: percent) + 50) / 100).toInt()
    }

    companion object {
        private val serviceId = Regex("[A-Za-z0-9_-]{1,128}")
        fun parse(slug: String, data: JSONObject): OwnerDepositPolicy {
            check(data.get("slug")==slug && data.get("synthetic")==true)
            val percent = data.get("percent") as Int
            val raw = data.get("version")
            check(raw is Int || raw is Long)
            val version = (raw as Number).toLong()
            check(percent in 0..100 && version in 0L..9007199254740991L)
            val services = mutableSetOf<String>()
            val active = data.getJSONArray("services")
            check(active.length() <= 100)
            repeat(active.length()) {
                val id = active.getJSONObject(it).get("id") as String
                check(serviceId.matches(id) && services.add(id))
            }
            val rules = mutableMapOf<String,Rule>()
            val rows = data.getJSONArray("rules")
            check(rows.length() <= 103)
            repeat(rows.length()) {
                val row = rows.getJSONObject(it)
                val scope = row.get("scope") as String
                check(scope in setOf("default","new","returning") ||
                    (scope.startsWith("service:") && scope.removePrefix("service:") in services))
                check(row.length()==3 && scope !in rules)
                val value = row.get("value") as Int
                val mode = row.get("mode")
                check(when (mode) {
                    "fixed" -> value in 1..99999999
                    "percent" -> scope != "default" && value in 0..100
                    else -> false
                })
                rules[scope] = Rule(mode=="fixed",value)
            }
            return OwnerDepositPolicy(slug,version,percent,services,rules)
        }
    }
}

internal class OwnerDepositPreview(
    session: () -> Pair<String,String>?, online: () -> Boolean,
    private val read: (String,String) -> JSONObject = SharedBookingHttp()::ownerDeposits
) {
    private val current = SessionRead<OwnerDepositPolicy>(session,online)
    fun refresh(clear: () -> Unit, render: (OwnerDepositPolicy) -> Unit) =
        current.refresh(clear,render) { (slug,token) ->
            check(slug.matches(Regex("test-[a-f0-9]{32}")))
            OwnerDepositPolicy.parse(slug,read(slug,token))
        }
}
