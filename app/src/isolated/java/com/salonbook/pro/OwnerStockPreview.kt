package com.salonbook.pro

import org.json.JSONObject

// Isolated owner projection. Never pass the full shop response to a view.
internal data class StockItem(
    val id: String, val name: String, val pricePence: Int, val salePence: Int?,
    val available: Int, val reserved: Int, val visible: Boolean, val threshold: Int
) {
    val sellingPence get() = salePence ?: pricePence
}

internal data class OwnerStock(val slug: String, val revision: Int, val listed: Boolean, val items: List<StockItem>) {
    val lowStock get() = items.filter { it.available <= it.threshold }.sortedBy { it.available }
}

internal class OwnerStockPreview(
    session: () -> Pair<String,String>?,
    online: () -> Boolean,
    private val read: (String,String) -> JSONObject = SharedBookingHttp()::ownerShop
) {
    private val current = SessionRead<OwnerStock>(session,online)
    private val identifier = Regex("[a-z0-9-]{1,40}")

    fun refresh(clear: () -> Unit, render: (OwnerStock) -> Unit) =
        current.refresh(clear,render) { (slug,token) ->
            check(slug.matches(Regex("test-[a-f0-9]{32}")))
            val data = read(slug,token)
            check(data.get("slug")==slug && data.get("owner")==true)
            check(data.get("synthetic")==true && data.get("acceptingOrders")==false)
            val revision = data.get("revision") as Int
            check(revision >= 0)
            // An empty map confirms no reservations. An omitted map tells us nothing.
            val held = data.getJSONObject("reserved")
            val products = data.getJSONArray("products")
            check(products.length() <= 200)
            val ids = mutableSetOf<String>()
            val items = List(products.length()) { index ->
                val product = products.getJSONObject(index)
                val id = product.get("id") as String
                val name = product.get("name") as String
                check(identifier.matches(id) && ids.add(id))
                check(name.isNotBlank() && name.length <= 70 && name.none { it.isISOControl() })
                val price = product.get("price") as Int
                check(price in 1..99999999)
                val sale = if (product.has("salePrice")) product.get("salePrice") as Int else null
                check(sale == null || sale in 1 until price)
                val available = product.get("stock") as Int
                val reserved = if (held.has(id)) (held.get(id) as Int).also { check(it > 0) } else 0
                check(available in 0..9999 && reserved in 0..(9999-available))
                val threshold = product.get("threshold") as Int
                check(threshold in 0..9999)
                StockItem(id,name,price,sale,available,reserved,product.get("visible") as Boolean,threshold)
            }
            check(held.keys().asSequence().all { it in ids })
            OwnerStock(slug,revision,data.get("listed") as Boolean,items)
        }
}
