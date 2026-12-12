package com.salonbook.pro

import org.junit.Assert.*
import org.junit.Test
import java.time.LocalDate

class PracticeShopTest {
    @get:org.junit.Rule val storage = org.junit.rules.TemporaryFolder()
    private val product = PracticeShop.Product("id", "Conditioner", "5.25".toBigDecimal(), 5, 2)
    private val day = LocalDate.parse("2026-12-11")

    @Test fun collectionDiscountSurvivesRepricingAndMatchesTillTotals() {
        val shop = PracticeShop(storage.root)
        val today = LocalDate.now()
        val range = DiaryReporting.Window(today, today.plusDays(1))
        val special = product.copy(cost = "2.00".toBigDecimal(), offer = "4.00".toBigDecimal())
        shop.update(null, special)
        val pickup = shop.reserve(mapOf(special to 2))
        val cancelled = shop.reserve(mapOf(special to 1))
        shop.progress(cancelled, PracticeShop.Stage.CANCELLED)
        shop.progress(pickup, PracticeShop.Stage.READY)
        val pending = shop.read()
        assertNull(ShopReports(pending).csv(ShopReports.Report.RETAIL, today))
        val revised = special.copy(price = "9.00".toBigDecimal(), offer = "5.00".toBigDecimal())
        shop.update(special, revised)
        shop.sell(revised, 1, true, today)
        shop.progress(pending.pickups.single { it.active }, PracticeShop.Stage.COLLECTED, false)
        val state = PracticeShop(storage.root).read()
        val reports = ShopReports(state)
        val channels = reports.channels(range)
        assertEquals(listOf("Till", "Collection"), channels.map { it.name })
        assertEquals("4.00".toBigDecimal(), channels.first().netDiscount)
        assertEquals("2.50".toBigDecimal(), channels.last().netDiscount)
        assertEquals("50.00".toBigDecimal(), channels.last().profit.margin)
        assertEquals(1, channels.last().receipts)
        assertEquals(state.profit(range).netSales, channels.sumOf { it.profit.netSales })
        val csv = requireNotNull(reports.csv(ShopReports.Report.RETAIL, today))
        assertTrue(csv.contains("\"Collection\",1,0.00,2.50,0.00,2.50,8.00,4.00,4.00,50.00,0"))
        assertFalse(csv.contains(pickup.id))
    }

    @Test fun retailRefundReversesSavingsOnReturnDayOnly() {
        val shop = PracticeShop(storage.root)
        val special = product.copy(offer = "3.25".toBigDecimal())
        shop.update(null, special)
        shop.sell(special, 2, false, day)
        val later = day.plusDays(30)
        shop.refund(shop.read().sales.single(), 1, true, later)
        val state = shop.read()
        val reports = ShopReports(state)
        val initial = reports.channels(DiaryReporting.Window(day, later)).single()
        assertEquals("4.00".toBigDecimal(), initial.netDiscount)
        assertNull(initial.profit.margin)
        val refund = reports.channels(DiaryReporting.Window(later, later.plusDays(1))).single()
        assertEquals(0, refund.receipts)
        assertEquals("-2.00".toBigDecimal(), refund.netDiscount)
        assertEquals("3.25".toBigDecimal(), refund.refunds)
        assertEquals("-3.25".toBigDecimal(), refund.profit.netSales)
        assertTrue(requireNotNull(reports.csv(ShopReports.Report.RETAIL, later)).contains(",0,3.25,0.00,2.00,-2.00,"))
        val old = state.copy(sales = state.sales.map { it.copy(regularPrice = null) })
        assertNull(ShopReports(old).channels(DiaryReporting.Window(day, later)).single().netDiscount)
        assertThrows(IllegalArgumentException::class.java) {
            state.sales.single().copy(regularPrice = "1.00".toBigDecimal())
        }
    }

    @Test fun offersApplyToTillAndReservationWhileValuationStaysAtRegularPrice() {
        val shop = PracticeShop(storage.root)
        val offer = product.copy(description = "For dry hair\n250 ml", offer = "3.75".toBigDecimal())
        shop.update(null, offer)
        val state = PracticeShop(storage.root).read()
        assertEquals(offer, state.products.single())
        assertEquals("26.25".toBigDecimal(), state.valuation().retail)
        val order = shop.reserve(mapOf(offer to 2))
        assertEquals("7.50".toBigDecimal(), order.total)
        shop.sell(offer, 1, true)
        val current = shop.read().products.single()
        shop.update(current, current.copy(offer = null, visible = false))
        shop.progress(order, PracticeShop.Stage.READY)
        shop.progress(shop.read().pickups.single(), PracticeShop.Stage.COLLECTED, false)
        assertEquals("11.25".toBigDecimal(), shop.read().sales.sumOf { it.total })
        val hidden = shop.read().products.single()
        assertFalse(hidden.visible)
        assertEquals(product.price, hidden.sellingPrice)
        assertThrows(IllegalArgumentException::class.java) { shop.reserve(mapOf(hidden to 1)) }
        shop.sell(hidden, 1, false)
        assertEquals(product.price, shop.read().sales.last().price)
    }

    @Test fun listingRejectsInvalidOffersAndUnsafePhotoKeys() {
        for (price in listOf("-0.01", "0.00", "2.555", "5.25", "9.00")) {
            assertThrows(IllegalArgumentException::class.java) { product.copy(offer = price.toBigDecimal()) }
        }
        assertThrows(IllegalArgumentException::class.java) { product.copy(description = "x".repeat(501)) }
        assertThrows(IllegalArgumentException::class.java) { product.copy(photo = "../image") }
        assertThrows(IllegalArgumentException::class.java) { PracticeShop(storage.root).photoFile("../image") }
    }

    @Test fun staleListingCannotReplacePhotoAndRemovalCleansUp() {
        val shop = PracticeShop(storage.root)
        val reason = PracticeShop.Reason.COUNT
        val bytes = byteArrayOf(1, 2, 3)
        shop.saveListing(null, product, reason, bytes)
        val first = shop.read().products.single()
        val saved = shop.photoFile(first.photo)
        assertArrayEquals(bytes, saved.readBytes())
        val edited = first.copy(visible = false)
        shop.saveListing(first, edited, reason, null)
        assertThrows(IllegalArgumentException::class.java) {
            shop.saveListing(first, first, reason, byteArrayOf(4))
        }
        assertArrayEquals(bytes, saved.readBytes())
        assertEquals(1, storage.root.listFiles()!!.count { it.extension == "jpg" })
        shop.saveListing(edited, edited.copy(photo = ""), reason, null)
        assertFalse(saved.exists())
        assertEquals("", shop.read().products.single().photo)
    }

    @Test fun pickupReservesAcrossRestartWithoutRevenueAndReleasesOnce() {
        val shop = PracticeShop(storage.root)
        shop.update(null, product)
        val placed = shop.reserve(mapOf(product to 4))
        val held = PracticeShop(storage.root).read()
        assertEquals(placed, held.pickups.single())
        assertEquals(1, held.available(product))
        assertEquals(5, held.products.single().stock)
        assertTrue(held.receipts().isEmpty())
        assertThrows(IllegalArgumentException::class.java) { shop.sell(product, 2, false) }
        assertThrows(IllegalArgumentException::class.java) { shop.reserve(mapOf(product to 2)) }
        assertThrows(IllegalArgumentException::class.java) { shop.update(product, product.copy(stock = 3)) }
        assertThrows(IllegalArgumentException::class.java) { shop.progress(placed, PracticeShop.Stage.COLLECTED, true) }
        assertEquals(held, shop.read())
        shop.progress(placed, PracticeShop.Stage.CANCELLED)
        assertEquals(5, shop.read().available(product))
        assertThrows(IllegalArgumentException::class.java) { shop.progress(placed, PracticeShop.Stage.READY) }
        assertTrue(shop.read().sales.isEmpty())
    }

    @Test fun collectionUsesReservedPricesAndCreatesOneRefundableReceipt() {
        val shop = PracticeShop(storage.root)
        val other = product.copy(id = "b", name = "Shampoo")
        shop.update(null, product)
        shop.update(null, other)
        val placed = shop.reserve(linkedMapOf(product to 2, other to 1))
        assertEquals("15.75".toBigDecimal(), placed.total)
        shop.update(product, product.copy(price = "8.00".toBigDecimal()))
        shop.progress(placed, PracticeShop.Stage.READY)
        val ready = shop.read().pickups.single()
        assertThrows(IllegalArgumentException::class.java) { shop.progress(placed, PracticeShop.Stage.CANCELLED) }
        shop.progress(ready, PracticeShop.Stage.COLLECTED, false)
        val done = PracticeShop(storage.root).read()
        assertEquals(1, done.receipts().size)
        assertEquals(placed.total, done.sales.sumOf { it.total })
        assertEquals(listOf(3, 4), done.products.map { done.available(it) })
        assertEquals(2, done.movements.count { it.reason == PracticeShop.Reason.SALE })
        assertThrows(IllegalArgumentException::class.java) { shop.progress(ready, PracticeShop.Stage.COLLECTED, false) }
        shop.refund(done.sales.first(), 1, true)
        assertEquals(4, shop.read().products.first().stock)
        assertEquals(PracticeShop.Stage.COLLECTED, shop.read().pickups.single().stage)
    }

    @Test fun pickupFailureLeavesEntireBasketUnreserved() {
        val shop = PracticeShop(storage.root)
        val other = product.copy(id = "b", name = "Shampoo")
        shop.update(null, product)
        shop.update(null, other)
        val before = shop.read()
        assertThrows(IllegalArgumentException::class.java) { shop.reserve(mapOf(product to 1, other to 6)) }
        assertThrows(IllegalArgumentException::class.java) { shop.reserve(emptyMap()) }
        assertThrows(IllegalArgumentException::class.java) { shop.reserve(mapOf(product.copy(stock = 1) to 1)) }
        assertEquals(before, shop.read())
    }

    @Test fun cataloguePersistsAndRejectsDuplicatesAndInvalidStock() {
        val shop = PracticeShop(storage.root)
        shop.update(null, product)
        assertThrows(IllegalArgumentException::class.java) {
            shop.update(null, product.copy(id = "other", name = "CONDITIONER"))
        }
        assertThrows(IllegalArgumentException::class.java) { product.copy(stock = -1) }
        assertThrows(IllegalArgumentException::class.java) { product.copy(price = "0.00".toBigDecimal()) }
        val adjustment = product.copy(stock = 2)
        shop.update(product, adjustment)
        assertTrue(PracticeShop(storage.root).read().products.single().low)
        assertThrows(IllegalArgumentException::class.java) { shop.update(product, product.copy(stock = 10)) }
        assertEquals(adjustment, shop.read().products.single())
    }

    @Test fun saleAndStockPersistTogetherAndHistoricalPricesStayFixed() {
        val shop = PracticeShop(storage.root)
        shop.update(null, product)
        shop.sell(product, 3, false, day)
        val remaining = shop.read().products.single()
        assertEquals(2, remaining.stock)
        assertTrue(remaining.low)
        assertThrows(IllegalArgumentException::class.java) { shop.sell(remaining, 3, false, day) }
        assertThrows(IllegalArgumentException::class.java) { shop.sell(product, 1, true, day) }
        val revised = remaining.copy(price = "7.00".toBigDecimal(), name = "Conditioner Plus")
        shop.update(remaining, revised)
        shop.sell(revised, 2, true, day)
        val state = PracticeShop(storage.root).read()
        assertEquals(0, state.products.single().stock)
        assertEquals("Conditioner", state.sales.first().name)
        assertEquals("15.75", state.sales.first().total.toPlainString())
        assertEquals(2, state.sales.size)
        val appointments = PracticeLedger(storage.root)
        assertTrue(appointments.read().isEmpty())
        val zero = "0.00".toBigDecimal()
        appointments.save(PracticeLedger.Receipt("booking", "team", day, "1.00".toBigDecimal(), zero))
        val receipts = appointments.read() + state.sales.map { it.receipt() }
        val period = DiaryReporting.Window(day, day.plusDays(1))
        val retail = PracticeLedger.totals(receipts, period).single { it.staffId == PracticeShop.RETAIL }
        assertEquals("29.75", retail.net.toPlainString())
        val csv = requireNotNull(PracticeLedger.dailyCsv(receipts, period))
        assertTrue(csv.contains(",3,16.75,14.00,30.75,0.00,0.00,30.75"))
        assertFalse(csv.contains("Conditioner"))
        assertEquals(1, appointments.read().size)
    }

    @Test fun unreadableCatalogueBlocksChanges() {
        val file = java.io.File(storage.root, "practice-shop-v1.json")
        file.writeText("{}")
        assertThrows(org.json.JSONException::class.java) { PracticeShop(storage.root).update(null, product) }
        assertEquals("{}", file.readText())
    }

    @Test fun basketIsAtomicAndReportsOneReceiptWithDatedReturns() {
        val shop = PracticeShop(storage.root)
        val other = product.copy(id = "two", name = "Shampoo", price = "3.00".toBigDecimal(), stock = 1)
        shop.update(null, product)
        shop.update(null, other)
        val before = shop.read()
        assertThrows(IllegalArgumentException::class.java) {
            shop.checkout(mapOf(product to 2, other to 2), true, day)
        }
        assertEquals(before, shop.read())
        shop.checkout(mapOf(product to 2, other to 1), true, day)
        val sold = shop.read()
        assertEquals(listOf(3, 0), sold.products.map { it.stock })
        assertEquals("13.50", sold.receipts().single().card.toPlainString())
        val first = sold.sales.first()
        val changed = sold.products.first().copy(price = "9.00".toBigDecimal())
        shop.update(sold.products.first(), changed)
        shop.refund(first, 1, true, day.plusDays(2))
        assertThrows(IllegalArgumentException::class.java) { shop.refund(first, 1, true, day.plusDays(2)) }
        shop.refund(sold.sales.last(), 1, false, day.plusDays(1))
        val returned = PracticeShop(storage.root).read()
        assertEquals(listOf(4, 0), returned.products.map { it.stock })
        assertEquals("5.25", returned.receipts().single().cardLeft.toPlainString())
        val totals = PracticeLedger.totals(returned.receipts(), DiaryReporting.Window(day, day.plusDays(3))).single()
        assertEquals(1, totals.count)
        assertEquals("8.25", totals.cardRefunds.toPlainString())
        assertEquals("5.25", totals.net.toPlainString())
        val csv = requireNotNull(PracticeLedger.dailyCsv(returned.receipts(), DiaryReporting.Window(day, day.plusDays(3))))
        assertTrue(csv.contains(",1,0.00,13.50,13.50,0.00,0.00,13.50"))
        assertTrue(csv.contains(",0,0.00,0.00,0.00,0.00,5.25,-5.25"))
        assertThrows(IllegalArgumentException::class.java) { shop.refund(returned.sales.first(), 2, true, day.plusDays(3)) }
        assertEquals(returned, shop.read())
    }

    @Test fun olderCashSaleIsRefundableWithoutLosingHistory() {
        val file = java.io.File(storage.root, "practice-shop-v1.json")
        file.writeText("""{"products":[{"id":"a","name":"Oil","price":"3.50","stock":0,"threshold":1}],
            "sales":[{"id":"old","day":"2026-12-11","product":"a","name":"Oil","price":"3.50","quantity":1,"card":false}]}""")
        val shop = PracticeShop(storage.root)
        val line = shop.read().sales.single()
        assertThrows(IllegalArgumentException::class.java) { shop.refund(line, 1, true, day.minusDays(1)) }
        shop.refund(line, 1, true, day)
        val result = shop.read()
        assertEquals(1, result.products.single().stock)
        assertEquals("3.50", result.receipts().single().refunds.single().cash.toPlainString())
        assertEquals(0L, result.sales.single().remaining)
        assertThrows(IllegalArgumentException::class.java) { shop.refund(result.sales.single(), 1, true, day) }
    }

    @Test fun profitUsesSaleCostAndOnlyRestockedReturnsReverseIt() {
        val shop = PracticeShop(storage.root)
        val item = product.copy(cost = "2.10".toBigDecimal())
        shop.update(null, item)
        shop.sell(item, 3, false, day)
        val current = shop.read().products.single()
        shop.update(current, current.copy(cost = "4.50".toBigDecimal()))
        val next = day.plusDays(1)
        shop.refund(shop.read().sales.single(), 1, true, next)
        shop.refund(shop.read().sales.single(), 1, false, next)
        val state = PracticeShop(storage.root).read()
        val initial = state.profit(DiaryReporting.Window(day, next))
        assertEquals("6.30", initial.costOfSales?.toPlainString())
        assertEquals("9.45", initial.gross?.toPlainString())
        assertEquals("60.00", initial.margin?.toPlainString())
        val refunds = state.profit(DiaryReporting.Window(next, next.plusDays(1)))
        assertEquals("-10.50", refunds.netSales.toPlainString())
        assertEquals("-2.10", refunds.costOfSales?.toPlainString())
        assertEquals("-8.40", refunds.gross?.toPlainString())
        assertNull(refunds.margin)
        assertEquals("1.05", state.profit(DiaryReporting.Window(day, next.plusDays(1))).gross?.toPlainString())
    }

    @Test fun missingCostsRemainUnknownAndExplicitZeroIsValid() {
        val shop = PracticeShop(storage.root)
        shop.update(null, product)
        shop.sell(product, 1, true, day)
        val old = shop.read().products.single()
        val free = old.copy(cost = "0.00".toBigDecimal())
        shop.update(old, free)
        shop.sell(free, 1, true, day.plusDays(1))
        val state = shop.read()
        val combined = state.profit(DiaryReporting.Window(day, day.plusDays(2)))
        assertEquals(1, combined.missingLines)
        assertNull(combined.gross)
        assertNull(combined.margin)
        assertEquals("100.00", state.profit(DiaryReporting.Window(day.plusDays(1), day.plusDays(2))).margin?.toPlainString())
        assertThrows(IllegalArgumentException::class.java) { product.copy(cost = "-1.00".toBigDecimal()) }
    }

    @Test fun catalogueSearchPreservesLeadingZerosAndRejectsReusedBarcodes() {
        val shop = PracticeShop(storage.root)
        val first = product.copy(category = "Hair Care", barcode = "00123456")
        shop.update(null, first)
        val second = first.copy(id = "other", name = "Oil 00123456")
        assertThrows(IllegalArgumentException::class.java) { shop.update(null, second) }
        assertThrows(IllegalArgumentException::class.java) { first.copy(barcode = "12ax34") }
        shop.update(null, second.copy(barcode = "12345678"))
        val state = PracticeShop(storage.root).read()
        assertEquals(listOf(first), state.search("00123456"))
        assertEquals(listOf(first), state.search("condit"))
        assertEquals(2, state.search("HAIR care").size)
        assertTrue(state.search("missing").isEmpty())
    }
    @Test fun stockLogTracksOnlyPhysicalChangesAcrossReopens() {
        val shop = PracticeShop(storage.root)
        shop.update(null, product)
        val delivered = product.copy(stock = 9)
        shop.update(product, delivered, PracticeShop.Reason.DELIVERY)
        val reduced = delivered.copy(stock = 8)
        shop.update(delivered, reduced, PracticeShop.Reason.LOSS)
        val repriced = reduced.copy(price = "5.00".toBigDecimal())
        shop.update(reduced, repriced)
        shop.sell(repriced, 3, true, day)
        shop.refund(shop.read().sales.single(), 1, false, day)
        shop.refund(shop.read().sales.single(), 2, true, day)
        val state = PracticeShop(storage.root).read()
        assertEquals(listOf(0, 5, 9, 8, 5), state.movements.map { it.before })
        assertEquals(listOf(5, 9, 8, 5, 7), state.movements.map { it.after })
        assertEquals(listOf("OPENING", "DELIVERY", "LOSS", "SALE", "RETURN"), state.movements.map { it.reason.name })
        assertEquals(state.sales.single().orderId, state.movements.last().order)
        assertEquals(7, state.products.single().stock)
        assertThrows(IllegalArgumentException::class.java) {
            shop.update(state.products.single(), repriced, PracticeShop.Reason.LOSS)
        }
        assertEquals(state, shop.read())
    }

    @Test fun valuationSeparatesMissingCostFromFreeStock() {
        val shop = PracticeShop(storage.root)
        shop.update(null, product)
        val other = product.copy(id = "two", name = "Oil", stock = 2, cost = "2.25".toBigDecimal())
        shop.update(null, other)
        val partial = shop.read().valuation()
        assertEquals(7L, partial.units)
        assertEquals("36.75", partial.retail.toPlainString())
        assertEquals(5L, partial.missingUnits)
        assertEquals("4.50", partial.knownCost.toPlainString())
        assertNull(partial.totalCost)
        shop.update(product, product.copy(cost = "0.00".toBigDecimal()))
        assertEquals("4.50", shop.read().valuation().totalCost?.toPlainString())
    }

    @Test fun inconsistentBalancesBlockFurtherStockChanges() {
        val shop = PracticeShop(storage.root)
        shop.update(null, product)
        val file = java.io.File(storage.root, "practice-shop-v1.json")
        val json = org.json.JSONObject(file.readText())
        json.getJSONArray("movements").getJSONObject(0).put("after", 7)
        val damaged = json.toString()
        file.writeText(damaged)
        assertThrows(IllegalArgumentException::class.java) { shop.sell(product, 1, false, day) }
        assertEquals(damaged, file.readText())
    }

    private val supplier = PracticeShop.Supplier("vendor", "Test Supplies", "Sample contact")

    @Test fun partialDeliveryUpdatesStockOnceAndPreservesOrdersAcrossSalesAndRefunds() {
        val shop = PracticeShop(storage.root)
        shop.update(null, product)
        shop.saveSupplier(null, supplier)
        shop.order(supplier, product, 7)
        val order = shop.read().orders.single()
        assertEquals(5, shop.read().products.single().stock)
        shop.receive(order, 3)
        val partial = PracticeShop(storage.root).read()
        assertEquals(4L, partial.outstanding(product))
        assertEquals(8, partial.products.single().stock)
        assertEquals(order.id, partial.movements.last().order)
        assertThrows(IllegalArgumentException::class.java) { shop.receive(order, 3) }
        assertThrows(IllegalArgumentException::class.java) { shop.receive(partial.orders.single(), 5) }
        assertEquals(partial, shop.read())
        shop.sell(partial.products.single(), 1, false)
        shop.refund(shop.read().sales.single(), 1, true)
        shop.receive(partial.orders.single(), 4)
        val complete = shop.read()
        assertEquals(12, complete.products.single().stock)
        assertEquals(0L, complete.outstanding(product))
        assertEquals(7, complete.orders.single().received)
        assertEquals(supplier, complete.suppliers.single())
        assertThrows(IllegalArgumentException::class.java) { shop.receive(complete.orders.single(), 1) }
        assertThrows(IllegalArgumentException::class.java) { shop.cancelBalance(complete.orders.single()) }
    }

    @Test fun cancellationPreservesDeliveredUnitsAndSupplierEditsPreserveReferences() {
        val shop = PracticeShop(storage.root)
        shop.update(null, product)
        shop.saveSupplier(null, supplier)
        assertThrows(IllegalArgumentException::class.java) {
            shop.saveSupplier(null, supplier.copy(id = "duplicate", name = "TEST SUPPLIES"))
        }
        assertThrows(IllegalArgumentException::class.java) { shop.order(supplier, product, 0) }
        shop.order(supplier, product, 9)
        shop.receive(shop.read().orders.single(), 2)
        shop.cancelBalance(shop.read().orders.single())
        shop.saveSupplier(supplier, supplier.copy(name = "Updated"))
        val state = shop.read()
        assertEquals(7, state.products.single().stock)
        assertEquals(0L, state.outstanding(product))
        assertTrue(state.orders.single().cancelled)
        assertEquals(state.suppliers.single().id, state.orders.single().supplierId)
        assertThrows(IllegalArgumentException::class.java) { shop.receive(state.orders.single(), 1) }
        assertTrue(state.receipts().isEmpty())
    }

    @Test fun inconsistentDeliveryHistoryBlocksChanges() {
        val shop = PracticeShop(storage.root)
        shop.update(null, product)
        shop.saveSupplier(null, supplier)
        shop.order(supplier, product, 2)
        val file = java.io.File(storage.root, "practice-shop-v1.json")
        val data = org.json.JSONObject(file.readText())
        data.getJSONArray("orders").getJSONObject(0).put("received", 1)
        val damaged = data.toString()
        file.writeText(damaged)
        assertThrows(IllegalArgumentException::class.java) { shop.update(product, product.copy(stock = 6)) }
        assertEquals(damaged, file.readText())
    }

    @Test fun groupedOrderSnapshotsCostsAndTracksEachDeliveryIndependently() {
        val shop = PracticeShop(storage.root)
        shop.saveSupplier(null, supplier)
        val first = product.copy(cost = "2.25".toBigDecimal(), stock = 0)
        val second = product.copy(id = "two", name = "Oil", cost = "4.50".toBigDecimal())
        shop.update(null, first)
        shop.update(null, second)
        assertEquals(3, shop.read().suggested(first))
        shop.order(supplier, linkedMapOf(first to 4, second to 2))
        val ordered = shop.read()
        val group = ordered.groups.single()
        assertEquals(2, group.lines.size)
        assertEquals(0, ordered.suggested(first))
        assertEquals("18.00", group.orderedCost?.toPlainString())
        assertEquals(0, ordered.products.first().stock)
        shop.update(first, first.copy(cost = "9.00".toBigDecimal()))
        shop.receive(group.lines.first(), 1)
        shop.receive(group.lines.last(), 2)
        val partial = shop.read().groups.single()
        assertEquals("11.25", partial.receivedCost?.toPlainString())
        assertEquals("6.75", partial.outstandingCost?.toPlainString())
        assertEquals(3L, partial.outstanding)
        shop.cancelBalance(partial.lines.first())
        val state = PracticeShop(storage.root).read()
        assertEquals(2, state.suggested(state.products.first()))
        assertEquals(listOf(1, 7), state.products.map { it.stock })
        assertEquals("18.00", state.groups.single().orderedCost?.toPlainString())
        assertEquals("0.00", state.groups.single().outstandingCost?.toPlainString())
        assertFalse(state.orders.last().cancelled)
        assertTrue(state.receipts().isEmpty())
    }

    @Test fun invalidLineBlocksWholeOrderAndMissingCostsStayUnknown() {
        val shop = PracticeShop(storage.root)
        shop.saveSupplier(null, supplier)
        val other = product.copy(id = "extra", name = "Oil", cost = "0.00".toBigDecimal())
        shop.update(null, product)
        shop.update(null, other)
        assertThrows(IllegalArgumentException::class.java) {
            shop.order(supplier, linkedMapOf(product to 2, other to 0))
        }
        assertTrue(shop.read().orders.isEmpty())
        shop.order(supplier, linkedMapOf(product to 2, other to 1))
        val group = shop.read().groups.single()
        assertNull(group.orderedCost)
        assertNull(group.outstandingCost)
        shop.receive(group.lines.last(), 1)
        assertEquals("0.00", shop.read().groups.single().receivedCost?.toPlainString())
        shop.receive(group.lines.first(), 1)
        assertNull(shop.read().groups.single().receivedCost)
    }

    @Test fun oldOrderKeepsItsOriginalReferenceWithoutAssumingACost() {
        val shop = PracticeShop(storage.root)
        shop.saveSupplier(null, supplier)
        shop.update(null, product)
        shop.order(supplier, product, 1)
        val file = java.io.File(storage.root, "practice-shop-v1.json")
        val json = org.json.JSONObject(file.readText())
        json.getJSONArray("orders").getJSONObject(0).remove("reference")
        file.writeText(json.toString())
        val old = shop.read().orders.single()
        assertEquals(old.id, old.reference)
        assertNull(old.unitCost)
        shop.receive(old, 1)
        assertEquals(0L, shop.read().groups.single().outstanding)
    }

    @Test fun deliveryReportsSplitMonthsAndPreserveUnknownCosts() {
        val next = day.plusMonths(1)
        val other = product.copy(id = "two", name = "Oil", stock = 1)
        val first = PracticeShop.Purchase("a", day, supplier.id, product.id, 5, 3, true,
            reference = "group", unitCost = "1.25".toBigDecimal())
        val second = PracticeShop.Purchase("b", day, supplier.id, other.id, 2, 1, reference = "group")
        val log = listOf(
            PracticeShop.Movement(product.id, product.name, day, 2, 4, PracticeShop.Reason.PURCHASE, "a"),
            PracticeShop.Movement(product.id, product.name, next, 4, 5, PracticeShop.Reason.PURCHASE, "a"),
            PracticeShop.Movement(other.id, other.name, next, 0, 1, PracticeShop.Reason.PURCHASE, "b"))
        val reports = ShopReports(PracticeShop.State(listOf(product, other), emptyList(), log,
            listOf(supplier), listOf(first, second)))
        val months = reports.monthly()
        assertEquals(2, months.size)
        assertNull(months.first().total)
        assertEquals("2.50", months.last().total?.toPlainString())
        assertTrue(requireNotNull(reports.csv(ShopReports.Report.MONTHS)).contains("\"2027-01\",2,1,1.25,Unknown"))
        val suppliers = requireNotNull(reports.csv(ShopReports.Report.SUPPLIERS))
        assertTrue(suppliers.contains("\"Test Supplies\",1,7,4,1,2,Unknown,Unknown"))
        assertFalse(suppliers.contains(supplier.contact))
        val orders = requireNotNull(reports.csv(ShopReports.Report.ORDERS))
        assertTrue(orders.contains(",5,3,0,2,1.25,6.25,3.75,0.00"))
        assertFalse(orders.contains(supplier.contact))
    }

    @Test fun stockCsvQuotesLabelsAndProtectsSpreadsheetCells() {
        val item = product.copy(name = "  =SUM(1,2)", category = "Hair \"care\"", cost = "2.10".toBigDecimal())
        val reports = ShopReports(PracticeShop.State(listOf(item), emptyList()))
        val csv = requireNotNull(reports.csv(ShopReports.Report.STOCK))
        assertTrue(csv.contains("\"'  =SUM(1,2)\""))
        assertTrue(csv.contains("\"Hair \"\"care\"\"\""))
        assertTrue(csv.endsWith(",5.25,2.10,26.25,10.50\r\n"))
        val empty = ShopReports(PracticeShop.State(emptyList(), emptyList()))
        ShopReports.Report.values().forEach { assertNull(empty.csv(it)) }
    }

    @Test fun performanceRanksByNetUnitsThenSalesAndCountsPriorPeriodRefunds() {
        val other = product.copy(id = "b", name = "Oil")
        val third = product.copy(id = "c", name = "Cream")
        fun sale(id: String, item: PracticeShop.Product, ago: Long, units: Int, price: String) =
            PracticeShop.Sale(id, day.minusDays(ago), item.id, item.name, price.toBigDecimal(), units, false,
                cost = "1.00".toBigDecimal())
        val sales = listOf(sale("a1", product, 29, 3, "5.00"),
            sale("a2", product, 30, 10, "2.00").copy(returns = listOf(PracticeShop.Return(day, 1, true))),
            sale("b1", other, 0, 2, "7.00"), sale("c1", third, 0, 3, "2.00"),
            sale("future", product, -1, 20, "5.00"))
        val state = PracticeShop.State(listOf(product, other, third), sales)
        val reports = ShopReports(state)
        val rows = reports.performance(day)
        assertEquals(listOf("c", "b", "id"), rows.map { it.product.id })
        assertEquals(3L, rows.last().sold)
        assertEquals(1L, rows.last().returned)
        assertEquals("13.00", rows.last().profit.netSales.toPlainString())
        assertEquals("11.00", rows.last().profit.gross?.toPlainString())
        val overall = state.profit(DiaryReporting.Window(day.minusDays(29), day.plusDays(1)))
        assertEquals(overall.gross, rows.sumOf { requireNotNull(it.profit.gross) })
        val csv = requireNotNull(reports.csv(ShopReports.Report.PERFORMANCE, day))
        assertTrue(csv.contains(",3,1,2,13.00,11.00,84.62,"))
    }

    @Test fun slowStockRequiresEvidenceOfContinuousAvailability() {
        val old = day.minusDays(30)
        fun score(stock: Int, events: List<PracticeShop.Movement>, units: Int = 0): ShopReports.Availability {
            val sales = if (units == 0) emptyList() else listOf(
                PracticeShop.Sale("line", day, product.id, product.name, product.price, units, false))
            return ShopReports(PracticeShop.State(listOf(product.copy(stock = stock)), sales, events))
                .performance(day).single().status
        }
        val opening = PracticeShop.Movement(product.id, product.name, old, 0, 5, PracticeShop.Reason.OPENING)
        val gap = opening.copy(day = day.minusDays(6), before = 5, after = 0, reason = PracticeShop.Reason.LOSS)
        val delivery = opening.copy(day = day, reason = PracticeShop.Reason.DELIVERY)
        assertEquals(ShopReports.Availability.LIMITED, score(5, emptyList()))
        assertEquals(ShopReports.Availability.LIMITED, score(5, listOf(opening.copy(day = day))))
        assertEquals(ShopReports.Availability.EMPTY, score(0, listOf(opening, gap)))
        assertEquals(ShopReports.Availability.GAP, score(5, listOf(opening, gap, delivery)))
        assertEquals(ShopReports.Availability.SLOW, score(5, listOf(opening)))
        assertEquals(ShopReports.Availability.SLOW, score(5, listOf(opening), 1))
        assertEquals(ShopReports.Availability.ACTIVE, score(5, listOf(opening), 2))
    }

    @Test fun practiceInvoicePaymentsPersistAndStaySeparateFromSalesAndStock() {
        val shop = PracticeShop(storage.root)
        shop.saveSupplier(null, supplier)
        shop.update(null, product)
        shop.order(supplier, product, 2)
        val original = shop.read()
        assertTrue(original.invoices.isEmpty())
        val date = LocalDate.now()
        val bill = PracticeShop.Invoice(supplier.id, "INV-10", date.minusDays(5), date,
            "30.10".toBigDecimal(), original.orders.single().reference)
        shop.addInvoice(bill)
        assertEquals("Due today", bill.status(date))
        val first = PracticeShop.Payment(date.minusDays(1), "10.05".toBigDecimal())
        shop.recordPayment(bill, first)
        val partial = PracticeShop(storage.root).read().invoices.single()
        assertEquals("20.05", partial.balance.toPlainString())
        assertEquals("Overdue", partial.status(date.plusDays(1)))
        assertEquals("Part paid", partial.status(date.minusDays(1)))
        assertThrows(IllegalArgumentException::class.java) { shop.recordPayment(bill, first) }
        assertThrows(IllegalArgumentException::class.java) {
            shop.recordPayment(partial, PracticeShop.Payment(date, "20.06".toBigDecimal()))
        }
        assertEquals(partial, shop.read().invoices.single())
        shop.recordPayment(partial, PracticeShop.Payment(date, partial.balance))
        shop.receive(original.orders.single(), 1)
        val result = shop.read()
        val paid = result.invoices.single()
        assertEquals("Paid", paid.status(date.plusDays(1)))
        assertEquals("0.00", paid.balance.toPlainString())
        assertEquals(2, paid.payments.size)
        assertEquals(6, result.products.single().stock)
        assertTrue(result.receipts().isEmpty())
        val csv = requireNotNull(ShopReports(result).csv(ShopReports.Report.INVOICES, date))
        assertTrue(csv.contains(",30.10,30.10,0.00,"))
        assertFalse(csv.contains(supplier.contact))
    }

    @Test fun supplierInvoiceOwnershipAndDatesAreValidated() {
        val shop = PracticeShop(storage.root)
        val other = supplier.copy(id = "second", name = "Other")
        shop.saveSupplier(null, supplier)
        shop.saveSupplier(null, other)
        shop.update(null, product)
        shop.order(supplier, product, 1)
        val date = LocalDate.now()
        val bill = PracticeShop.Invoice(supplier.id, "ABC", date, date, "5.00".toBigDecimal())
        shop.addInvoice(bill)
        assertThrows(IllegalArgumentException::class.java) { shop.addInvoice(bill.copy(number = "abc")) }
        assertThrows(IllegalArgumentException::class.java) { bill.copy(due = date.minusDays(1)) }
        assertThrows(IllegalArgumentException::class.java) {
            shop.addInvoice(bill.copy(supplierId = other.id, order = shop.read().orders.single().reference))
        }
        assertThrows(IllegalArgumentException::class.java) {
            shop.recordPayment(bill, PracticeShop.Payment(date.minusDays(1), bill.amount))
        }
        assertThrows(IllegalArgumentException::class.java) {
            shop.recordPayment(bill, PracticeShop.Payment(date.plusDays(1), bill.amount))
        }
        shop.addInvoice(bill.copy(supplierId = other.id))
        assertEquals(2, shop.read().invoices.size)
    }

    @Test fun dashboardUsesPaymentAndRefundDatesWithoutCountingVoidsOrInvoiceFaceValues() {
        val prior = day.minusMonths(1)
        val zero = "0.00".toBigDecimal()
        val service = PracticeLedger.Receipt("private-booking", "private-staff", prior,
            "30.00".toBigDecimal(), zero, listOf(PracticeLedger.Refund(day, "2.50".toBigDecimal(), zero)))
        val void = PracticeLedger.Receipt("void", "a", day, "50.00".toBigDecimal(), zero, voided = day)
        val sale = PracticeShop.Sale("sale", day, product.id, product.name, product.price, 2, true,
            cost = "2.00".toBigDecimal())
        val bill = PracticeShop.Invoice(supplier.id, "private-number", prior, day, "100.00".toBigDecimal(),
            payments = listOf(PracticeShop.Payment(prior, "5.00".toBigDecimal()), PracticeShop.Payment(day, "7.00".toBigDecimal())))
        val reports = ShopReports(PracticeShop.State(listOf(product), listOf(sale),
            suppliers = listOf(supplier), invoices = listOf(bill)))
        val services = listOf(service, void)
        val (now, before) = reports.comparison(services, day)
        assertEquals("25.00", before.cashFlow.toPlainString())
        assertEquals("-2.50", now.appointments.toPlainString())
        assertEquals("10.50", now.retail.toPlainString())
        assertEquals("6.50", now.retailProfit?.toPlainString())
        assertEquals("8.00", now.netReceipts.toPlainString())
        assertEquals("1.00", now.cashFlow.toPlainString())
        val csv = requireNotNull(reports.csv(ShopReports.Report.SUMMARY, day, services))
        assertEquals(13, csv.trim().lines().size)
        assertTrue(csv.contains(",0.00,10.50,2.50,-2.50,10.50,8.00,7.00,1.00,6.50,"))
        assertFalse(csv.contains("private"))
        assertFalse(csv.contains(supplier.name))
        val payments = requireNotNull(reports.csv(ShopReports.Report.PAYMENTS, day))
        assertEquals(3, payments.trim().lines().size)
        assertTrue(payments.lines()[1].endsWith(",7.00"))
        assertFalse(payments.contains(supplier.contact))
    }

    @Test fun comparisonCapsAtLeapDayAndExcludesLaterEntries() {
        val reports = ShopReports(PracticeShop.State(emptyList(), emptyList()))
        val march = LocalDate.parse("2024-03-31")
        val (now, before) = reports.comparison(emptyList(), march)
        assertEquals(LocalDate.parse("2024-03-01"), before.range.endExclusive)
        assertEquals(LocalDate.parse("2024-02-01"), before.range.start)
        assertEquals(0, now.entries)
        assertNull(reports.csv(ShopReports.Report.SUMMARY, march, emptyList()))
        val future = PracticeLedger.Receipt("future", "", march.plusDays(1), "1.00".toBigDecimal(), "0.00".toBigDecimal())
        assertNull(reports.csv(ShopReports.Report.SUMMARY, march, listOf(future)))
        val january = reports.comparison(emptyList(), LocalDate.parse("2025-01-04")).second
        assertEquals(LocalDate.parse("2024-12-05"), january.range.endExclusive)
    }

    @Test fun monthlyOverheadsClampWithoutDriftingAndOnlyRecordedPaymentsAffectReports() {
        val shop = PracticeShop(storage.root)
        val jan = java.time.YearMonth.of(2024, 1)
        val feb = jan.plusMonths(1)
        val march = feb.plusMonths(1)
        val rent = PracticeShop.Expense("rent", "private premises", PracticeShop.Category.RENT,
            jan.atEndOfMonth(), "50.25".toBigDecimal(), true)
        shop.addExpense(rent)
        assertEquals(feb.atEndOfMonth(), rent.due(feb))
        assertEquals(march.atEndOfMonth(), rent.due(march))
        assertNull(rent.due(jan.minusMonths(1)))
        assertNull(ShopReports(shop.read()).csv(ShopReports.Report.EXPENSES))
        shop.payExpense(rent, feb, march.atDay(2))
        assertThrows(IllegalArgumentException::class.java) { shop.payExpense(rent, feb, march.atDay(2)) }
        val saved = PracticeShop(storage.root).read().expenses.single()
        assertThrows(IllegalArgumentException::class.java) { shop.payExpense(saved, feb, march.atDay(3)) }
        assertThrows(IllegalArgumentException::class.java) { shop.stopExpense(saved, feb) }
        shop.stopExpense(saved, march)
        val state = shop.read()
        assertNull(state.expenses.single().due(march))
        val reports = ShopReports(state)
        val (now, prior) = reports.comparison(emptyList(), march.atEndOfMonth())
        assertEquals(0, prior.entries)
        assertEquals("-50.25", now.cashFlow.toPlainString())
        assertEquals("-50.25", now.operatingEstimate?.toPlainString())
        val csv = requireNotNull(reports.csv(ShopReports.Report.EXPENSES))
        assertTrue(csv.contains("2024-02-29"))
        assertTrue(csv.contains("2024-03-02"))
        assertFalse(csv.contains("private premises"))
    }

    @Test fun calendarSummaryDistinguishesSupplierCashOutFromCostOfSales() {
        val date = LocalDate.parse("2025-01-02")
        val month = java.time.YearMonth.from(date)
        val expense = PracticeShop.Expense("expense", "Utilities", PracticeShop.Category.UTILITIES,
            date, "2.00".toBigDecimal(), false, paid = mapOf(month to date))
        assertNull(expense.due(month.plusMonths(1)))
        val invoice = PracticeShop.Invoice(supplier.id, "vendor1", date, date, "20.00".toBigDecimal(),
            payments = listOf(PracticeShop.Payment(date, "10.00".toBigDecimal())))
        val sale = PracticeShop.Sale("sale", date, product.id, product.name, product.price, 2, true,
            cost = "1.50".toBigDecimal())
        val state = PracticeShop.State(listOf(product), listOf(sale), suppliers = listOf(supplier),
            invoices = listOf(invoice), expenses = listOf(expense))
        val reports = ShopReports(state)
        val current = reports.comparison(emptyList(), date).first
        assertEquals("-1.50", current.cashFlow.toPlainString())
        assertEquals("5.50", current.operatingEstimate?.toPlainString())
        val csv = requireNotNull(reports.csv(ShopReports.Report.ANNUAL, date, emptyList()))
        assertEquals(3, csv.trim().lines().size)
        assertTrue(csv.contains("2024-12-31"))
        assertTrue(csv.contains(",10.00,-1.50,7.50,2.00,5.50,"))
        assertNull(ShopReports(state.copy(sales = listOf(sale.copy(cost = null))))
            .comparison(emptyList(), date).first.operatingEstimate)
    }

    @Test fun taxYearsSeparateAprilBoundaryAndExcludeFutureEntries() {
        val reports = ShopReports(PracticeShop.State(emptyList(), emptyList()))
        val start = LocalDate.parse("2026-04-06")
        fun entry(date: LocalDate, amount: String) = PracticeLedger.Receipt("private-$date", "staff",
            date, amount.toBigDecimal(), "0.00".toBigDecimal())
        val entries = listOf(entry(start.minusDays(1), "10.25"), entry(start, "12.75"),
            entry(start.plusDays(1), "99.00"), entry(start.minusYears(1), "1.00"))
        val years = reports.taxYears(entries, start)
        assertEquals("11.25", years.first().netReceipts.toPlainString())
        assertEquals("12.75", years.last().netReceipts.toPlainString())
        assertEquals(start, years.first().range.endExclusive)
        assertEquals(start.minusYears(1), reports.taxYears(entries, start.minusDays(1)).last().range.start)
        val csv = requireNotNull(reports.csv(ShopReports.Report.UK_TAX, start, entries))
        assertEquals(3, csv.trim().lines().size)
        assertTrue(csv.contains("2026-04-05"))
        assertFalse(csv.contains("private"))
        assertFalse(csv.contains("99.00"))
        val months = reports.trends(entries, start)
        assertEquals(6, months.size)
        assertEquals(LocalDate.parse("2025-11-01"), months.first().range.start)
        assertEquals(0, months.first().entries)
        assertEquals("23.00", months.last().cashFlow.toPlainString())
    }

    @Test fun remindersIncludeOnlyUnpaidOccurrencesAndRemainingInvoiceBalances() {
        val now = LocalDate.parse("2024-02-29")
        val jan = java.time.YearMonth.of(2024, 1)
        val rent = PracticeShop.Expense("rent", "Rent", PracticeShop.Category.RENT, jan.atEndOfMonth(),
            "100.00".toBigDecimal(), true, paid = mapOf(jan to jan.atEndOfMonth()))
        val cancelled = rent.copy(id = "stopped", end = jan.plusMonths(1))
        val bill = PracticeShop.Invoice(supplier.id, "partial", now.minusDays(8), now.minusDays(1),
            "50.00".toBigDecimal(), payments = listOf(PracticeShop.Payment(now.minusDays(2), "20.00".toBigDecimal())))
        val settled = bill.copy(number = "paid", amount = "20.00".toBigDecimal())
        val last = bill.copy(number = "edge", due = now.plusDays(14), payments = emptyList())
        val later = last.copy(number = "later", due = now.plusDays(15))
        val state = PracticeShop.State(emptyList(), emptyList(), suppliers = listOf(supplier),
            invoices = listOf(later, last, settled, bill), expenses = listOf(rent, cancelled))
        val reminders = ShopReports(state).reminders(now)
        assertEquals(listOf(now.minusDays(1), now, now.plusDays(14)), reminders.map { it.due })
        assertEquals(listOf("30.00", "100.00", "50.00"), reminders.map { it.amount.toPlainString() })
        assertTrue(reminders.none { it.description.contains(supplier.contact) })
    }

    @Test fun accountantZipReopensWithInclusiveDatesAndNoPrivateFields() {
        val end = day.plusDays(1)
        val zero = "0.00".toBigDecimal()
        val earlier = PracticeLedger.Receipt("private-booking", "private-staff", day.minusDays(1),
            "30.00".toBigDecimal(), zero, listOf(PracticeLedger.Refund(day, "1.00".toBigDecimal(), zero)))
        val service = PracticeLedger.Receipt("private-service", "", end, zero, "10.00".toBigDecimal())
        val sale = PracticeShop.Sale("private-sale", day, product.id, product.name, product.price, 2, true,
            cost = "1.00".toBigDecimal())
        val invoice = PracticeShop.Invoice(supplier.id, "private-invoice", day, end, "90.00".toBigDecimal(),
            payments = listOf(PracticeShop.Payment(day, "2.00".toBigDecimal()),
                PracticeShop.Payment(end.plusDays(1), "80.00".toBigDecimal())))
        val overhead = PracticeShop.Expense("private-id", "private-label", PracticeShop.Category.RENT,
            day, "3.00".toBigDecimal(), false, paid = mapOf(java.time.YearMonth.from(day) to end))
        val reports = ShopReports(PracticeShop.State(listOf(product), listOf(sale), suppliers = listOf(supplier),
            invoices = listOf(invoice), expenses = listOf(overhead)))
        val pack = requireNotNull(reports.accountantPack(listOf(earlier, service), day, end, end))
        val output = java.io.ByteArrayOutputStream()
        pack.writeZip(output)
        val files = mutableMapOf<String, String>()
        java.util.zip.ZipInputStream(output.toByteArray().inputStream()).use { zip ->
            while (true) {
                val entry = zip.nextEntry ?: break
                files[entry.name] = String(zip.readBytes(), Charsets.UTF_8)
            }
        }
        assertEquals(setOf("summary.csv", "appointments.csv", "retail.csv", "supplier-payments.csv",
            "overheads.csv", "README.txt"), files.keys)
        assertEquals(pack.files, files)
        assertTrue(files.getValue("summary.csv").contains("Recorded cash flow,14.50"))
        assertTrue(files.getValue("summary.csv").contains("Estimated operating result,14.50"))
        assertTrue(files.getValue("appointments.csv").contains(",-1.00"))
        assertFalse(files.getValue("supplier-payments.csv").contains("80.00"))
        for (value in listOf("private-", supplier.name, supplier.contact, product.name))
            assertFalse(files.values.any { it.contains(value) })
        assertEquals(pack.fingerprint(), requireNotNull(reports.accountantPack(listOf(earlier, service), day, end, end)).fingerprint())
        assertNotEquals(pack.fingerprint(), requireNotNull(reports.accountantPack(listOf(earlier), day, end, end)).fingerprint())
    }

    @Test fun customRangeRejectsInvalidDatesAndAllowsOneDay() {
        val reports = ShopReports(PracticeShop.State(emptyList(), emptyList()))
        val next = day.plusDays(1)
        assertThrows(IllegalArgumentException::class.java) { reports.accountantPack(emptyList(), next, day, next) }
        assertThrows(IllegalArgumentException::class.java) { reports.accountantPack(emptyList(), day, next, day) }
        assertNull(reports.accountantPack(emptyList(), day, day, day))
        val row = PracticeLedger.Receipt("a", "", day, "5.00".toBigDecimal(), "0.00".toBigDecimal())
        val pack = requireNotNull(reports.accountantPack(listOf(row), day, day, day))
        assertEquals("5.00", pack.totals.netReceipts.toPlainString())
        assertFalse("retail.csv" in pack.files)
        assertNull(reports.accountantPack(listOf(row.copy(voided = day)), day, day, day))
    }

    @Test fun profitabilitySeparatesPaidPayrollFromEstimatedStaffAndExcludesSupplierPayments() {
        val end = day.plusDays(1)
        val zero = "0.00".toBigDecimal()
        val earlier = PracticeLedger.Receipt("private-booking", "private-staff", day.minusDays(1),
            "30.00".toBigDecimal(), zero, listOf(PracticeLedger.Refund(day, "1.00".toBigDecimal(), zero)))
        val service = PracticeLedger.Receipt("private-service", "", end, zero, "10.00".toBigDecimal())
        val sale = PracticeShop.Sale("private-sale", day, product.id, product.name, product.price, 2, true,
            cost = "1.00".toBigDecimal())
        val invoice = PracticeShop.Invoice(supplier.id, "private-invoice", day, end, "90.00".toBigDecimal(),
            payments = listOf(PracticeShop.Payment(day, "2.00".toBigDecimal()),
                PracticeShop.Payment(end.plusDays(1), "80.00".toBigDecimal())))
        val overhead = PracticeShop.Expense("private-id", "private-label", PracticeShop.Category.RENT,
            day, "3.00".toBigDecimal(), false, paid = mapOf(java.time.YearMonth.from(day) to end))
        val payroll = overhead.copy(id = "pay", category = PracticeShop.Category.PAYROLL, amount = "5.00".toBigDecimal())
        val state = PracticeShop.State(listOf(product), listOf(sale), suppliers = listOf(supplier),
            invoices = listOf(invoice), expenses = listOf(overhead, payroll))
        val range = DiaryReporting.Window(day, end.plusDays(1))
        val staff = PracticeLedger.StaffCost("6.00".toBigDecimal(), 0L, PracticeLedger.Commission("1.00".toBigDecimal(), 0))
        fun report(rows: List<PracticeLedger.StaffCost>, shop: PracticeShop.State = state) =
            ShopReports(shop).profitability(listOf(earlier, service), range, rows)
        val result = report(listOf(staff))
        assertEquals("19.50", result.activity.netReceipts.toPlainString())
        assertEquals("14.50", result.beforeStaff?.toPlainString())
        assertEquals("9.50", result.afterPayroll?.toPlainString())
        assertEquals("7.50", result.afterStaff?.toPlainString())
        assertEquals("38.5", result.margin?.toPlainString())
        assertNull(report(emptyList()).afterStaff)
        assertNull(report(listOf(staff.copy(missingSeconds = 1L))).afterStaff)
        assertNull(report(listOf(staff.copy(commission = PracticeLedger.Commission(zero, 1)))).margin)
        val unknown = report(listOf(staff), state.copy(sales = listOf(sale.copy(cost = null))))
        assertNull(unknown.afterStaff)
        assertNull(unknown.afterPayroll)
        assertEquals(1, unknown.missingLines)
    }

    @Test fun profitTrendMatchesCalendarCutoffsAndExportsOnlyReviewedAggregates() {
        val now = java.time.ZonedDateTime.parse("2024-03-31T12:00:00Z")
        val current = now.toLocalDate()
        val prior = current.minusMonths(1)
        val sale = PracticeShop.Sale("private-sale", current, product.id, "private-product",
            product.price, 2, false, cost = "1.00".toBigDecimal())
        val wage = PracticeShop.Expense("private-pay", "private-label", PracticeShop.Category.PAYROLL,
            prior, "3.00".toBigDecimal(), true, paid = mapOf(java.time.YearMonth.from(prior) to prior,
                java.time.YearMonth.from(current) to current))
        val state = PracticeShop.State(listOf(product), listOf(sale, sale.copy(id = "old", orderId = "old",
            date = prior, quantity = 1)), expenses = listOf(wage))
        val ledger = PracticeLedger(storage.root)
        val reports = ShopReports(state)
        val trend = reports.profitTrend(ledger, now, 2)
        assertEquals(6, trend.rows.size)
        assertEquals(LocalDate.parse("2024-03-01"), trend.previous.activity.range.endExclusive)
        assertEquals("5.25", trend.revenueChange.toPlainString())
        assertEquals("4.25", trend.payrollChange?.toPlainString())
        assertNull(trend.staffChange)
        val csv = trend.csv()
        val lines = csv.trim().lines()
        assertEquals(7, lines.size)
        assertTrue(lines.all { it.split(",").size == 20 })
        assertTrue(lines[2].contains("2024-02-01,2024-02-29"))
        assertEquals("", lines[1].split(",")[12])
        assertEquals("5.50", lines[1].split(",")[15])
        assertFalse(csv.contains("private"))
        val partial = reports.profitTrend(ledger, now.minusDays(15), 2)
        assertEquals(LocalDate.parse("2024-02-17"), partial.previous.activity.range.endExclusive)
        assertEquals(0, partial.previous.activity.netReceipts.signum())
        val unknown = ShopReports(state.copy(sales = listOf(sale.copy(cost = null)))).profitTrend(ledger, now, 2)
        assertNull(unknown.payrollChange)
        assertEquals("", unknown.csv().lines()[1].split(",")[15])
        assertEquals(1, unknown.current.missingLines)
    }

    @Test fun forecastUsesMonthlyDueCostsOnceAndTargetsStaySeparate() {
        val now = java.time.ZonedDateTime.parse("2024-02-10T12:00:00Z")
        val date = now.toLocalDate()
        val month = java.time.YearMonth.from(date)
        val ledger = PracticeLedger(storage.root)
        ledger.setBusinessGoal(month, "200.00".toBigDecimal())
        ledger.setBusinessGoal(month.plusMonths(1), "350.00".toBigDecimal())
        val rent = PracticeShop.Expense("rent", "Rent", PracticeShop.Category.RENT, date,
            "30.00".toBigDecimal(), true, paid = mapOf(month to date))
        val payroll = rent.copy(id = "pay", category = PracticeShop.Category.PAYROLL,
            start = month.atEndOfMonth(), amount = "50.00".toBigDecimal(), paid = emptyMap())
        val sale = PracticeShop.Sale("order", date, product.id, product.name, "100.00".toBigDecimal(),
            1, true, cost = "25.00".toBigDecimal())
        val state = PracticeShop.State(listOf(product), listOf(sale), expenses = listOf(rent, payroll))
        val plan = ShopReports(state).forecast(PracticeLedger(storage.root), now)
        assertEquals("290.00", plan.revenue.toPlainString())
        assertEquals("5.27", plan.dailyGoal?.toPlainString())
        assertEquals("137.50", plan.profit?.toPlainString())
        assertEquals("106.67", plan.breakEven?.toPlainString())
        assertTrue(plan.scheduledPayroll)
        assertNull(ShopReports(state.copy(expenses = listOf(rent))).forecast(ledger, now).profit)
        assertNull(ShopReports(state.copy(sales = emptyList())).forecast(ledger, now).breakEven)
        assertNull(ShopReports(state.copy(sales = listOf(sale.copy(cost = null)))).forecast(ledger, now).profit)
        assertNull(ShopReports(state).forecast(ledger, now.plusDays(19)).dailyGoal)
        ledger.setBusinessGoal(month, null)
        assertEquals(setOf(month.plusMonths(1)), ledger.businessGoals().keys)
        assertThrows(IllegalArgumentException::class.java) { ledger.setBusinessGoal(month, "0".toBigDecimal()) }
    }

    @Test fun dashboardReconcilesForecastTargetsAndOutstandingPaymentCutoffs() {
        val now = java.time.ZonedDateTime.parse("2026-12-11T12:00:00Z")
        val ledger = PracticeLedger(storage.root)
        val sale = PracticeShop.Sale("sale", day, product.id, product.name, product.price, 2, true,
            cost = "2.00".toBigDecimal())
        val rent = PracticeShop.Expense("rent", "Rent", PracticeShop.Category.RENT, day.minusDays(1),
            "30.00".toBigDecimal(), false)
        val expenses = listOf(rent, rent.copy(id = "today", start = day),
            rent.copy(id = "last", start = day.plusDays(14)), rent.copy(id = "later", start = day.plusDays(15)),
            rent.copy(id = "paid", paid = mapOf(java.time.YearMonth.from(day) to day)))
        val shop = ShopReports(PracticeShop.State(listOf(product), listOf(sale), expenses = expenses))
        val first = shop.dashboard(ledger, now)
        assertNull(first.progress)
        assertEquals("30.00", first.overdue.toPlainString())
        assertEquals("60.00", first.upcoming.toPlainString())
        assertEquals(3, first.pending.size)
        ledger.setBusinessGoal(java.time.YearMonth.from(day), "10.00".toBigDecimal())
        val result = shop.dashboard(ledger, now)
        assertEquals("105.0", result.progress?.toPlainString())
        assertEquals("10.50", result.peak.toPlainString())
        assertEquals(shop.forecast(ledger, now), result.plan)
        assertEquals(result.trend.current.activity.netReceipts, result.plan.actual)
        assertNull(result.trend.current.afterStaff)
    }

    @Test fun linkedBasketsCountOnceAndLifetimeValueReflectsOnlyRefundsThroughReportDay() {
        val shop = PracticeShop(storage.root)
        val other = product.copy(id = "other", name = "Shampoo", price = "3.00".toBigDecimal())
        shop.update(null, product)
        shop.update(null, other)
        shop.checkout(mapOf(product to 2, other to 1), true, day, customerId = "a")
        val sold = shop.read()
        assertEquals("a", sold.receipts().single().customerId)
        assertThrows(IllegalArgumentException::class.java) {
            sold.copy(sales = listOf(sold.sales.first(), sold.sales.last().copy(customerId = "b")))
        }
        shop.refund(sold.sales.first(), 1, true, day.plusDays(1))
        shop.sell(shop.read().products.single { it.id == "other" }, 1, false, day, customerId = "b")
        val state = PracticeShop(storage.root).read()
        val reports = ShopReports(state)
        val zero = "0.00".toBigDecimal()
        val receipt = PracticeLedger.Receipt("booking", "staff", day, "10.00".toBigDecimal(), zero,
            listOf(PracticeLedger.Refund(day, "2.00".toBigDecimal(), zero)), customerId = "a")
        val services = listOf(receipt, receipt.copy(bookingId = "old", customerId = null),
            receipt.copy(bookingId = "void", refunds = emptyList(), voided = day))
        val (rows, excluded) = reports.purchases(services, setOf("a", "b"), day)
        assertEquals(1, excluded)
        assertEquals(2, rows.first().orders.size)
        assertEquals("21.50", rows.first().lifetime.toPlainString())
        assertEquals("3.00", rows.last().retail.toPlainString())
        val (later, skipped) = reports.purchases(services, setOf("a"), day.plusDays(1))
        assertEquals(2, skipped)
        assertEquals("16.25", later.single().lifetime.toPlainString())
        val single = state.sales.single { it.customerId == "b" }
        shop.refund(single, 1, false, day)
        val refunded = ShopReports(shop.read()).purchases(emptyList(), setOf("b"), day).first.single()
        assertEquals(0, refunded.orders.single().net.signum())
    }

    @Test fun practiceLoyaltyUsesCombinedNetValueAndPreservesRedeemedTerms() {
        val shop = PracticeShop(storage.root)
        shop.update(null, product)
        shop.sell(product, 1, true, day, customerId = "a")
        val ledger = PracticeLedger(storage.root)
        val zero = "0.00".toBigDecimal()
        val service = PracticeLedger.Receipt("service", "staff", day, "4.80".toBigDecimal(), zero, customerId = "a")
        ledger.save(service)
        val reward = PracticeLedger.Reward("Sample", 10)
        ledger.configureReward(reward, 0)
        fun state() = PracticeLedger(storage.root).loyalty(setOf("a"), day)
        assertEquals(10L, state().accounts.single().earned)
        assertThrows(IllegalArgumentException::class.java) { ledger.redeem("b", 1, day) }
        ledger.redeem("a", 1, day)
        assertThrows(IllegalArgumentException::class.java) { ledger.redeem("a", 1, day) }
        ledger.configureReward(PracticeLedger.Reward("Changed", 2), 2)
        assertEquals(reward, state().accounts.single().history.single().reward)
        assertEquals(0L, state().accounts.single().balance)
        shop.refund(shop.read().sales.single(), 1, true, day)
        assertEquals(-6L, state().accounts.single().balance)
        ledger.remove(service, day)
        assertEquals(-10L, state().accounts.single().balance)
        assertThrows(IllegalArgumentException::class.java) { ledger.redeem("a", 3, day) }
        assertThrows(IllegalArgumentException::class.java) { PracticeLedger.Reward("Invalid", 0) }
    }

    @Test fun serviceRefundBlocksRedemptionEvenWithPreviouslyEligibleBalance() {
        val ledger = PracticeLedger(storage.root)
        val zero = "0.00".toBigDecimal()
        val row = PracticeLedger.Receipt("one", "staff", day, "10.00".toBigDecimal(), zero, customerId = "a")
        ledger.save(row)
        ledger.configureReward(PracticeLedger.Reward("Reward", 10), 0)
        val before = ledger.loyalty(setOf("a"), day)
        ledger.refund(row, PracticeLedger.Refund(day, "0.01".toBigDecimal(), zero))
        assertThrows(IllegalArgumentException::class.java) { ledger.redeem("a", before.revision, day) }
        assertEquals(9L, ledger.loyalty(setOf("a"), day).accounts.single().balance)
    }

    @Test fun customerSegmentsRespectLinkedNetSpendDatesAndRefunds() {
        val shop = PracticeShop(storage.root)
        shop.update(null, product)
        shop.sell(product, 1, true, day, customerId = "a")
        val zero = "0.00".toBigDecimal()
        fun payment(id: String, age: Long) = PracticeLedger.Receipt("$id-$age", "staff", day.minusDays(age),
            "4.75".toBigDecimal(), zero, customerId = id)
        val rows = listOf(payment("a", 1), payment("b", 90), payment("c", 29), payment("d", 30),
            payment("c", 29).copy(bookingId = "second"), payment("unknown", 0), payment("a", -1),
            payment("b", 0).copy(refunds = listOf(PracticeLedger.Refund(day, "4.75".toBigDecimal(), zero))))
        fun groups() = ShopReports(shop.read()).segments(rows, setOf("a","b","c","d"), day, "10.00".toBigDecimal())
            .mapValues { (_, members) -> members.map { it.id }.toSet() }
        val before = groups()
        assertEquals(setOf("a"), before[ShopReports.Segment.VIP])
        assertEquals(setOf("a"), before[ShopReports.Segment.REPEAT])
        assertEquals(setOf("a"), before[ShopReports.Segment.SHOP])
        assertEquals(setOf("b"), before[ShopReports.Segment.LAPSED])
        assertEquals(setOf("c"), before[ShopReports.Segment.FIRST])
        assertEquals(setOf("b","c","d"), before[ShopReports.Segment.SERVICE])
        shop.refund(shop.read().sales.single(), 1, true, day)
        val after = groups()
        assertTrue(after.getValue(ShopReports.Segment.VIP).isEmpty())
        assertTrue(after.getValue(ShopReports.Segment.SHOP).isEmpty())
        assertEquals(setOf("a","c"), after[ShopReports.Segment.FIRST])
    }

    @Test fun offerPreviewUsesOnlyAFictionalNameAndValidatesLength() {
        for (segment in ShopReports.Segment.values()) {
            assertTrue(segment.preview(segment.sample).contains("Alex"))
            assertThrows(IllegalArgumentException::class.java) { segment.preview(" ") }
            assertThrows(IllegalArgumentException::class.java) { segment.preview("x".repeat(501)) }
        }
    }

    @Test fun practiceMarketingIsChannelSpecificAndWithdrawalSurvivesContactChanges() {
        val ledger = PracticeLedger(storage.root)
        val email = PracticeLedger.MarketingChannel.EMAIL
        val sms = PracticeLedger.MarketingChannel.SMS
        val source = PracticeLedger.MarketingSource.WRITTEN
        val grant = PracticeLedger.MarketingChoice.GRANTED
        val unknown = PracticeLedger.MarketingChoice.UNKNOWN
        val withdraw = PracticeLedger.MarketingChoice.WITHDRAWN
        val address = "sample@example.invalid"
        assertEquals(unknown, ledger.preferences().status("a", email, address))
        assertThrows(IllegalArgumentException::class.java) { ledger.recordPreference("a", null, address, grant, source, 0) }
        assertThrows(IllegalArgumentException::class.java) { ledger.recordPreference("a", sms, "", grant, source, 0) }
        ledger.recordPreference("a", email, address, grant, source, 0)
        val first = PracticeLedger(storage.root).preferences()
        assertEquals(grant, first.status("a", email, address))
        assertEquals(unknown, first.status("b", email, address))
        assertEquals(unknown, first.status("a", sms, address))
        assertEquals(unknown, first.status("a", email, "changed@example.invalid"))
        ledger.recordPreference("a", sms, "012345", grant, source, 1)
        ledger.recordPreference("a", null, "", withdraw, source, 2)
        val all = ledger.preferences()
        assertEquals(4, all.events.size)
        assertEquals(withdraw, all.status("a", sms, "987654"))
        assertEquals(withdraw, all.status("a", email, address))
        assertThrows(IllegalArgumentException::class.java) { ledger.recordPreference("a", email, address, grant, source, 2) }
        ledger.recordPreference("a", email, address, grant, source, 4)
        assertEquals(withdraw, ledger.preferences().status("a", sms, "012345"))
        assertEquals(source, first.events.single().source)
        val raw = storage.root.resolve("practice-marketing-preferences-v1.json").readText()
        assertFalse(raw.contains(address))
        assertFalse(raw.contains("\"012345\""))
    }

    @Test fun audienceCountsOnlyCurrentChannelOptInsAndBlocksSharedContactsOutsideSegment() {
        val ledger = PracticeLedger(storage.root)
        val email = PracticeLedger.MarketingChannel.EMAIL
        val sms = PracticeLedger.MarketingChannel.SMS
        val source = PracticeLedger.MarketingSource.PERSON
        val yes = PracticeLedger.MarketingChoice.GRANTED
        val no = PracticeLedger.MarketingChoice.WITHDRAWN
        ledger.recordPreference("a", email, "a@example.invalid", yes, source, 0)
        ledger.recordPreference("b", email, "b@example.invalid", yes, source, 1)
        ledger.recordPreference("c", email, "old@example.invalid", yes, source, 2)
        ledger.recordPreference("d", email, "", no, source, 3)
        ledger.recordPreference("a", sms, "07700 900123", yes, source, 4)
        val contacts = listOf("a" to "a@example.invalid", "b" to "b@example.invalid",
            "outside" to "B@EXAMPLE.INVALID", "c" to "changed@example.invalid",
            "d" to "", "e" to "invalid", "f" to "f@example.invalid")
        val members = setOf("a","b","c","d","e","f")
        val state = ledger.preferences()
        val result = state.audience(members, contacts, email, "Saved")
        assertEquals(PracticeLedger.Audience(6, 1, 1, 2, 1, 1, true), result)
        assertTrue(result.previewReady)
        assertFalse(state.audience(members, contacts, email, null).previewReady)
        val phones = listOf("a" to "07700 900123", "outside" to "+44 7700 900123")
        assertEquals(1, state.audience(setOf("a"), phones, sms, "Saved").shared)
        ledger.recordPreference("a", email, "", no, source, 5)
        val refreshed = PracticeLedger(storage.root).preferences()
        val after = refreshed.audience(members, contacts, email, "Saved")
        assertEquals(2, after.withdrawn)
        assertEquals(0, after.included)
        assertFalse(after.previewReady)
        assertTrue(refreshed.audience(setOf("a"), phones.take(1), sms, "Saved").previewReady)
    }

    @Test fun campaignCalendarPreservesDraftSnapshotsAndRejectsStaleAndFutureResults() {
        val ledger = PracticeLedger(storage.root)
        val plan = PracticeLedger.Campaign("one", day.plusDays(1), ShopReports.Segment.VIP,
            PracticeLedger.MarketingChannel.EMAIL, "Hi {name}")
        val result = PracticeLedger.PromotionResult(10, 3, "40.00".toBigDecimal(), "12.50".toBigDecimal())
        ledger.saveCampaign(null, plan, day)
        assertThrows(IllegalArgumentException::class.java) { ledger.saveCampaign(plan, plan.copy(result = result), day) }
        val moved = plan.copy(day = day, draft = "Updated")
        ledger.saveCampaign(plan, moved, day)
        assertThrows(IllegalArgumentException::class.java) { ledger.saveCampaign(plan, plan.copy(cancelled = true), day) }
        val recorded = moved.copy(result = result)
        ledger.saveCampaign(moved, recorded, day)
        val other = plan.copy(id = "two")
        ledger.saveCampaign(null, other, day)
        ledger.saveCampaign(other, other.copy(cancelled = true), day)
        val reopened = PracticeLedger(storage.root).campaigns()
        assertEquals(recorded, reopened.first())
        assertTrue(reopened.last().cancelled)
        assertEquals("30.0", result.conversion?.toPlainString())
        assertEquals("27.50", result.net.toPlainString())
        assertThrows(IllegalArgumentException::class.java) { ledger.saveCampaign(recorded, moved, day) }
        assertThrows(IllegalArgumentException::class.java) { ledger.saveCampaign(reopened.last(), other, day) }
        ledger.saveCampaign(recorded, recorded.copy(result = result.copy(converted = 4)), day)
        assertEquals(4, ledger.campaigns().first().result?.converted)
        assertTrue(ledger.read().isEmpty())
        assertThrows(IllegalArgumentException::class.java) { result.copy(converted = 11) }
        assertThrows(IllegalArgumentException::class.java) { result.copy(converted = 0) }
        assertNull(result.copy(reached = 0, converted = 0, revenue = "0.00".toBigDecimal()).conversion)
    }

    @Test fun followUpsUseLinkedDiaryDaysIgnoreRefundsAndPausePossibleBookings() {
        val zero = "0.00".toBigDecimal()
        val amount = "12.00".toBigDecimal()
        fun paid(key: String, customer: String = "a") =
            PracticeLedger.Receipt(key, "staff", day, amount, zero, customerId = customer)
        fun visit(key: String, ago: Long, name: String = "Paid") =
            PracticeLedger.DiaryVisit(key, name, day.minusDays(ago))
        val visits = listOf(visit("first", 170), visit("second", 142), visit("third", 42),
            visit("fourth", 14), visit("same", 14), visit("void", 2), visit("refund", 1),
            visit("single", 42), visit("possible", -2, "  JO   SMITH "), visit("unpaid", 3))
        val receipts = listOf(paid("first"), paid("second"), paid("third"), paid("fourth"), paid("same"),
            paid("void").copy(voided = day), paid("refund").copy(refunds = listOf(PracticeLedger.Refund(day, amount, zero))),
            paid("single", "b"), paid("missing"), paid("unpaid").copy(customerId = null))
        val names = mapOf("a" to "Jo Smith", "b" to "Other")
        val rows = PracticeLedger.followUps(receipts, visits, names, day)
        assertEquals(2, rows.size)
        val a = rows.single { it.id == "a" }
        assertEquals(28L, a.interval)
        assertEquals(day.plusDays(14), a.due)
        assertTrue(a.possibleBooking)
        assertFalse(a.ready(a.due))
        val b = rows.single { it.id == "b" }
        assertTrue(b.ready(day))
        assertFalse(b.estimated)
        assertFalse(b.ready(day.minusDays(1)))
        assertEquals(day.minusDays(12), PracticeLedger.followUps(receipts, visits, names, day, 30).first().due)
        assertTrue(PracticeLedger.followUps(receipts, visits + visit("single", 4), names, day).none { it.id == "b" })
        assertThrows(IllegalArgumentException::class.java) { PracticeLedger.followUps(receipts, visits, names, day, 0) }
    }

    @Test fun cancellationMatchesOnlyFutureSlotsContainedWithinFreedStaffTime() {
        val vacancy = PracticeLedger.Vacancy(day.toString(), "10:00", 60, "staff")
        val now = day.atTime(9, 30)
        val slot = AvailabilityEngine.Slot(day.toString(), "10:15", "staff", "cut", 45)
        fun fits(candidate: AvailabilityEngine.Slot) = vacancy.fits(day.toString(), "09:00", candidate, now)
        assertTrue(fits(slot))
        assertTrue(fits(slot.copy(time = "10:00", durationMinutes = 60)))
        assertFalse(fits(slot.copy(time = "09:45")))
        assertFalse(fits(slot.copy(durationMinutes = 46)))
        assertFalse(fits(slot.copy(durationMinutes = 0)))
        assertFalse(fits(slot.copy(staffId = "other")))
        assertFalse(fits(slot.copy(date = day.plusDays(1).toString())))
        assertFalse(vacancy.fits(day.toString(), "10:30", slot, now))
        assertFalse(vacancy.fits(day.toString(), "10:15", slot, day.atTime(10, 15)))
        assertFalse(vacancy.fits(day.toString(), "invalid", slot, now))
    }

    @Test fun depositsAndInstalmentsKeepIndependentDatesRefundsAndBalanceLimits() {
        val ledger = PracticeLedger(storage.root)
        val zero = "0.00".toBigDecimal()
        val price = "30.00".toBigDecimal()
        val first = PracticeLedger.Receipt("booking", "staff", day, "10.00".toBigDecimal(), zero, customerId = "customer")
        ledger.instalment(first, price, emptyList(), true)
        val prior = ledger.read()
        assertTrue(prior.single().deposit)
        assertThrows(IllegalArgumentException::class.java) { ledger.save(first) }
        assertThrows(IllegalArgumentException::class.java) { ledger.instalment(first, price, emptyList(), false) }
        assertThrows(IllegalArgumentException::class.java) { ledger.instalment(first, price, prior, true) }
        assertThrows(IllegalArgumentException::class.java) { ledger.instalment(first.copy(customerId = "other"), price, prior, false) }
        assertThrows(IllegalArgumentException::class.java) { ledger.instalment(first.copy(cash = price), price, prior, false) }
        val second = first.copy(date = day.plusDays(1), cash = zero, card = "20.00".toBigDecimal())
        ledger.instalment(second, price, prior, false)
        val paid = PracticeLedger(storage.root).read()
        assertEquals(2, paid.map { it.paymentId }.distinct().size)
        assertEquals(price, paid.sumOf { it.cashLeft + it.cardLeft })
        assertThrows(IllegalArgumentException::class.java) { ledger.instalment(second, price, paid, false) }
        ledger.refund(paid.first(), PracticeLedger.Refund(day.plusDays(2), first.cash, zero))
        val after = ledger.read()
        assertEquals(second.card, after.sumOf { it.cashLeft + it.cardLeft })
        val refundDay = DiaryReporting.Window(day.plusDays(2), day.plusDays(3))
        assertEquals("-10.00", PracticeLedger.totals(after, refundDay).single().net.toPlainString())
        assertEquals(1, PracticeLedger.totals(after, DiaryReporting.Window(day, day.plusDays(1))).single().count)
        ledger.remove(after.last(), day.plusDays(2))
        assertEquals(0, ledger.read().single().cashLeft.signum())
        assertEquals(2, ledger.history().size)
    }

    @Test fun splitServicePaymentsReconcileAcrossCustomerReportsLoyaltyAndCashDates() {
        val ledger = PracticeLedger(storage.root)
        val zero = "0.00".toBigDecimal()
        val total = "30.00".toBigDecimal()
        val ids = setOf("a")
        val firstDay = day.minusDays(90)
        val deposit = PracticeLedger.Receipt("booking", "staff", firstDay, "10.40".toBigDecimal(), zero, customerId = "a")
        ledger.instalment(deposit, total, emptyList(), true)
        ledger.instalment(deposit.copy(date = day, cash = zero, card = "19.60".toBigDecimal()), total, ledger.read(), false)
        val reports = ShopReports(PracticeShop(storage.root).read())
        val rows = ledger.read()
        val retention = PracticeLedger.retention(rows, ids, day)
        assertEquals(0, retention.returning)
        assertEquals(1, retention.previous)
        assertEquals(0, retention.retained)
        assertEquals(1, retention.customers.single().days)
        assertEquals(total, retention.customers.single().value)
        val order = reports.purchases(rows.reversed(), ids, day).first.single().orders.single()
        assertEquals(firstDay, order.day)
        assertTrue(order.description.contains("Deposit"))
        assertTrue(order.description.contains(day.toString()))
        assertEquals(total, order.net)
        assertTrue(reports.segments(rows, ids, day, total).getValue(ShopReports.Segment.REPEAT).isEmpty())
        assertEquals(30L, ledger.loyalty(ids, day).accounts.single().earned)
        assertEquals("19.60", PracticeLedger.totals(rows, DiaryReporting.Window(day, day.plusDays(1))).single().net.toPlainString())
        assertEquals(deposit.cash, reports.purchases(rows, ids, firstDay).first.single().lifetime)
        ledger.refund(rows.first(), PracticeLedger.Refund(day, deposit.cash, zero))
        assertEquals(19L, ledger.loyalty(ids, day).accounts.single().earned)
        assertEquals("19.60", reports.purchases(ledger.read(), ids, day).first.single().lifetime.toPlainString())
        ledger.save(deposit.copy(bookingId = "another", date = day))
        val updated = PracticeLedger.retention(ledger.read(), ids, day)
        assertEquals(1, updated.retained)
        assertEquals(1, updated.returning)
        assertEquals(2, reports.purchases(ledger.read(), ids, day).first.single().orders.size)
    }

    @Test fun practicePolicyCalculatesShortfallsNoticeBoundariesAndRefundReview() {
        val rule = PracticeLedger.BookingPolicy(25, 24, true)
        val start = java.time.Instant.parse("2026-12-12T12:00:00Z")
        val zero = "0.00".toBigDecimal()
        val price = "30.02".toBigDecimal()
        assertEquals("7.51", rule.required(price).toPlainString())
        assertEquals("2.51", rule.shortfall(price, "5.00".toBigDecimal()).toPlainString())
        assertEquals(zero, rule.shortfall(price, price))
        assertEquals("On time", rule.notice(start, start.minusSeconds(86400)))
        assertEquals("Late", rule.notice(start, start.minusSeconds(86399)))
        assertFalse(rule.canMarkAbsent(start, 60, start.plusSeconds(3599)))
        assertTrue(rule.canMarkAbsent(start, 60, start.plusSeconds(3600)))
        assertFalse(rule.canMarkAbsent(null, 60, start))
        assertFalse(rule.canMarkAbsent(start, 0, start))
        val deposit = PracticeLedger.Receipt("appointment", "", day, "7.51".toBigDecimal(), zero,
            paymentId = "first", agreed = price, deposit = true)
        val part = deposit.copy(paymentId = "second", deposit = false,
            refunds = listOf(PracticeLedger.Refund(day, "2.00".toBigDecimal(), zero)))
        val rows = listOf(deposit, part, deposit.copy(paymentId = "void", voided = day))
        assertEquals("5.51", rule.suggestedRefund(rows, "Late")?.toPlainString())
        assertEquals("13.02", rule.suggestedRefund(rows, "On time")?.toPlainString())
        assertNull(rule.suggestedRefund(rows, rule.notice(null, start)))
        assertEquals("13.02", PracticeLedger.BookingPolicy().suggestedRefund(rows, "Late")?.toPlainString())
        assertThrows(IllegalArgumentException::class.java) { PracticeLedger.BookingPolicy(101, 24) }
        assertThrows(IllegalArgumentException::class.java) { PracticeLedger.BookingPolicy(50, -1) }
    }

    @Test fun reconciliationFindsWrongOrderEvenWhenClosingStockIsCorrect() {
        val shop = PracticeShop(storage.root)
        val item = product.copy(cost = "2.00".toBigDecimal())
        shop.update(null, item)
        shop.sell(item, 3, true, day)
        shop.refund(shop.read().sales.single(), 1, true, day)
        shop.refund(shop.read().sales.single(), 1, false, day)
        val state = shop.read()
        val report = ShopReports(state).reconcileShop(day)
        assertTrue(report.salesAgree)
        assertEquals("5.25", report.receiptNet.toPlainString())
        assertEquals("1.25", report.profit.gross?.toPlainString())
        assertTrue(report.differences.isEmpty())
        assertEquals(0, report.missingOpening)
        val wrong = state.copy(movements = state.movements.map {
            if (it.reason == PracticeShop.Reason.RETURN) it.copy(order = "wrong") else it
        })
        assertEquals(2, ShopReports(wrong).reconcileShop(day).differences.size)
        assertEquals(1, ShopReports(state.copy(movements = emptyList())).reconcileShop(day).missingOpening)
        assertEquals(state, shop.read())
    }

    @Test fun supplierCutoffReconcilesRemindersInvoiceExportAndCashFlow() {
        val bill = PracticeShop.Invoice(supplier.id, "cutoff", day.minusDays(20), day, "50.00".toBigDecimal(),
            payments = listOf(PracticeShop.Payment(day.minusDays(15), "10.00".toBigDecimal()),
                PracticeShop.Payment(day, "15.00".toBigDecimal()), PracticeShop.Payment(day.plusDays(1), "25.00".toBigDecimal())))
        val later = bill.copy(number = "future", issued = day.plusDays(1), due = day.plusDays(2), payments = emptyList())
        val reports = ShopReports(PracticeShop.State(emptyList(), emptyList(), suppliers = listOf(supplier), invoices = listOf(bill, later)))
        val result = reports.reconcileShop(day)
        assertEquals("15.00", result.supplierPaid.toPlainString())
        assertEquals("25.00", result.payable.toPlainString())
        assertEquals(result.payable, reports.reminders(day).single().amount)
        assertEquals("Due today", bill.status(day))
        assertEquals("Paid", bill.status(day.plusDays(1)))
        val csv = requireNotNull(reports.csv(ShopReports.Report.INVOICES, day))
        assertTrue(csv.contains(",50.00,25.00,25.00,\"Due today\","))
        assertFalse(csv.contains("future"))
        val period = DiaryReporting.Window(day.withDayOfMonth(1), day.plusDays(1))
        assertEquals(result.supplierPaid, reports.activity(emptyList(), period).supplierPaid)
    }
}
