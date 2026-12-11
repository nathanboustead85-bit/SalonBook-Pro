package com.salonbook.pro

import java.io.File
import java.math.BigDecimal
import java.nio.file.Files
import java.nio.file.StandardCopyOption
import java.time.LocalDate
import java.util.Locale
import java.util.UUID
import org.json.JSONArray
import org.json.JSONObject

internal class PracticeShop(directory: File) {
    private val file = File(directory, "practice-shop-v1.json")

    data class Product(val id: String, val name: String, val price: BigDecimal, val stock: Int, val threshold: Int) {
        init {
            require(id.isNotBlank() && name.isNotBlank() && name.length <= 100 && name.none { it.isISOControl() })
            require(price.signum() > 0 && price.scale() == 2 && price <= BigDecimal("999999.99"))
            require(stock in 0..999999 && threshold in 0..999999)
        }
        val low get() = stock <= threshold
    }

    data class Sale(val id: String, val date: LocalDate, val productId: String, val name: String,
                    val price: BigDecimal, val quantity: Int, val byCard: Boolean) {
        val total = price.multiply(quantity.toBigDecimal())
        init {
            require(id.isNotBlank() && name.isNotBlank() && quantity in 1..999999)
            require(price.signum() > 0 && price.scale() == 2 && total <= BigDecimal("999999999.99"))
        }
        fun receipt(): PracticeLedger.Receipt {
            val zero = BigDecimal("0.00")
            return PracticeLedger.Receipt("shop:$id", RETAIL, date,
                if (byCard) zero else total, if (byCard) total else zero)
        }
    }

    data class State(val products: List<Product>, val sales: List<Sale>) {
        init {
            val ids = products.map { it.id }.toSet()
            require(ids.size == products.size && products.map { it.name.trim().lowercase(Locale.ROOT) }.distinct().size == products.size)
            require(sales.all { it.productId in ids } && sales.map { it.id }.distinct().size == sales.size)
        }
    }

    companion object { const val RETAIL = "boustio:practice:retail" }

    fun read(): State {
        if (Files.notExists(file.toPath())) return State(emptyList(), emptyList())
        val root = JSONObject(file.readText())
        val products = root.getJSONArray("products")
        val sales = root.getJSONArray("sales")
        fun JSONObject.amount() = requireNotNull(DiaryReporting.tillAmount(get("price") as String))
        return State(List(products.length()) { i ->
            with(products.getJSONObject(i)) {
                Product(get("id") as String, get("name") as String, amount(), get("stock") as Int, get("threshold") as Int)
            }
        }, List(sales.length()) { i ->
            with(sales.getJSONObject(i)) {
                Sale(get("id") as String, LocalDate.parse(get("day") as String), get("product") as String,
                    get("name") as String, amount(), get("quantity") as Int, get("card") as Boolean)
            }
        })
    }

    fun update(previous: Product?, product: Product) = synchronized(PracticeShop::class.java) {
        val state = read()
        require(previous == null || (previous in state.products && previous.id == product.id))
        write(state.copy(products = if (previous == null) state.products + product
            else state.products.map { if (it == previous) product else it }))
    }

    fun sell(product: Product, quantity: Int, byCard: Boolean, date: LocalDate = LocalDate.now()) =
        synchronized(PracticeShop::class.java) {
            val state = read()
            require(product in state.products && quantity in 1..product.stock)
            val sale = Sale(UUID.randomUUID().toString(), date, product.id, product.name, product.price, quantity, byCard)
            val products = state.products.map { if (it == product) it.copy(stock = it.stock - quantity) else it }
            write(State(products, state.sales + sale))
        }

    private fun write(state: State) {
        val products = JSONArray()
        state.products.forEach { p ->
            products.put(JSONObject().put("id", p.id).put("name", p.name).put("price", p.price.toPlainString())
                .put("stock", p.stock).put("threshold", p.threshold))
        }
        val sales = JSONArray()
        state.sales.forEach { s ->
            sales.put(JSONObject().put("id", s.id).put("day", s.date.toString()).put("product", s.productId)
                .put("name", s.name).put("price", s.price.toPlainString()).put("quantity", s.quantity).put("card", s.byCard))
        }
        val json = JSONObject().put("products", products).put("sales", sales)
        val temp = File.createTempFile("shop-", ".tmp", file.parentFile)
        try {
            temp.outputStream().use { it.write(json.toString().toByteArray()); it.fd.sync() }
            Files.move(temp.toPath(), file.toPath(), StandardCopyOption.ATOMIC_MOVE)
        } finally {
            temp.delete()
        }
    }
}
