package com.salonbook.pro

import org.junit.Assert.*
import org.junit.Test
import java.time.LocalDate

class PracticeShopTest {
    @get:org.junit.Rule val storage = org.junit.rules.TemporaryFolder()
    private val product = PracticeShop.Product("id", "Conditioner", "5.25".toBigDecimal(), 5, 2)
    private val day = LocalDate.parse("2026-12-11")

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
}
