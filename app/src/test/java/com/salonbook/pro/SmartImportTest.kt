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
}
