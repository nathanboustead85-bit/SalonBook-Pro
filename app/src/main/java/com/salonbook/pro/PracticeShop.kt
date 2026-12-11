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

    data class Product(val id: String, val name: String, val price: BigDecimal, val stock: Int, val threshold: Int,
                       val cost: BigDecimal? = null, val category: String = "", val barcode: String = "") {
        init {
            require(id.isNotBlank() && name.isNotBlank() && name.length <= 100 && name.none { it.isISOControl() })
            require(price.signum() > 0 && price.scale() == 2 && price <= BigDecimal("999999.99"))
            require(validCost(cost))
            require(category.length <= 60 && category.none { it.isISOControl() })
            require(barcode.isEmpty() || barcode.matches(Regex("[0-9]{6,18}")))
            require(stock in 0..999999 && threshold in 0..999999)
        }
        val low get() = stock <= threshold
    }

    data class Return(val day: LocalDate, val units: Int, val restock: Boolean)

    data class Sale(val id: String, val date: LocalDate, val productId: String, val name: String,
                    val price: BigDecimal, val quantity: Int, val byCard: Boolean,
                    val orderId: String = id, val returns: List<Return> = emptyList(),
                    val cost: BigDecimal? = null) {
        val remaining = quantity - returns.sumOf { it.units.toLong() }
        val total = price.multiply(quantity.toBigDecimal())
        init {
            require(validCost(cost))
            require(orderId.isNotBlank() && remaining >= 0)
            require(returns.all { it.units > 0 && it.day >= date })
            require(returns.zipWithNext().all { (a, b) -> a.day <= b.day })
            require(id.isNotBlank() && name.isNotBlank() && quantity in 1..999999)
            require(price.signum() > 0 && price.scale() == 2 && total <= BigDecimal("999999999.99"))
        }
        fun receipt(): PracticeLedger.Receipt {
            val zero = BigDecimal("0.00")
            return PracticeLedger.Receipt("shop:$id", RETAIL, date,
                if (byCard) zero else total, if (byCard) total else zero, returns.map {
                    val amount = price.multiply(it.units.toBigDecimal())
                    PracticeLedger.Refund(it.day, if (byCard) zero else amount, if (byCard) amount else zero)
                })
        }
    }

    data class Profit(val netSales: BigDecimal, val costOfSales: BigDecimal?, val missingLines: Int) {
        val gross = costOfSales?.let { netSales - it }
        val margin = if (gross != null && netSales.signum() > 0)
            gross.movePointRight(2).divide(netSales, 2, java.math.RoundingMode.HALF_UP) else null
    }

    enum class Reason(val label: String) {
        OPENING("Opening stock"), COUNT("Stock count"), DELIVERY("Delivery"), LOSS("Damage or loss"),
        SALE("Sale"), RETURN("Restocked return")
    }

    data class Movement(val productId: String, val name: String, val day: LocalDate,
                        val before: Int, val after: Int, val reason: Reason, val order: String = "") {
        init {
            require(name.isNotBlank() && before in 0..999999 && after in 0..999999)
            require(order.isNotEmpty() == (reason == Reason.SALE || reason == Reason.RETURN))
            require(when (reason) {
                Reason.OPENING -> before == 0
                Reason.COUNT -> before != after
                Reason.DELIVERY, Reason.RETURN -> after > before
                Reason.SALE, Reason.LOSS -> after < before
            })
        }
    }

    data class Valuation(val units: Long, val retail: BigDecimal, val knownCost: BigDecimal,
                         val missingUnits: Long) {
        val totalCost = knownCost.takeIf { missingUnits == 0L }
    }

    data class State(val products: List<Product>, val sales: List<Sale>, val movements: List<Movement> = emptyList()) {
        fun valuation() = Valuation(products.sumOf { it.stock.toLong() },
            products.sumOf { it.price.multiply(it.stock.toBigDecimal()) },
            products.sumOf { it.cost?.multiply(it.stock.toBigDecimal()) ?: BigDecimal.ZERO },
            products.filter { it.cost == null }.sumOf { it.stock.toLong() })

        init {
            val last = mutableMapOf<String, Int>()
            movements.forEach { event ->
                val prior = last.put(event.productId, event.after)
                require(prior == null || (event.reason != Reason.OPENING && prior == event.before))
            }
            val balances = products.associate { it.id to it.stock }
            require(last.all { (id, quantity) -> balances[id] == quantity })
        }

        init {
            val codes = products.map { it.barcode }.filter { it.isNotEmpty() }
            require(codes.size == codes.distinct().size)
            val ids = products.map { it.id }.toSet()
            require(ids.size == products.size && products.map { it.name.trim().lowercase(Locale.ROOT) }.distinct().size == products.size)
            require(sales.all { it.productId in ids } && sales.map { it.id }.distinct().size == sales.size)
            sales.groupBy { it.orderId }.values.forEach { lines ->
                require(lines.all { it.date == lines.first().date && it.byCard == lines.first().byCard })
                require(lines.map { it.productId }.distinct().size == lines.size)
                require(lines.sumOf { it.total } <= BigDecimal("999999999.99"))
            }
        }

        fun search(query: String): List<Product> {
            val term = query.trim()
            val exact = products.firstOrNull { term.isNotEmpty() && it.barcode == term }
            if (exact != null) return listOf(exact)
            return products.filter { it.name.contains(term, true) || it.category.contains(term, true) ||
                it.barcode.contains(term) }.sortedBy { it.name.lowercase(Locale.ROOT) }
        }

        fun profit(range: DiaryReporting.Window): Profit {
            fun inside(date: LocalDate) = date >= range.start && date < range.endExclusive
            var net = BigDecimal("0.00")
            var costs = BigDecimal("0.00")
            var missing = 0
            for (line in sales) {
                val sold = if (inside(line.date)) line.quantity else 0
                val refunds = line.returns.filter { inside(it.day) }
                net += line.price.multiply((sold - refunds.sumOf { it.units }).toBigDecimal())
                val charged = sold - refunds.filter { it.restock }.sumOf { it.units }
                if (charged == 0) continue
                if (line.cost == null) missing++ else costs += line.cost.multiply(charged.toBigDecimal())
            }
            return Profit(net, costs.takeIf { missing == 0 }, missing)
        }

        fun receipts() = sales.groupBy { it.orderId }.map { (id, lines) ->
            val parts = lines.map { it.receipt() }
            PracticeLedger.Receipt("shop:$id", RETAIL, lines.first().date,
                parts.sumOf { it.cash }, parts.sumOf { it.card },
                parts.flatMap { it.refunds }.sortedBy { it.date })
        }
    }

    companion object {
        const val RETAIL = "boustio:practice:retail"
        private fun validCost(n: BigDecimal?) = n == null ||
            (n.signum() >= 0 && n.scale() == 2 && n <= BigDecimal("999999.99"))
    }

    fun read(): State {
        if (Files.notExists(file.toPath())) return State(emptyList(), emptyList())
        val root = JSONObject(file.readText())
        val products = root.getJSONArray("products")
        val sales = root.getJSONArray("sales")
        val log = if (root.has("movements")) root.getJSONArray("movements") else JSONArray()
        val movements = List(log.length()) { index ->
            with(log.getJSONObject(index)) {
                Movement(get("product") as String, get("name") as String, LocalDate.parse(get("day") as String),
                    get("before") as Int, get("after") as Int, Reason.valueOf(get("reason") as String), get("order") as String)
            }
        }
        fun JSONObject.amount() = requireNotNull(DiaryReporting.tillAmount(get("price") as String))
        fun JSONObject.unitCost() = if (has("cost"))
            requireNotNull(DiaryReporting.tillAmount(get("cost") as String)) else null
        return State(List(products.length()) { i ->
            with(products.getJSONObject(i)) {
                Product(get("id") as String, get("name") as String, amount(), get("stock") as Int, get("threshold") as Int,
                    unitCost(), optString("category"), optString("barcode"))
            }
        }, List(sales.length()) { i ->
            with(sales.getJSONObject(i)) {
                val events = if (has("returns")) getJSONArray("returns") else JSONArray()
                val returns = List(events.length()) { j ->
                    val event = events.getJSONObject(j)
                    Return(LocalDate.parse(event.get("day") as String), event.get("units") as Int, event.get("restock") as Boolean)
                }
                Sale(get("id") as String, LocalDate.parse(get("day") as String), get("product") as String,
                    get("name") as String, amount(), get("quantity") as Int, get("card") as Boolean,
                    if (has("order")) get("order") as String else get("id") as String, returns, unitCost())
            }
        }, movements)
    }

    fun update(previous: Product?, product: Product, reason: Reason = Reason.COUNT) = synchronized(PracticeShop::class.java) {
        val state = read()
        require(previous == null || (previous in state.products && previous.id == product.id))
        require(reason == Reason.COUNT || reason == Reason.DELIVERY || reason == Reason.LOSS)
        val log = if (previous?.stock == product.stock) state.movements else state.movements +
            Movement(product.id, product.name, LocalDate.now(), previous?.stock ?: 0, product.stock,
                if (previous == null) Reason.OPENING else reason)
        write(state.copy(products = if (previous == null) state.products + product
            else state.products.map { if (it == previous) product else it }, movements = log))
    }

    fun sell(product: Product, quantity: Int, byCard: Boolean, date: LocalDate = LocalDate.now()) =
        checkout(mapOf(product to quantity), byCard, date)

    fun checkout(basket: Map<Product, Int>, byCard: Boolean, date: LocalDate = LocalDate.now()) =
        synchronized(PracticeShop::class.java) {
            val state = read()
            require(basket.isNotEmpty())
            val order = UUID.randomUUID().toString()
            val lines = basket.map { (product, count) ->
                require(product in state.products && count in 1..product.stock)
                Sale(UUID.randomUUID().toString(), date, product.id, product.name, product.price, count, byCard, order, cost = product.cost)
            }
            val products = state.products.map { it.copy(stock = it.stock - (basket[it] ?: 0)) }
            val changes = basket.map { (product, count) ->
                Movement(product.id, product.name, date, product.stock, product.stock - count, Reason.SALE, order)
            }
            write(State(products, state.sales + lines, state.movements + changes))
        }

    fun refund(line: Sale, units: Int, restock: Boolean, day: LocalDate = LocalDate.now()) =
        synchronized(PracticeShop::class.java) {
            val state = read()
            require(line in state.sales && units > 0 && units <= line.remaining)
            val updated = line.copy(returns = line.returns + Return(day, units, restock))
            val products = state.products.map {
                if (restock && it.id == line.productId) it.copy(stock = it.stock + units) else it
            }
            val current = state.products.single { it.id == line.productId }
            val log = if (!restock) state.movements else state.movements + Movement(current.id,
                current.name, day, current.stock, current.stock + units, Reason.RETURN, line.orderId)
            write(State(products, state.sales.map { if (it == line) updated else it }, log))
        }

    private fun write(state: State) {
        val products = JSONArray()
        state.products.forEach { p ->
            products.put(JSONObject().put("id", p.id).put("name", p.name).put("price", p.price.toPlainString())
                .put("cost", p.cost?.toPlainString()).put("category", p.category).put("barcode", p.barcode)
                .put("stock", p.stock).put("threshold", p.threshold))
        }
        val sales = JSONArray()
        state.sales.forEach { s ->
            val events = JSONArray()
            s.returns.forEach {
                events.put(JSONObject().put("day", it.day.toString()).put("units", it.units).put("restock", it.restock))
            }
            sales.put(JSONObject().put("cost", s.cost?.toPlainString()).put("order", s.orderId).put("returns", events).put("id", s.id).put("day", s.date.toString()).put("product", s.productId)
                .put("name", s.name).put("price", s.price.toPlainString()).put("quantity", s.quantity).put("card", s.byCard))
        }
        val log = JSONArray()
        state.movements.forEach { event ->
            log.put(JSONObject().put("product", event.productId).put("name", event.name)
                .put("day", event.day.toString()).put("before", event.before).put("after", event.after)
                .put("reason", event.reason.name).put("order", event.order))
        }
        val json = JSONObject().put("products", products).put("sales", sales).put("movements", log)
        val temp = File.createTempFile("shop-", ".tmp", file.parentFile)
        try {
            temp.outputStream().use { it.write(json.toString().toByteArray()); it.fd.sync() }
            Files.move(temp.toPath(), file.toPath(), StandardCopyOption.ATOMIC_MOVE)
        } finally {
            temp.delete()
        }
    }
}
