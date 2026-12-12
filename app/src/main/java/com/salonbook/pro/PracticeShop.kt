package com.salonbook.pro

import java.io.File
import java.math.BigDecimal
import java.nio.file.Files
import java.nio.file.StandardCopyOption
import java.time.LocalDate
import java.time.YearMonth
import java.util.Locale
import java.util.UUID
import org.json.JSONArray
import org.json.JSONObject

internal class PracticeShop(directory: File) {
    private val file = File(directory, "practice-shop-v1.json")

    data class Product(val id: String, val name: String, val price: BigDecimal, val stock: Int, val threshold: Int,
                       val cost: BigDecimal? = null, val category: String = "", val barcode: String = "",
                       val description: String = "", val offer: BigDecimal? = null,
                       val visible: Boolean = true, val photo: String = "") {
        val sellingPrice get() = offer ?: price
        init {
            require(description.length <= 500 && description.none { it.isISOControl() && it != '\n' })
            require(offer == null || (offer.scale() == 2 && offer.signum() > 0 && offer < price))
            require(photo.isEmpty() || photo.matches(Regex("[0-9a-f]{32}")))
        }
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
                    val cost: BigDecimal? = null, val customerId: String? = null,
                    val regularPrice: BigDecimal? = null) {
        init { require(validRegularPrice(regularPrice, price)) }
        val remaining = quantity - returns.sumOf { it.units.toLong() }
        val total = price.multiply(quantity.toBigDecimal())
        init {
            require(validCost(cost))
            require(orderId.isNotBlank() && remaining >= 0)
            require(customerId == null || customerId.isNotBlank())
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
        PURCHASE("Order delivery"), SALE("Sale"), RETURN("Restocked return")
    }

    data class Movement(val productId: String, val name: String, val day: LocalDate,
                        val before: Int, val after: Int, val reason: Reason, val order: String = "") {
        init {
            require(name.isNotBlank() && before in 0..999999 && after in 0..999999)
            require(order.isNotEmpty() == (reason == Reason.PURCHASE || reason == Reason.SALE || reason == Reason.RETURN))
            require(when (reason) {
                Reason.OPENING -> before == 0
                Reason.COUNT -> before != after
                Reason.PURCHASE, Reason.DELIVERY, Reason.RETURN -> after > before
                Reason.SALE, Reason.LOSS -> after < before
            })
        }
    }

    data class Valuation(val units: Long, val retail: BigDecimal, val knownCost: BigDecimal,
                         val missingUnits: Long) {
        val totalCost = knownCost.takeIf { missingUnits == 0L }
    }

    data class Supplier(val id: String, val name: String, val contact: String) {
        init {
            require(id.isNotBlank() && name.isNotBlank() && name.length <= 100 && contact.length <= 160)
            require((name + contact).none { it.isISOControl() })
        }
    }

    data class Payment(val day: LocalDate, val amount: BigDecimal) {
        init { require(amount.signum() > 0 && amount.scale() == 2 && amount <= BigDecimal("999999999.99")) }
    }

    data class Invoice(val supplierId: String, val number: String, val issued: LocalDate,
                       val due: LocalDate, val amount: BigDecimal, val order: String = "",
                       val payments: List<Payment> = emptyList()) {
        val paid = payments.fold(BigDecimal("0.00")) { total, payment -> total + payment.amount }
        val balance = amount - paid
        init {
            require(number.isNotBlank() && number == number.trim() && number.length <= 80 && number.none { it.isISOControl() })
            require(due >= issued && amount.scale() == 2 && amount.signum() > 0 && amount <= BigDecimal("999999999.99"))
            require(balance.signum() >= 0 && payments.all { it.day >= issued })
        }
        fun paidThrough(day: LocalDate) = payments.filter { it.day <= day }.fold(BigDecimal("0.00")) { n, p -> n + p.amount }
        fun balanceThrough(day: LocalDate) = amount - paidThrough(day)
        fun status(today: LocalDate) = when {
            issued > today -> "Not issued"
            balanceThrough(today).signum() == 0 -> "Paid"
            due < today -> "Overdue"
            due == today -> "Due today"
            paidThrough(today).signum() > 0 -> "Part paid"
            else -> "Unpaid"
        }
    }

    data class Purchase(val id: String, val day: LocalDate, val supplierId: String, val productId: String,
                        val units: Int, val received: Int = 0, val cancelled: Boolean = false,
                        val reference: String = id, val unitCost: BigDecimal? = null) {
        val outstanding = if (cancelled) 0 else units - received
        init {
            require(id.isNotBlank() && units in 1..999999 && received in 0..units)
            require(!cancelled || received < units)
            require(reference.isNotBlank() && validCost(unitCost))
        }
    }

    data class PurchaseGroup(val lines: List<Purchase>) {
        init {
            require(lines.isNotEmpty())
            val first = lines.first()
            require(lines.all { it.reference == first.reference && it.supplierId == first.supplierId && it.day == first.day })
            require(lines.distinctBy { it.productId }.size == lines.size)
        }

        val outstanding = lines.sumOf { it.outstanding.toLong() }
        private fun cost(quantity: (Purchase) -> Int): BigDecimal? {
            var total = BigDecimal("0.00")
            for (line in lines) {
                val count = quantity(line)
                if (count > 0) total += (line.unitCost ?: return null).multiply(count.toBigDecimal())
            }
            return total
        }
        val orderedCost = cost { it.units }
        val receivedCost = cost { it.received }
        val outstandingCost = cost { it.outstanding }
    }

    enum class Category(val label: String) {
        RENT("Rent"), UTILITIES("Utilities"), PAYROLL("Payroll"), INSURANCE("Insurance"),
        SOFTWARE("Software"), MARKETING("Marketing"), SUPPLIES("Service supplies"), OTHER("Other")
    }

    data class Expense(val id: String, val label: String, val category: Category, val start: LocalDate,
                       val amount: BigDecimal, val monthly: Boolean, val end: YearMonth? = null,
                       val paid: Map<YearMonth, LocalDate> = emptyMap()) {
        fun due(month: YearMonth): LocalDate? {
            if (month < YearMonth.from(start) || (!monthly && month != YearMonth.from(start)) ||
                (end != null && month >= end)) return null
            return month.atDay(minOf(start.dayOfMonth, month.lengthOfMonth()))
        }

        init {
            require(id.isNotBlank() && label.isNotBlank() && label.length <= 80 && label.none { it.isISOControl() })
            require(amount.signum() > 0 && amount.scale() == 2 && amount <= BigDecimal("999999999.99"))
            require(end == null || end >= YearMonth.from(start))
            require(paid.keys.all { due(it) != null })
        }
    }

    enum class Stage { PLACED, READY, COLLECTED, CANCELLED }

    data class PickupLine(val id: String, val name: String, val price: BigDecimal, val units: Int,
                          val regularPrice: BigDecimal? = null) {
        init {
            require(validRegularPrice(regularPrice, price))
            require(id.isNotBlank() && name.isNotBlank() && units in 1..999999)
            require(price.scale() == 2 && price.signum() > 0 && price <= BigDecimal("999999.99"))
        }
    }

    data class Pickup(val id: String, val day: LocalDate, val lines: List<PickupLine>, val stage: Stage) {
        init {
            require(id.isNotBlank() && lines.isNotEmpty() && lines.distinctBy { it.id }.size == lines.size)
        }
        val active get() = stage == Stage.PLACED || stage == Stage.READY
        val total = lines.fold(BigDecimal("0.00")) { n, line -> n + line.price * line.units.toBigDecimal() }
        init { require(total <= BigDecimal("999999999.99")) }
    }

    data class State(val products: List<Product>, val sales: List<Sale>, val movements: List<Movement> = emptyList(),
                     val suppliers: List<Supplier> = emptyList(), val orders: List<Purchase> = emptyList(),
                     val invoices: List<Invoice> = emptyList(), val expenses: List<Expense> = emptyList(),
                     val pickups: List<Pickup> = emptyList()) {
        private val held = mutableMapOf<String, Long>()
        fun available(product: Product) = product.stock - (held[product.id] ?: 0L).toInt()
        init {
            require(pickups.distinctBy { it.id }.size == pickups.size)
            val catalogue = products.associateBy { it.id }
            val receipts = sales.groupBy { it.orderId }
            for (order in pickups) {
                val sold = receipts[order.id].orEmpty()
                if (order.stage == Stage.COLLECTED) {
                    require(sold.map { PickupLine(it.productId, it.name, it.price, it.quantity, it.regularPrice) } == order.lines)
                } else require(sold.isEmpty())
                if (order.active) for (line in order.lines) {
                    val product = requireNotNull(catalogue[line.id])
                    val total = (held[line.id] ?: 0L) + line.units
                    require(total <= product.stock)
                    held[line.id] = total
                }
            }
        }
        init { require(expenses.distinctBy { it.id }.size == expenses.size) }
        val groups = orders.groupBy { it.reference }.values.map { PurchaseGroup(it) }
        fun suggested(product: Product): Int {
            val target = minOf(999999, product.threshold + 1)
            return (target - product.stock - outstanding(product)).coerceAtLeast(0L).toInt()
        }
        fun outstanding(product: Product) = orders.filter { it.productId == product.id }.sumOf { it.outstanding.toLong() }

        init {
            val vendors = suppliers.map { it.id }.toSet()
            require(vendors.size == suppliers.size)
            val orderOwners = orders.associate { it.reference to it.supplierId }
            require(invoices.distinctBy { it.supplierId to it.number.lowercase(Locale.ROOT) }.size == invoices.size)
            invoices.forEach {
                require(it.supplierId in vendors && (it.order.isEmpty() || orderOwners[it.order] == it.supplierId))
            }
            require(suppliers.map { it.name.trim().lowercase(Locale.ROOT) }.distinct().size == suppliers.size)
            val items = products.map { it.id }.toSet()
            val purchases = orders.associateBy { it.id }
            require(purchases.size == orders.size)
            val delivered = mutableMapOf<String, Long>()
            movements.filter { it.reason == Reason.PURCHASE }.forEach { event ->
                val order = requireNotNull(purchases[event.order])
                require(order.productId == event.productId && event.day >= order.day)
                delivered[event.order] = (delivered[event.order] ?: 0L) + (event.after - event.before)
            }
            orders.forEach {
                require(it.supplierId in vendors && it.productId in items)
                require(it.received.toLong() == (delivered[it.id] ?: 0L))
            }
        }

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
                require(lines.all { it.date == lines.first().date && it.byCard == lines.first().byCard && it.customerId == lines.first().customerId })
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

        fun profit(range: DiaryReporting.Window, lines: List<Sale> = sales): Profit {
            fun inside(date: LocalDate) = date >= range.start && date < range.endExclusive
            var net = BigDecimal("0.00")
            var costs = BigDecimal("0.00")
            var missing = 0
            for (line in lines) {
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
                parts.flatMap { it.refunds }.sortedBy { it.date }, customerId = lines.first().customerId)
        }
    }

    companion object {
        const val RETAIL = "boustio:practice:retail"
        private fun validRegularPrice(value: BigDecimal?, paid: BigDecimal) =
            value == null || (value.scale() == 2 && value >= paid && value <= BigDecimal("999999.99"))

        private fun validCost(n: BigDecimal?) = n == null ||
            (n.signum() >= 0 && n.scale() == 2 && n <= BigDecimal("999999.99"))
    }

    fun read(): State {
        if (Files.notExists(file.toPath())) return State(emptyList(), emptyList())
        val root = JSONObject(file.readText())
        val bills = if (root.has("invoices")) root.getJSONArray("invoices") else JSONArray()
        fun JSONObject.pounds() = requireNotNull(DiaryReporting.tillAmount(get("amount") as String))
        val costs = if (root.has("expenses")) root.getJSONArray("expenses") else JSONArray()
        val expenses = List(costs.length()) { i ->
            val item = costs.getJSONObject(i)
            val paid = item.getJSONObject("paid")
            Expense(item.getString("id"), item.getString("label"), Category.valueOf(item.getString("category")),
                LocalDate.parse(item.getString("start")), item.pounds(), item.get("monthly") as Boolean,
                if (item.has("end")) YearMonth.parse(item.getString("end")) else null,
                paid.keys().asSequence().associate { YearMonth.parse(it) to LocalDate.parse(paid.getString(it)) })
        }
        val invoices = List(bills.length()) { i ->
            val bill = bills.getJSONObject(i)
            val entries = bill.getJSONArray("payments")
            val payments = List(entries.length()) { j ->
                val entry = entries.getJSONObject(j)
                Payment(LocalDate.parse(entry.get("day") as String), entry.pounds())
            }
            Invoice(bill.get("supplier") as String, bill.get("number") as String,
                LocalDate.parse(bill.get("issued") as String), LocalDate.parse(bill.get("due") as String),
                bill.pounds(), bill.get("order") as String, payments)
        }
        val vendors = if (root.has("suppliers")) root.getJSONArray("suppliers") else JSONArray()
        val purchases = if (root.has("orders")) root.getJSONArray("orders") else JSONArray()
        val suppliers = List(vendors.length()) { i ->
            with(vendors.getJSONObject(i)) { Supplier(get("id") as String, get("name") as String, get("contact") as String) }
        }
        val orders = List(purchases.length()) { i ->
            with(purchases.getJSONObject(i)) {
                Purchase(get("id") as String, LocalDate.parse(get("day") as String), get("supplier") as String,
                    get("product") as String, get("units") as Int, get("received") as Int, get("cancelled") as Boolean,
                    if (has("reference")) get("reference") as String else get("id") as String,
                    if (has("unitCost")) requireNotNull(DiaryReporting.tillAmount(get("unitCost") as String)) else null)
            }
        }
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
        val queue = if (root.has("pickups")) root.getJSONArray("pickups") else JSONArray()
        val pickups = List(queue.length()) { i ->
            val order = queue.getJSONObject(i)
            val lines = order.getJSONArray("lines")
            Pickup(order.getString("id"), LocalDate.parse(order.getString("day")), List(lines.length()) { j ->
                val item = lines.getJSONObject(j)
                PickupLine(item.getString("product"), item.getString("name"), item.amount(), item.get("units") as Int,
                    if (item.has("regularPrice")) BigDecimal(item.get("regularPrice") as String) else null)
            }, Stage.valueOf(order.getString("stage")))
        }
        return State(List(products.length()) { i ->
            with(products.getJSONObject(i)) {
                Product(get("id") as String, get("name") as String, amount(), get("stock") as Int, get("threshold") as Int,
                    unitCost(), optString("category"), optString("barcode"),
                    if (has("description")) get("description") as String else "",
                    if (has("offer")) BigDecimal(get("offer") as String) else null,
                    if (has("visible")) get("visible") as Boolean else true,
                    if (has("photo")) get("photo") as String else "")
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
                    if (has("order")) get("order") as String else get("id") as String, returns, unitCost(),
                    if (has("customerId")) get("customerId") as String else null,
                    if (has("regularPrice")) BigDecimal(get("regularPrice") as String) else null)
            }
        }, movements, suppliers, orders, invoices, expenses, pickups)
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

    fun photoFile(key: String): File {
        require(key.matches(Regex("[0-9a-f]{32}")))
        return File(file.parentFile, "shop-photo-$key.jpg")
    }

    // Persist the image before publishing its reference in the atomic catalogue update.
    fun saveListing(previous: Product?, product: Product, reason: Reason, jpeg: ByteArray?) =
        synchronized(PracticeShop::class.java) {
            require(product.photo.isEmpty() || product.photo == previous?.photo)
            val updated = if (jpeg == null) product else product.copy(photo = UUID.randomUUID().toString().replace("-", ""))
            val target = if (jpeg == null) null else photoFile(updated.photo)
            if (jpeg != null) {
                require(jpeg.size in 1..524288)
                require(requireNotNull(target).createNewFile())
            }
            try {
                if (target != null) target.outputStream().use { it.write(requireNotNull(jpeg)); it.fd.sync() }
                update(previous, updated, reason)
            } catch (failure: Exception) {
                target?.delete()
                throw failure
            }
            if (previous != null && previous.photo.isNotEmpty() && previous.photo != updated.photo) {
                runCatching { photoFile(previous.photo).delete() }
            }
            Unit
        }

    fun reserve(basket: Map<Product, Int>): Pickup = synchronized(PracticeShop::class.java) {
        val state = read()
        val lines = basket.map { (item, count) ->
            require(item.visible && item in state.products && count in 1..state.available(item))
            PickupLine(item.id, item.name, item.sellingPrice, count, item.price)
        }
        val order = Pickup(UUID.randomUUID().toString(), LocalDate.now(), lines, Stage.PLACED)
        write(state.copy(pickups = state.pickups + order))
        order
    }

    fun progress(order: Pickup, next: Stage, card: Boolean? = null) = synchronized(PracticeShop::class.java) {
        val state = read()
        require(order in state.pickups && order.active)
        require((next == Stage.COLLECTED) == (card != null))
        val queue = state.pickups.map { if (it == order) it.copy(stage = next) else it }
        if (next == Stage.COLLECTED) {
            require(order.stage == Stage.READY)
            val date = LocalDate.now()
            require(date >= order.day)
            val items = state.products.associateBy { it.id }
            val lines = order.lines.map {
                Sale(UUID.randomUUID().toString(), date, it.id, it.name, it.price, it.units,
                    requireNotNull(card), order.id, cost = items.getValue(it.id).cost, regularPrice = it.regularPrice)
            }
            val changes = order.lines.map {
                val item = items.getValue(it.id)
                Movement(it.id, item.name, date, item.stock, item.stock - it.units, Reason.SALE, order.id)
            }
            val remaining = changes.associate { it.productId to it.after }
            write(state.copy(pickups = queue, sales = state.sales + lines, movements = state.movements + changes,
                products = state.products.map { it.copy(stock = remaining[it.id] ?: it.stock) }))
        } else {
            require(next == Stage.CANCELLED || (next == Stage.READY && order.stage == Stage.PLACED))
            write(state.copy(pickups = queue))
        }
    }

    fun sell(product: Product, quantity: Int, byCard: Boolean, date: LocalDate = LocalDate.now(), customerId: String? = null) =
        checkout(mapOf(product to quantity), byCard, date, customerId)

    fun checkout(basket: Map<Product, Int>, byCard: Boolean, date: LocalDate = LocalDate.now(), customerId: String? = null) =
        synchronized(PracticeShop::class.java) {
            val state = read()
            require(basket.isNotEmpty())
            val order = UUID.randomUUID().toString()
            val lines = basket.map { (product, count) ->
                require(product in state.products && count in 1..state.available(product))
                Sale(UUID.randomUUID().toString(), date, product.id, product.name, product.sellingPrice, count, byCard, order, cost = product.cost, customerId = customerId, regularPrice = product.price)
            }
            val products = state.products.map { it.copy(stock = it.stock - (basket[it] ?: 0)) }
            val changes = basket.map { (product, count) ->
                Movement(product.id, product.name, date, product.stock, product.stock - count, Reason.SALE, order)
            }
            write(state.copy(products = products, sales = state.sales + lines, movements = state.movements + changes))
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
            write(state.copy(products = products, sales = state.sales.map { if (it == line) updated else it }, movements = log))
        }

    fun saveSupplier(previous: Supplier?, supplier: Supplier) = synchronized(PracticeShop::class.java) {
        val state = read()
        require(previous == null || (previous in state.suppliers && previous.id == supplier.id))
        write(state.copy(suppliers = if (previous == null) state.suppliers + supplier
            else state.suppliers.map { if (it == previous) supplier else it }))
    }

    fun order(supplier: Supplier, product: Product, units: Int) = order(supplier, mapOf(product to units))

    fun order(supplier: Supplier, quantities: Map<Product, Int>) = synchronized(PracticeShop::class.java) {
        val state = read()
        require(supplier in state.suppliers && quantities.isNotEmpty())
        val reference = UUID.randomUUID().toString()
        val day = LocalDate.now()
        val lines = quantities.map { (product, units) ->
            require(product in state.products)
            val id = if (quantities.size == 1) reference else UUID.randomUUID().toString()
            Purchase(id, day, supplier.id, product.id, units, reference = reference, unitCost = product.cost)
        }
        write(state.copy(orders = state.orders + lines))
    }

    fun receive(order: Purchase, units: Int) = synchronized(PracticeShop::class.java) {
        val state = read()
        require(order in state.orders && units in 1..order.outstanding)
        val item = state.products.single { it.id == order.productId }
        val revised = item.copy(stock = item.stock + units)
        val event = Movement(item.id, item.name, LocalDate.now(), item.stock, revised.stock, Reason.PURCHASE, order.id)
        write(state.copy(products = state.products.map { if (it == item) revised else it },
            orders = state.orders.map { if (it == order) it.copy(received = it.received + units) else it },
            movements = state.movements + event))
    }

    fun cancelBalance(order: Purchase) = synchronized(PracticeShop::class.java) {
        val state = read()
        require(order in state.orders && order.outstanding > 0)
        write(state.copy(orders = state.orders.map { if (it == order) it.copy(cancelled = true) else it }))
    }

    fun addInvoice(invoice: Invoice) = synchronized(PracticeShop::class.java) {
        val state = read()
        require(invoice.payments.isEmpty() && invoice.issued <= LocalDate.now())
        write(state.copy(invoices = state.invoices + invoice))
    }

    fun recordPayment(invoice: Invoice, payment: Payment) = synchronized(PracticeShop::class.java) {
        val state = read()
        require(invoice in state.invoices && payment.day <= LocalDate.now())
        val updated = invoice.copy(payments = invoice.payments + payment)
        write(state.copy(invoices = state.invoices.map { if (it == invoice) updated else it }))
    }

    fun addExpense(item: Expense) = synchronized(PracticeShop::class.java) {
        val state = read()
        require(item.end == null && item.paid.isEmpty())
        write(state.copy(expenses = state.expenses + item))
    }

    fun payExpense(item: Expense, month: YearMonth, day: LocalDate) {
        require(day <= LocalDate.now() && item.due(month) != null && month !in item.paid)
        replaceExpense(item, item.copy(paid = item.paid + (month to day)))
    }

    fun stopExpense(item: Expense, month: YearMonth) {
        require(item.due(month) != null && item.paid.keys.none { it >= month })
        replaceExpense(item, item.copy(end = month))
    }

    private fun replaceExpense(item: Expense, updated: Expense) = synchronized(PracticeShop::class.java) {
        val state = read()
        require(item in state.expenses)
        write(state.copy(expenses = state.expenses.map { if (it == item) updated else it }))
    }

    private fun write(state: State) {
        val costs = JSONArray()
        state.expenses.forEach { item ->
            val paid = JSONObject()
            item.paid.forEach { (month, date) -> paid.put(month.toString(), date.toString()) }
            costs.put(JSONObject().put("id", item.id).put("label", item.label).put("category", item.category.name)
                .put("start", item.start.toString()).put("amount", item.amount.toPlainString())
                .put("monthly", item.monthly).put("end", item.end?.toString()).put("paid", paid))
        }
        val bills = JSONArray()
        state.invoices.forEach { invoice ->
            val payments = JSONArray()
            invoice.payments.forEach { payment ->
                payments.put(JSONObject().put("day", payment.day.toString()).put("amount", payment.amount.toPlainString()))
            }
            bills.put(JSONObject().put("supplier", invoice.supplierId).put("number", invoice.number)
                .put("issued", invoice.issued.toString()).put("due", invoice.due.toString())
                .put("amount", invoice.amount.toPlainString()).put("order", invoice.order).put("payments", payments))
        }
        val vendors = JSONArray()
        state.suppliers.forEach {
            vendors.put(JSONObject().put("id", it.id).put("name", it.name).put("contact", it.contact))
        }
        val purchases = JSONArray()
        state.orders.forEach {
            purchases.put(JSONObject().put("reference", it.reference).put("unitCost", it.unitCost?.toPlainString())
                .put("id", it.id).put("day", it.day.toString()).put("supplier", it.supplierId)
                .put("product", it.productId).put("units", it.units).put("received", it.received).put("cancelled", it.cancelled))
        }
        val products = JSONArray()
        state.products.forEach { p ->
            products.put(JSONObject().put("id", p.id).put("name", p.name).put("price", p.price.toPlainString())
                .put("cost", p.cost?.toPlainString()).put("category", p.category).put("barcode", p.barcode)
                .put("description", p.description).put("visible", p.visible)
                .put("offer", p.offer?.toPlainString()).put("photo", p.photo)
                .put("stock", p.stock).put("threshold", p.threshold))
        }
        val sales = JSONArray()
        state.sales.forEach { s ->
            val events = JSONArray()
            s.returns.forEach {
                events.put(JSONObject().put("day", it.day.toString()).put("units", it.units).put("restock", it.restock))
            }
            sales.put(JSONObject().put("customerId", s.customerId).put("cost", s.cost?.toPlainString()).put("order", s.orderId).put("returns", events).put("id", s.id).put("day", s.date.toString()).put("product", s.productId)
                .put("regularPrice", s.regularPrice?.toPlainString())
                .put("name", s.name).put("price", s.price.toPlainString()).put("quantity", s.quantity).put("card", s.byCard))
        }
        val log = JSONArray()
        state.movements.forEach { event ->
            log.put(JSONObject().put("product", event.productId).put("name", event.name)
                .put("day", event.day.toString()).put("before", event.before).put("after", event.after)
                .put("reason", event.reason.name).put("order", event.order))
        }
        val queue = JSONArray()
        for (order in state.pickups) {
            val lines = JSONArray()
            order.lines.forEach {
                lines.put(JSONObject().put("product", it.id).put("name", it.name)
                    .put("regularPrice", it.regularPrice?.toPlainString())
                    .put("price", it.price.toPlainString()).put("units", it.units))
            }
            queue.put(JSONObject().put("id", order.id).put("day", order.day.toString())
                .put("stage", order.stage.name).put("lines", lines))
        }
        val json = JSONObject().put("pickups", queue).put("products", products).put("sales", sales).put("movements", log)
            .put("suppliers", vendors).put("orders", purchases).put("invoices", bills).put("expenses", costs)
        val temp = File.createTempFile("shop-", ".tmp", file.parentFile)
        try {
            temp.outputStream().use { it.write(json.toString().toByteArray()); it.fd.sync() }
            Files.move(temp.toPath(), file.toPath(), StandardCopyOption.ATOMIC_MOVE)
        } finally {
            temp.delete()
        }
    }
}

/** Read-only practice reports. A delivery is not proof of supplier payment. */
internal class ShopReports(private val state: PracticeShop.State) {
    enum class Report(val title: String, val request: Int) {
        STOCK("Stock valuation", 7192), SUPPLIERS("Supplier summary", 7193),
        ORDERS("Purchase order lines", 7194), MONTHS("Monthly delivery costs", 7195),
        PERFORMANCE("Product performance • 30 days", 7196), INVOICES("Supplier invoices", 7197),
        PAYMENTS("Supplier payment history", 7198), SUMMARY("Monthly business summary", 7199),
        EXPENSES("Paid operating expenses", 7200), ANNUAL("Calendar year summaries", 7201),
        UK_TAX("UK personal tax year summaries", 7202),
        RETAIL("Till and collection margins • 30 days", 7205)
    }

    data class Month(val month: java.time.YearMonth, val units: Long,
                     val knownCost: BigDecimal, val missing: Long) {
        val total = knownCost.takeIf { missing == 0L }
    }

    fun monthly(): List<Month> {
        val lines = state.orders.associateBy { it.id }
        return state.movements.filter { it.reason == PracticeShop.Reason.PURCHASE }
            .groupBy { java.time.YearMonth.from(it.day) }.map { (month, events) ->
                var known = BigDecimal("0.00")
                var missing = 0L
                var units = 0L
                events.forEach { event ->
                    val quantity = event.after - event.before
                    val cost = lines.getValue(event.order).unitCost
                    units += quantity
                    if (cost == null) missing += quantity else known += cost.multiply(quantity.toBigDecimal())
                }
                Month(month, units, known, missing)
            }.sortedByDescending { it.month }
    }

    enum class Availability(val label: String) {
        EMPTY("Out of stock"), LIMITED("Limited stock history"), GAP("Stockout during period"),
        SLOW("Slow-moving"), ACTIVE("Active")
    }

    data class Performance(val product: PracticeShop.Product, val sold: Long, val returned: Long,
                           val profit: PracticeShop.Profit, val status: Availability) {
        val netUnits = sold - returned
    }

    fun performance(today: LocalDate): List<Performance> {
        val start = today.minusDays(29)
        val range = DiaryReporting.Window(start, today.plusDays(1))
        val sales = state.sales.groupBy { it.productId }
        val movements = state.movements.groupBy { it.productId }
        return state.products.map { product ->
            val lines = sales[product.id].orEmpty()
            val history = movements[product.id].orEmpty()
            val sold = lines.filter { it.date in start..today }.sumOf { it.quantity.toLong() }
            val returned = lines.sumOf { line ->
                line.returns.filter { it.day in start..today }.sumOf { it.units.toLong() }
            }
            val status = when {
                product.stock == 0 -> Availability.EMPTY
                history.none { it.day < start } || history.any { it.day > today } -> Availability.LIMITED
                history.any { it.day >= start && (it.before == 0 || it.after == 0) } -> Availability.GAP
                sold <= 1L -> Availability.SLOW
                else -> Availability.ACTIVE
            }
            Performance(product, sold, returned, state.profit(range, lines), status)
        }.sortedWith(compareByDescending<Performance> { it.netUnits }
            .thenByDescending { it.profit.netSales }.thenBy { it.product.name.lowercase(Locale.ROOT) })
    }

    data class Channel(val name: String, val receipts: Int, val refunds: BigDecimal,
                       val discounts: BigDecimal?, val reversed: BigDecimal?, val profit: PracticeShop.Profit) {
        val netDiscount get() = if (discounts != null && reversed != null) discounts - reversed else null
    }

    fun channels(range: DiaryReporting.Window): List<Channel> {
        fun inside(d: LocalDate) = d >= range.start && d < range.endExclusive
        val collected = state.pickups.filter { it.stage == PracticeShop.Stage.COLLECTED }.map { it.id }.toSet()
        val groups = state.sales.filter { inside(it.date) || it.returns.any { r -> inside(r.day) } }
            .groupBy { it.orderId in collected }
        return listOf(false, true).mapNotNull { pickup ->
            val lines = groups[pickup] ?: return@mapNotNull null
            val sold = lines.filter { inside(it.date) }
            var discounts = BigDecimal("0.00")
            var reversed = BigDecimal("0.00")
            var missingSales = false
            var missingReturns = false
            var refunds = BigDecimal("0.00")
            for (line in lines) {
                val returned = line.returns.filter { inside(it.day) }.sumOf { it.units }
                refunds += line.price * returned.toBigDecimal()
                val saving = line.regularPrice?.minus(line.price)
                if (inside(line.date)) {
                    if (saving == null) missingSales = true else discounts += saving * line.quantity.toBigDecimal()
                }
                if (returned > 0) {
                    if (saving == null) missingReturns = true else reversed += saving * returned.toBigDecimal()
                }
            }
            Channel(if (pickup) "Collection" else "Till", sold.distinctBy { it.orderId }.size,
                refunds, discounts.takeUnless { missingSales }, reversed.takeUnless { missingReturns },
                state.profit(range, lines))
        }
    }

    private fun cell(value: Any?): String {
        if (value == null) return "Unknown"
        if (value is BigDecimal) return value.setScale(2).toPlainString()
        if (value is Number) return value.toString()
        val text = value.toString().map { if (it.isISOControl()) ' ' else it }.joinToString("")
        val first = text.trimStart { it.isWhitespace() || it == '\uFEFF' }.firstOrNull()
        val safe = if (first != null && first in "=+-@＝＋－＠") "'" + text else text
        return "\"" + safe.replace("\"", "\"\"") + "\""
    }

    data class ActivityTotals(val range: DiaryReporting.Window, val appointments: BigDecimal,
                              val retail: BigDecimal, val cash: BigDecimal, val card: BigDecimal,
                              val refunds: BigDecimal, val supplierPaid: BigDecimal,
                              val retailProfit: BigDecimal?, val entries: Int, val overheads: BigDecimal) {
        val netReceipts = appointments + retail
        val cashFlow = netReceipts - supplierPaid - overheads
        val operatingEstimate = retailProfit?.let { appointments + it - overheads }
    }

    private val retailReceipts by lazy { state.receipts() }

    fun activity(appointments: List<PracticeLedger.Receipt>, range: DiaryReporting.Window): ActivityTotals {
        val services = PracticeLedger.totals(appointments, range)
        val shop = PracticeLedger.totals(retailReceipts, range)
        val all = services + shop
        val payments = state.invoices.flatMap { it.payments }.filter {
            it.day >= range.start && it.day < range.endExclusive
        }
        val overheads = state.expenses.flatMap { item ->
            item.paid.values.filter { it >= range.start && it < range.endExclusive }.map { item.amount }
        }
        return ActivityTotals(range, services.sumOf { it.net }, shop.sumOf { it.net },
            all.sumOf { it.cash }, all.sumOf { it.card }, all.sumOf { it.cashRefunds + it.cardRefunds },
            payments.sumOf { it.amount }, state.profit(range).gross, all.size + payments.size + overheads.size, overheads.sumOf { it })
    }

    data class Profitability(val activity: ActivityTotals, val payroll: BigDecimal, val missingLines: Int,
                             val staff: PracticeLedger.StaffCost, val hasStaff: Boolean) {
        val otherExpenses = activity.overheads - payroll
        val productCosts = activity.retailProfit?.let { activity.retail - it }
        val beforeStaff = productCosts?.let { activity.netReceipts - it - otherExpenses }
        val afterPayroll = beforeStaff?.takeIf { payroll.signum() > 0 }?.minus(payroll)
        val afterStaff = staff.combined?.takeIf { hasStaff }?.let { beforeStaff?.minus(it) }
        val margin = afterStaff?.takeIf { activity.netReceipts.signum() > 0 }?.movePointRight(2)
            ?.divide(activity.netReceipts, 1, java.math.RoundingMode.HALF_UP)
    }

    fun profitability(receipts: List<PracticeLedger.Receipt>, range: DiaryReporting.Window,
                      costs: Collection<PracticeLedger.StaffCost>): Profitability {
        val payroll = state.expenses.filter { it.category == PracticeShop.Category.PAYROLL }.sumOf { item ->
            item.amount.multiply(item.paid.values.count { it >= range.start && it < range.endExclusive }.toBigDecimal())
        }
        val staff = PracticeLedger.StaffCost(costs.sumOf { it.wages }, costs.sumOf { it.missingSeconds },
            PracticeLedger.Commission(costs.sumOf { it.commission.estimated }, costs.sumOf { it.commission.missing }))
        return Profitability(activity(receipts, range), payroll, state.profit(range).missingLines, staff, costs.isNotEmpty())
    }

    data class Forecast(val day: LocalDate, val actual: BigDecimal, val goal: BigDecimal?,
                        val overhead: BigDecimal, val labour: BigDecimal?, val scheduledPayroll: Boolean,
                        val variableCosts: BigDecimal?) {
        private val days = day.lengthOfMonth().toBigDecimal()
        private fun project(value: BigDecimal) = value.multiply(days)
            .divide(day.dayOfMonth.toBigDecimal(), 2, java.math.RoundingMode.HALF_UP)
        val revenue = project(actual)
        val remaining = goal?.minus(actual)?.max(BigDecimal.ZERO)
        val dailyGoal = remaining?.takeIf { day.dayOfMonth < day.lengthOfMonth() }
            ?.divide((day.lengthOfMonth() - day.dayOfMonth).toBigDecimal(), 2, java.math.RoundingMode.CEILING)
        val fixed = labour?.plus(overhead)
        val contribution = variableCosts?.let { actual - it }
        val profit = if (contribution != null && fixed != null) project(contribution) - fixed else null
        val breakEven = if (contribution != null && contribution.signum() > 0 && actual.signum() > 0 && fixed != null)
            fixed.multiply(actual).divide(contribution, 2, java.math.RoundingMode.CEILING) else null
    }

    fun forecast(ledger: PracticeLedger, now: java.time.ZonedDateTime): Forecast {
        val day = now.toLocalDate()
        val month = YearMonth.from(day)
        val range = DiaryReporting.Window(month.atDay(1), day.plusDays(1))
        val receipts = ledger.read()
        val report = profitability(receipts, range, ledger.staffCosts(range, now, receipts).values)
        return forecast(day, ledger.businessGoals()[month], report)
    }

    private fun forecast(day: LocalDate, goal: BigDecimal?, report: Profitability): Forecast {
        val month = YearMonth.from(day)
        val due = state.expenses.filter { it.due(month) != null }
        val payroll = due.filter { it.category == PracticeShop.Category.PAYROLL }.sumOf { it.amount }
        val overhead = due.filter { it.category != PracticeShop.Category.PAYROLL }.sumOf { it.amount }
        val scheduled = payroll.signum() > 0
        val labour = if (scheduled) payroll else report.staff.wages
            .takeIf { report.hasStaff && report.staff.missingSeconds == 0L }
            ?.multiply(month.lengthOfMonth().toBigDecimal())
            ?.divide(day.dayOfMonth.toBigDecimal(), 2, java.math.RoundingMode.HALF_UP)
        val variable = when {
            scheduled -> report.productCosts
            report.staff.commission.missing > 0 -> null
            else -> report.productCosts?.plus(report.staff.commission.estimated)
        }
        return Forecast(day, report.activity.netReceipts, goal, overhead,
            labour, scheduled, variable?.takeIf { it.signum() >= 0 })
    }

    data class Purchase(val day: LocalDate, val retail: Boolean, val description: String,
                        val gross: BigDecimal, val refunds: List<PracticeLedger.Refund>) {
        val net = gross - refunds.sumOf { it.cash + it.card }
    }

    enum class Segment(val title: String, val rule: String, val sample: String) {
        VIP("VIP", "Lifetime net spend at or above the VIP threshold", "Hi {name}, thank you for your loyalty. Enjoy a complimentary consultation with your next booking."),
        REPEAT("Repeat customers", "Positive purchases on at least two different dates", "Hi {name}, thank you for coming back. Ask about our returning customer offer."),
        FIRST("First-time customers", "One purchase day within the last 30 days", "Hi {name}, thanks for your first purchase. Ask about a follow-up consultation."),
        LAPSED("Inactive customers", "Last positive purchase at least 90 days ago", "Hi {name}, we would love to welcome you back for a complimentary consultation."),
        SHOP("Shop customers", "Positive net Shop spend", "Hi {name}, ask about our latest product bundles."),
        SERVICE("Service only", "Positive service spend and no net Shop spend", "Hi {name}, ask for a personalised product recommendation at your next appointment.");

        fun preview(template: String): String {
            require(template.isNotBlank() && template.length <= 500)
            return template.replace("{name}", "Alex")
        }
    }

    fun segments(services: List<PracticeLedger.Receipt>, ids: Set<String>, today: LocalDate,
                 threshold: BigDecimal): Map<Segment, List<CustomerPurchases>> {
        require(threshold.signum() > 0)
        val result = Segment.values().associateWith { mutableListOf<CustomerPurchases>() }
        for (customer in purchases(services, ids, today).first) {
            val dates = customer.orders.filter { it.net.signum() > 0 }.map { it.day }.toSet()
            val last = dates.maxOrNull() ?: continue
            if (customer.lifetime >= threshold) result.getValue(Segment.VIP).add(customer)
            if (dates.size >= 2) result.getValue(Segment.REPEAT).add(customer)
            if (dates.size == 1 && last > today.minusDays(30)) result.getValue(Segment.FIRST).add(customer)
            if (last <= today.minusDays(90)) result.getValue(Segment.LAPSED).add(customer)
            if (customer.retail.signum() > 0) result.getValue(Segment.SHOP).add(customer)
            else if (customer.services.signum() > 0) result.getValue(Segment.SERVICE).add(customer)
        }
        return result
    }

    data class CustomerPurchases(val id: String, val orders: List<Purchase>) {
        val services = orders.filterNot { it.retail }.sumOf { it.net }
        val retail = orders.filter { it.retail }.sumOf { it.net }
        val lifetime = services + retail
    }

    fun purchases(services: List<PracticeLedger.Receipt>, ids: Set<String>, today: LocalDate): Pair<List<CustomerPurchases>, Int> {
        val lines = state.sales.groupBy { "shop:" + it.orderId }
        val linked = mutableMapOf<String, MutableList<Purchase>>()
        var excluded = 0
        fun add(id: String?, purchase: Purchase) {
            if (id.isNullOrBlank() || id !in ids) excluded++
            else linked.getOrPut(id) { mutableListOf() }.add(purchase)
        }
        PracticeLedger.serviceOrders(services, today).forEach { order ->
            val label = order.payments.joinToString("\n") { payment ->
                val kind = if (payment.deposit) "Deposit" else "Service payment"
                "$kind • ${payment.date} • £${(payment.cash + payment.card).setScale(2)}"
            }
            add(order.customerId, Purchase(order.day, false, label, order.gross, order.refunds))
        }
        state.receipts().filter { it.date <= today && it.voided == null }.forEach { row ->
            val label = lines.getValue(row.bookingId).joinToString("\n") { "${it.quantity} × ${it.name} • £${it.total}" }
            add(row.customerId, Purchase(row.date, true, label, row.cash + row.card, row.refunds.filter { it.date <= today }))
        }
        return linked.map { (id, entries) -> CustomerPurchases(id, entries.sortedByDescending { it.day }) }
            .sortedByDescending { it.lifetime } to excluded
    }

    data class Dashboard(val trend: ProfitTrend, val plan: Forecast, val pending: List<Reminder>) {
        val overdue = pending.filter { it.due < plan.day }.sumOf { it.amount }
        val upcoming = pending.filter { it.due >= plan.day }.sumOf { it.amount }
        val progress = plan.goal?.let {
            plan.actual.movePointRight(2).divide(it, 1, java.math.RoundingMode.DOWN)
        }
        val peak = trend.rows.maxOf { it.activity.netReceipts.abs() }
    }

    fun dashboard(ledger: PracticeLedger, now: java.time.ZonedDateTime): Dashboard {
        val trend = profitTrend(ledger, now, 2)
        val goal = ledger.businessGoals()[YearMonth.from(now)]
        val plan = forecast(now.toLocalDate(), goal, trend.current)
        return Dashboard(trend, plan, reminders(plan.day))
    }

    fun profitTrend(ledger: PracticeLedger, now: java.time.ZonedDateTime, period: Int): ProfitTrend {
        require(period in 0..3)
        val day = now.toLocalDate()
        val ranges = (0L..5L).map { offset ->
            val through = when (period) {
                0 -> day.minusDays(offset)
                1 -> day.minusWeeks(offset)
                2 -> day.minusMonths(offset)
                else -> day.minusYears(offset)
            }
            val start = requireNotNull(DiaryReporting.window(through.toString(), period)).start
            DiaryReporting.Window(start, through.plusDays(1))
        }
        val receipts = ledger.read()
        val costs = ledger.staffCostPeriods(ranges, now, receipts)
        return ProfitTrend(now, ranges.mapIndexed { index, range ->
            profitability(receipts, range, costs[index].values)
        })
    }

    data class ProfitTrend(val now: java.time.ZonedDateTime, val rows: List<Profitability>) {
        val current = rows.first()
        val previous = rows[1]
        val revenueChange = current.activity.netReceipts - previous.activity.netReceipts
        val staffChange = current.afterStaff?.let { value -> previous.afterStaff?.let { value - it } }
        val payrollChange = current.afterPayroll?.let { value -> previous.afterPayroll?.let { value - it } }

        fun csv() = buildString {
            append("Practice P&L GBP excluding tax and overtime,From,Through,Generated,Net services,Net Shop,Net revenue,Shop cost of sales,Non-payroll expenses,Before staff,Known wages,Known commission,Profit using staff estimates,Estimated margin percent,Payroll paid,Profit using paid payroll,Missing product costs,Unrated work seconds,Missing commission rates,Staff activity\r\n")
            fun amount(n: BigDecimal?) = n?.setScale(2)?.toPlainString().orEmpty()
            rows.forEachIndexed { index, row ->
                val a = row.activity
                append(listOf(if (index == 0) "Current" else "Prior $index", a.range.start,
                    a.range.endExclusive.minusDays(1), now.withNano(0), amount(a.appointments), amount(a.retail),
                    amount(a.netReceipts), amount(row.productCosts), amount(row.otherExpenses), amount(row.beforeStaff),
                    amount(row.staff.wages), amount(row.staff.commission.estimated), amount(row.afterStaff),
                    row.margin?.toPlainString().orEmpty(), amount(row.payroll), amount(row.afterPayroll),
                    row.missingLines, row.staff.missingSeconds, row.staff.commission.missing, row.hasStaff).joinToString(","))
                append("\r\n")
            }
        }
    }

    data class AccountantPack(val totals: ActivityTotals, val files: Map<String, String>) {
        fun fingerprint(): String {
            val digest = java.security.MessageDigest.getInstance("SHA-256")
            files.toSortedMap().forEach { (name, text) ->
                digest.update(name.toByteArray())
                digest.update(text.toByteArray())
            }
            return digest.digest().joinToString("") { "%02x".format(it) }
        }

        fun writeZip(destination: java.io.OutputStream) {
            java.util.zip.ZipOutputStream(destination).use { zip ->
                files.forEach { (name, contents) ->
                    zip.putNextEntry(java.util.zip.ZipEntry(name))
                    zip.write(contents.toByteArray(Charsets.UTF_8))
                    zip.closeEntry()
                }
            }
        }
    }

    fun accountantPack(appointments: List<PracticeLedger.Receipt>, start: LocalDate, end: LocalDate,
                       today: LocalDate = LocalDate.now()): AccountantPack? {
        require(start.year >= 1900 && start <= end && end <= today)
        val range = DiaryReporting.Window(start, end.plusDays(1))
        val totals = activity(appointments, range)
        if (totals.entries == 0) return null
        val files = linkedMapOf<String, String>()
        fun inRange(day: LocalDate) = day >= start && day <= end
        files["summary.csv"] = buildString {
            append("Mode,Start,End,Metric,GBP\r\n")
            fun metric(label: String, value: BigDecimal?) {
                append("Practice,$start,$end,$label,${cell(value)}\r\n")
            }
            metric("Gross cash", totals.cash)
            metric("Gross card", totals.card)
            metric("Refunds", totals.refunds)
            metric("Net appointments", totals.appointments)
            metric("Net retail", totals.retail)
            metric("Net receipts", totals.netReceipts)
            metric("Supplier payments", totals.supplierPaid)
            metric("Paid overheads", totals.overheads)
            metric("Recorded cash flow", totals.cashFlow)
            metric("Retail gross profit", totals.retailProfit)
            metric("Estimated operating result", totals.operatingEstimate)
        }
        PracticeLedger.dailyCsv(appointments, range)?.let { files["appointments.csv"] = it }
        PracticeLedger.dailyCsv(retailReceipts, range)?.let { files["retail.csv"] = it }
        files["supplier-payments.csv"] = buildString {
            append("Mode,Payment date,Amount GBP\r\n")
            state.invoices.flatMap { it.payments }.filter { inRange(it.day) }.sortedBy { it.day }.forEach {
                append("Practice,${it.day},${cell(it.amount)}\r\n")
            }
        }
        files["overheads.csv"] = buildString {
            append("Mode,Payment date,Category,Amount GBP\r\n")
            state.expenses.flatMap { item ->
                item.paid.values.filter { inRange(it) }.map { day -> day to item }
            }.sortedBy { it.first }.forEach { (day, item) ->
                append("Practice,$day,${cell(item.category.label)},${cell(item.amount)}\r\n")
            }
        }
        files["README.txt"] = listOf(
            "Boustio practice records in GBP, $start through $end inclusive.",
            "Daily receipt files appear only for channels with activity. Voids are excluded. Refunds use their own dates.",
            "Supplier payments and overheads use payment dates. Unpaid invoices and planned expenses are excluded.",
            "Cash flow = net receipts minus recorded supplier payments and paid overheads.",
            "Operating estimate = net appointments plus retail gross profit minus paid overheads.",
            "Unknown indicates missing retail costs. No tax calculation or unrecorded costs are included.",
            "This unencrypted package contains financial information. Keep it private."
        ).joinToString("\r\n")
        return AccountantPack(totals, files)
    }

    data class StockKey(val product: String, val order: String, val day: LocalDate, val reason: PracticeShop.Reason)
    data class StockDifference(val key: StockKey, val expected: Long, val recorded: Long)
    data class Reconciliation(val differences: List<StockDifference>, val missingOpening: Int,
                              val profit: PracticeShop.Profit, val receiptNet: BigDecimal,
                              val supplierPaid: BigDecimal, val payable: BigDecimal) {
        val salesAgree = receiptNet.compareTo(profit.netSales) == 0
    }

    fun reconcileShop(today: LocalDate): Reconciliation {
        val expected = mutableMapOf<StockKey, Long>()
        val actual = mutableMapOf<StockKey, Long>()
        for (sale in state.sales) {
            val key = StockKey(sale.productId, sale.orderId, sale.date, PracticeShop.Reason.SALE)
            expected[key] = -sale.quantity.toLong()
            for (event in sale.returns.filter { it.restock }) {
                val returned = key.copy(day = event.day, reason = PracticeShop.Reason.RETURN)
                expected[returned] = (expected[returned] ?: 0L) + event.units
            }
        }
        val opened = mutableSetOf<String>()
        for (move in state.movements) {
            if (move.reason == PracticeShop.Reason.OPENING) opened.add(move.productId)
            if (move.reason != PracticeShop.Reason.SALE && move.reason != PracticeShop.Reason.RETURN) continue
            val key = StockKey(move.productId, move.order, move.day, move.reason)
            actual[key] = (actual[key] ?: 0L) + move.after - move.before
        }
        val differences = (expected.keys + actual.keys).mapNotNull { key ->
            val target = expected[key] ?: 0L
            val logged = actual[key] ?: 0L
            if (target == logged) null else StockDifference(key, target, logged)
        }
        val range = DiaryReporting.Window(today.withDayOfMonth(1), today.plusDays(1))
        val sales = PracticeLedger.totals(state.receipts(), range).sumOf { it.net }
        val bills = state.invoices.filter { it.issued <= today }
        return Reconciliation(differences, state.products.count { it.id !in opened }, state.profit(range), sales,
            bills.sumOf { it.paidThrough(today) - it.paidThrough(range.start.minusDays(1)) },
            bills.sumOf { it.balanceThrough(today) })
    }

    data class Reminder(val due: LocalDate, val description: String, val amount: BigDecimal)

    fun reminders(today: LocalDate): List<Reminder> {
        val cutoff = today.plusDays(14)
        val names = state.suppliers.associate { it.id to it.name }
        val pending = mutableListOf<Reminder>()
        state.invoices.filter { it.issued <= today && it.balanceThrough(today).signum() > 0 && it.due <= cutoff }.forEach {
            pending.add(Reminder(it.due, "Supplier • ${names.getValue(it.supplierId)} • ${it.number}", it.balanceThrough(today)))
        }
        for (expense in state.expenses) {
            var month = YearMonth.from(expense.start)
            while (month <= YearMonth.from(cutoff)) {
                val due = expense.due(month) ?: break
                if (due <= cutoff && expense.paid[month]?.let { it <= today } != true) {
                    pending.add(Reminder(due, "${expense.category.label} • ${expense.label}", expense.amount))
                }
                if (!expense.monthly) break
                month = month.plusMonths(1)
            }
        }
        return pending.sortedWith(compareBy<Reminder> { it.due }.thenBy { it.description })
    }

    fun trends(appointments: List<PracticeLedger.Receipt>, today: LocalDate) =
        (5 downTo 0).map { offset ->
            val start = today.withDayOfMonth(1).minusMonths(offset.toLong())
            activity(appointments, DiaryReporting.Window(start,
                if (offset == 0) today.plusDays(1) else start.plusMonths(1)))
        }

    fun taxYears(appointments: List<PracticeLedger.Receipt>, today: LocalDate): List<ActivityTotals> {
        val april = LocalDate.of(today.year, 4, 6)
        val start = if (today < april) april.minusYears(1) else april
        return listOf(activity(appointments, DiaryReporting.Window(start.minusYears(1), start)),
            activity(appointments, DiaryReporting.Window(start, today.plusDays(1))))
    }

    fun comparison(appointments: List<PracticeLedger.Receipt>, today: LocalDate): Pair<ActivityTotals, ActivityTotals> {
        fun through(end: LocalDate) = activity(appointments, DiaryReporting.Window(end.withDayOfMonth(1), end.plusDays(1)))
        return through(today) to through(today.minusMonths(1))
    }

    fun csv(report: Report, today: LocalDate = LocalDate.now(),
            appointments: List<PracticeLedger.Receipt>? = null): String? {
        val out = StringBuilder()
        var count = 0
        fun row(vararg data: Any?) {
            out.append("Practice,").append(data.joinToString(",") { cell(it) }).append("\r\n")
            count++
        }
        fun cost(line: PracticeShop.Purchase, units: Int) =
            if (units == 0) BigDecimal.ZERO else line.unitCost?.multiply(units.toBigDecimal())
        when (report) {
            Report.RETAIL -> {
                val range = DiaryReporting.Window(today.minusDays(29), today.plusDays(1))
                out.append("Mode,From,Through,Channel,Receipts,Refunds GBP,Discounts GBP,Reversed discounts GBP,Net discounts GBP,Net sales GBP,Cost of sales GBP,Gross profit GBP,Margin percent,Missing cost lines\r\n")
                for (c in channels(range)) {
                    row(range.start, today, c.name, c.receipts, c.refunds, c.discounts, c.reversed,
                        c.netDiscount, c.profit.netSales, c.profit.costOfSales, c.profit.gross, c.profit.margin, c.profit.missingLines)
                }
            }
            Report.STOCK -> {
                out.append("Mode,Product,Category,Barcode,Stock,Low threshold,On order,Suggested,Unit price GBP,Unit cost GBP,Retail GBP,Stock cost GBP\r\n")
                state.products.forEach { p ->
                    val qty = p.stock.toBigDecimal()
                    row(p.name, p.category, p.barcode, p.stock, p.threshold, state.outstanding(p), state.suggested(p),
                        p.price, p.cost, p.price.multiply(qty), if (p.stock == 0) BigDecimal.ZERO else p.cost?.multiply(qty))
                }
            }
            Report.SUPPLIERS -> {
                out.append("Mode,Supplier,Orders,Ordered units,Received units,Outstanding units,Cancelled units,Estimated received GBP,Estimated outstanding GBP\r\n")
                val bySupplier = state.orders.groupBy { it.supplierId }
                state.suppliers.forEach { supplier ->
                    val lines = bySupplier[supplier.id].orEmpty()
                    fun amount(quantity: (PracticeShop.Purchase) -> Int): BigDecimal? {
                        var sum = BigDecimal.ZERO
                        for (line in lines) sum += cost(line, quantity(line)) ?: return null
                        return sum
                    }
                    row(supplier.name, lines.distinctBy { it.reference }.size, lines.sumOf { it.units.toLong() },
                        lines.sumOf { it.received.toLong() }, lines.sumOf { it.outstanding.toLong() },
                        lines.sumOf { it.units.toLong() - it.received - it.outstanding },
                        amount { it.received }, amount { it.outstanding })
                }
            }
            Report.ORDERS -> {
                out.append("Mode,Order reference,Order date,Supplier,Product,Ordered,Received,Outstanding,Cancelled,Unit cost GBP,Estimated ordered GBP,Estimated received GBP,Estimated outstanding GBP\r\n")
                val suppliers = state.suppliers.associate { it.id to it.name }
                val products = state.products.associate { it.id to it.name }
                state.orders.forEach { line ->
                    row(line.reference, line.day, suppliers.getValue(line.supplierId), products.getValue(line.productId),
                        line.units, line.received, line.outstanding, line.units - line.received - line.outstanding,
                        line.unitCost, cost(line, line.units), cost(line, line.received), cost(line, line.outstanding))
                }
            }
            Report.PAYMENTS -> {
                out.append("Mode,Payment date,Supplier,Invoice,Order,Payment GBP\r\n")
                val names = state.suppliers.associate { it.id to it.name }
                state.invoices.flatMap { bill -> bill.payments.map { bill to it } }
                    .sortedByDescending { it.second.day }.forEach { (bill, payment) ->
                        row(payment.day, names.getValue(bill.supplierId), bill.number, bill.order, payment.amount)
                    }
            }
            Report.EXPENSES -> {
                out.append("Mode,Category,Due,Paid,Amount GBP\r\n")
                state.expenses.flatMap { item -> item.paid.map { (month, day) ->
                    Triple(item, month, day)
                } }.sortedByDescending { it.third }.forEach { (item, month, day) ->
                    row(item.category.label, item.due(month), day, item.amount)
                }
            }
            Report.SUMMARY, Report.ANNUAL, Report.UK_TAX -> {
                val services = appointments ?: return null
                val periods = if (report == Report.UK_TAX) taxYears(services, today) else if (report == Report.ANNUAL) {
                    val start = today.withDayOfYear(1)
                    listOf(activity(services, DiaryReporting.Window(start.minusYears(1), start)),
                        activity(services, DiaryReporting.Window(start, today.plusDays(1))))
                } else (11 downTo 0).map { offset ->
                    val start = today.withDayOfMonth(1).minusMonths(offset.toLong())
                    activity(services, DiaryReporting.Window(start,
                        if (offset == 0) today.plusDays(1) else start.plusMonths(1)))
                }
                if (periods.none { it.entries > 0 }) return null
                out.append("Mode,Start,End,Cash gross GBP,Card gross GBP,Refunds GBP,Appointment net GBP,Retail net GBP,Total net receipts GBP,Supplier payments GBP,Recorded cash flow GBP,Retail gross profit GBP,Paid overheads GBP,Estimated operating result GBP,Activity\r\n")
                periods.forEach { a ->
                    row(a.range.start, a.range.endExclusive.minusDays(1), a.cash, a.card, a.refunds,
                        a.appointments, a.retail, a.netReceipts, a.supplierPaid, a.cashFlow, a.retailProfit, a.overheads, a.operatingEstimate,
                        if (a.entries > 0) "Recorded" else "No entries")
                }
            }
            Report.INVOICES -> {
                out.append("Mode,Supplier,Invoice,Order,Issued,Due,Amount GBP,Paid GBP,Balance GBP,Status,As of\r\n")
                val names = state.suppliers.associate { it.id to it.name }
                state.invoices.filter { it.issued <= today }.forEach { bill ->
                    row(names.getValue(bill.supplierId), bill.number, bill.order, bill.issued, bill.due,
                        bill.amount, bill.paidThrough(today), bill.balanceThrough(today), bill.status(today), today)
                }
            }
            Report.PERFORMANCE -> {
                out.append("Mode,Start,End,Product,Category,Units sold,Units returned,Net units,Net sales GBP,Gross profit GBP,Margin percent,Stock,Review\r\n")
                performance(today).forEach {
                    row(today.minusDays(29), today, it.product.name, it.product.category, it.sold, it.returned,
                        it.netUnits, it.profit.netSales, it.profit.gross, it.profit.margin, it.product.stock, it.status.label)
                }
            }
            Report.MONTHS -> {
                out.append("Mode,Delivery month,Received units,Units missing cost,Known subtotal GBP,Estimated total GBP\r\n")
                monthly().forEach { row(it.month, it.units, it.missing, it.knownCost, it.total) }
            }
        }
        return out.toString().takeIf { count > 0 }
    }
}
