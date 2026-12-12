package com.salonbook.pro

import org.junit.Assert.*
import org.junit.Test
import org.json.JSONArray

class SmartImportTest {
    private val existing = """[{"id":"1","name":"Saved","phone":"07123 456789","other":true}]"""
    private val diary = """[{"client":"Booked"}]"""

    @Test fun recognisesHeadersQuotesAndMultilineNotes() {
        val csv = "\uFEFFFirst Name,Surname,E-mail,Notes,Unused\r\nAda,Lee,a@b.uk,\"Hello, \"\"Ada\"\"\r\nSecond line\",x"
        val result = SmartImport.preview(csv, existing, diary)
        val row = result.ready.single()
        assertEquals("Ada Lee", row.name)
        assertEquals("a@b.uk", row.email)
        assertEquals("Hello, \"Ada\"\nSecond line", row.notes)
        assertTrue(result.mapping.contains("1 ignored"))
    }

    @Test fun matchesDirectoryBookingsAndEarlierRows() {
        val rows = SmartImport.preview("""Client name,Mobile,Email
saved,,
BOOKED,,
Other,+44 7123 456789,
New,020 1234 5678,a@example.org
Another,,A@example.org
Someone,02012345678,
New,,
Bad,,broken
,,
Wrong,too,many,fields""", existing, diary)
        assertEquals(listOf("New"), rows.ready.map { it.name })
        assertEquals(8, rows.rows.count { it.issue != null })
    }

    @Test fun undoChecksBothStoresAndPreservesUnknownFields() {
        val preview = SmartImport.preview("Name\nNew", existing, diary)
        val updated = SmartImport.append(existing, preview)
        val token = SmartImport.token(existing, updated, diary)
        assertEquals(2, JSONArray(updated).length())
        assertTrue(JSONArray(updated).getJSONObject(0).getBoolean("other"))
        assertEquals(existing, SmartImport.undo(updated, diary, token))
        assertThrows(IllegalArgumentException::class.java) { SmartImport.undo(updated, "[]", token) }
        assertThrows(IllegalArgumentException::class.java) { SmartImport.undo(updated + " ", diary, token) }
        val first = SmartImport.append("[]", preview)
        assertEquals("[]", SmartImport.undo(first, diary, SmartImport.token("[]", first, diary)))
    }

    @Test fun rejectsDamagedAmbiguousAndOversizedInput() {
        for (text in listOf("Name\n\"broken", "Name,Full Name\nOne,Two", "Email\nx@y.uk",
            "Name\n" + "New\n".repeat(501))) {
            assertThrows(IllegalArgumentException::class.java) { SmartImport.preview(text, existing, diary) }
        }
        assertThrows(IllegalArgumentException::class.java) { SmartImport.read(ByteArray(1048577).inputStream()) }
        assertThrows(java.nio.charset.CharacterCodingException::class.java) {
            SmartImport.read(byteArrayOf(-1).inputStream())
        }
    }
    @Test fun templateMapsAutomaticallyWithoutImportingASample() {
        assertEquals("First Name,Surname,Phone,Email,Notes\r\n", SmartImport.template)
        val preview = SmartImport.preview(SmartImport.template + "Ada,Lee,07111111111,a@example.org,Test\r\n", existing, diary)
        assertEquals(SmartImport.Contact("Ada Lee", "07111111111", "a@example.org", "Test"), preview.ready.single())
    }

    @Test fun manualColumnsHandleUnknownAndRepeatedHeadersAndKeepValidation() {
        val source = SmartImport.source("Person,Phone,Phone,Other\nAda,ignore,07123456789,x\nJo,ignore,07111111111,x")
        assertEquals(setOf("Phone"), source.ambiguous)
        assertFalse("Phone" in source.suggested)
        val preview = SmartImport.preview(source, mapOf("Name" to 0, "Phone" to 2), existing, diary)
        assertEquals("Jo", preview.ready.single().name)
        assertEquals(listOf("Record 2: Phone already listed"), preview.issues)
        assertFalse(preview.issues.single().contains("Ada"))
    }

    @Test fun conflictingOrMissingColumnsBlockPreview() {
        val source = SmartImport.source("A,B,C\nAda,Lee,test")
        for (columns in listOf(mapOf("Name" to 0, "Email" to 0), mapOf("Surname" to 1),
                mapOf("Name" to 0, "First name" to 1), mapOf("Name" to 3), mapOf("Name" to -1))) {
            assertThrows(IllegalArgumentException::class.java) { SmartImport.preview(source, columns, existing, diary) }
        }
    }

    @Test fun previewAndIssuesCountNonblankRecordsIncludingTheHeader() {
        val csv = "Name,Notes\r\nJo,\"First line\r\nSecond line\"\r\n\r\nSaved,Duplicate\r\n"
        val preview = SmartImport.preview(csv, existing, diary)
        assertEquals(listOf(2, 3), preview.rows.map { it.row })
        assertEquals(listOf("Record 3: Name already listed"), preview.issues)
    }

    @get:org.junit.Rule val storage = org.junit.rules.TemporaryFolder()

    @Test fun ukTrunkPrefixesAndEquivalentUnicodeNamesCannotBypassReview() {
        val csv = "Name,Phone\nOther,+44 (0)7123 456789\nAnother,0044 (0)7123456789\nZoë Lee,\nZoe\u0308\u00a0Lee,"
        val rows = SmartImport.preview(csv, existing, diary)
        assertEquals(listOf("Zoë Lee"), rows.ready.map { it.name })
        assertEquals(listOf("Phone already listed", "Phone already listed", null, "Name already listed"),
            rows.rows.map { it.issue })
    }

    @Test fun undoProtectsLinkedProfilesButAllowsUnrelatedActivity() {
        val current = SmartImport.append(existing, SmartImport.preview("Name\nNew", existing, diary))
        val id = JSONArray(current).getJSONObject(1).getString("id")
        val token = SmartImport.token(existing, current, diary)
        fun undo(waiting: String = "[]") = SmartImport.checkedUndo(current, diary, token, waiting, storage.root)
        val ledger = PracticeLedger(storage.root)
        val receipt = PracticeLedger.Receipt("one", "", java.time.LocalDate.now(), "10.00".toBigDecimal(),
            "0.00".toBigDecimal(), customerId = "1")
        ledger.save(receipt)
        assertEquals(existing, undo())
        assertThrows(SmartImport.LinkedProfile::class.java) { undo("""[{"customerId":"$id"}]""") }
        val linked = receipt.copy(bookingId = "two", customerId = id)
        ledger.save(linked)
        ledger.remove(linked)
        assertThrows(SmartImport.LinkedProfile::class.java) { undo() }
        assertThrows(IllegalArgumentException::class.java) { SmartImport.checkedUndo(current, "[]", token, "[]", storage.root) }
    }

    @Test fun refundedRetailAndWithdrawnPreferencesRemainProtectedDuringRecovery() {
        val current = SmartImport.append(existing, SmartImport.preview("Name\nNew", existing, diary))
        val id = JSONArray(current).getJSONObject(1).getString("id")
        val token = SmartImport.token(existing, current, diary)
        val retail = storage.newFolder()
        val shop = PracticeShop(retail)
        val product = PracticeShop.Product("p", "Shampoo", "5.00".toBigDecimal(), 2, 1)
        shop.update(null, product)
        shop.sell(product, 1, false, customerId = id)
        shop.refund(shop.read().sales.single(), 1, true)
        assertThrows(SmartImport.LinkedProfile::class.java) { SmartImport.checkedUndo(current, diary, token, "[]", retail) }
        val choices = storage.newFolder()
        PracticeLedger(choices).recordPreference(id, null, "", PracticeLedger.MarketingChoice.WITHDRAWN,
            PracticeLedger.MarketingSource.PERSON, 0)
        assertThrows(SmartImport.LinkedProfile::class.java) { SmartImport.checkedUndo(current, diary, token, "[]", choices) }
    }
}
