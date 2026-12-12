package com.salonbook.pro

import org.junit.Assert.*
import org.junit.Test
import org.json.JSONArray

class SmartImportTest {
    // Real openpyxl 3.1.5 workbook with a native date and time, encoded for text-only storage.
    @Test fun excelAppointmentUsesDiaryRules() {
        val bytes = requireNotNull(javaClass.getResourceAsStream("/appointments.xlsx.b64")).use {
            java.util.Base64.getMimeDecoder().decode(it.readBytes())
        }
        val csv = SmartImport.read(bytes.inputStream())
        val result = SmartImport.appointments(csv, source)
        val item = JSONArray(requireNotNull(result.updated)).getJSONObject(1)
        assertEquals("2027-01-04", item.getString("date"))
        assertEquals("09:30", item.getString("time"))
        assertNull(SmartImport.appointments(csv, source.copy(bookings = result.updated!!)).updated)
    }

    private fun workbook(body: String, extra: String = "", second: String = "", prefix: String = "",
                         calendar: String = ""): String {
        val buffer = java.io.ByteArrayOutputStream()
        java.util.zip.ZipOutputStream(buffer).use { zip ->
            fun add(path: String, xml: String) {
                zip.putNextEntry(java.util.zip.ZipEntry(path))
                zip.write(xml.toByteArray())
                zip.closeEntry()
            }
            add("xl/workbook.xml", """<workbook xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">$calendar<sheets><sheet r:id="a"/>$second</sheets></workbook>""")
            add("xl/_rels/workbook.xml.rels", """<Relationships><Relationship Id="a" Type="x/worksheet" Target="worksheets/sheet1.xml"/></Relationships>""")
            add("xl/worksheets/sheet1.xml", """$prefix<worksheet><sheetData>$body</sheetData></worksheet>""")
            add("xl/sharedStrings.xml", """<sst><si><r><t>Cut, </t></r><r><t>&quot;Finish&quot;</t></r></si></sst>""")
            if (extra.isNotEmpty()) add("other", extra)
        }
        return SmartImport.read(buffer.toByteArray().inputStream())
    }

    private fun cells(vararg values: String) = values.mapIndexed { i, v ->
        """<c r="${'A' + i}1" t="inlineStr"><is><t>$v</t></is></c>"""
    }.joinToString("", """<row r="1">""", "</row>")

    @Test fun excelServicesStaffAndSparseContacts() {
        val prices = workbook(cells("Name","Price","Minutes") +
            """<row r="2"><c r="A2" t="s"><v>0</v></c><c r="B2"><v>19.5</v></c><c r="C2"><v>30.0</v></c></row>""")
        val service = SmartImport.services(prices, "[]").ready.single()
        assertEquals("Cut, \"Finish\"", service.name)
        assertEquals("19.50", service.price)
        val staff = workbook(cells("Name","Role","Services") +
            """<row r="2"><c r="A2" t="str"><v>Alex</v></c><c r="B2" t="str"><v>Stylist</v></c></row>""")
        assertEquals(1, SmartImport.staffBatch(staff, "[]", "[]").count)
        val customers = workbook(cells("Name","Notes","Phone") +
            """<row r="3"><c r="A3" t="str"><v>Sam</v></c><c r="C3" t="str"><v>07123456789</v></c></row>""")
        assertEquals("07123456789", SmartImport.preview(customers, "[]", "[]").ready.single().phone)
    }

    @Test fun excelRejectsUnsafeAmbiguousAndLossyInput() {
        val body = cells("Name","Phone")
        fun rejected(block: () -> Unit) = assertThrows(IllegalArgumentException::class.java) { block() }
        rejected { workbook(body, second = """<sheet r:id="b"/>""") }
        rejected { workbook(body, prefix = """<!DOCTYPE worksheet>""") }
        rejected { workbook(body, extra = "a".repeat(8388609)) }
        rejected { workbook(body + """<row r="2"><c r="B2"><v>123</v></c></row>""") }
        rejected { workbook(body + """<row r="2"><c r="A2" t="str"><f>1+1</f><v>2</v></c></row>""") }
        rejected { workbook(body + """<row r="2" hidden="1"/>""") }
        val date = cells("Date") + """<row r="2"><c r="A2"><v>60</v></c></row>"""
        rejected { workbook(date) }
        assertTrue(workbook(date, calendar = """<workbookPr date1904="1"/>""").contains("1904-03-01"))
    }

    private val heading = "Customer,Staff,Service,Date,Time\n"
    private val source = SmartImport.DiarySource(
        """[{"id":"old","client":"Sam","staffId":"a","date":"2027-01-04","time":"09:00","duration":30,"extra":true}]""",
        """[{"name":"Sam"},{"name":"Pat"}]""",
        """[{"id":"a","name":"Alex","serviceIds":["c"],"weeklySchedule":{"monday":{"open":"09:00","close":"17:00"}},"weeklyBreaks":[{"day":"monday","start":"12:00","end":"13:00"}]},
            {"id":"b","name":"Jo","serviceIds":["c"],"weeklySchedule":{"monday":{"open":"09:00","close":"17:00"}}}]""",
        """[{"id":"c","name":"Cut","duration":30,"price":"22.50"}]""", "[]")

    @Test fun respectsSavedStaffAndCustomerClashesAndBreaks() {
        val rows = "Sam,Jo,Cut,2027-01-04,09:15\nPat,Alex,Cut,2027-01-04,09:00\n" +
            "Pat,Alex,Cut,2027-01-04,11:45\nSam,Alex,Cut,2027-01-04,16:45\n" +
            "sam,alex,cut,2027-01-04,09:30\nPat,Alex,Cut,2027-01-04,10:00"
        val batch = SmartImport.appointments(heading + rows, source)
        assertEquals(2, batch.count)
        val updated = requireNotNull(batch.updated)
        val diaryRows = JSONArray(updated)
        assertTrue(diaryRows.getJSONObject(0).getBoolean("extra"))
        val saved = diaryRows.getJSONObject(1)
        assertEquals("Sam", saved.getString("client"))
        assertEquals("a", saved.getString("staffId"))
        assertEquals("c", saved.getString("serviceId"))
        assertEquals("22.50", saved.getString("price"))
        assertEquals(30, saved.getInt("duration"))
        val token = SmartImport.token(source.bookings, updated, source.links())
        val after = source.copy(bookings = updated)
        assertEquals(source.bookings, SmartImport.undoDiary(after, token, emptySet()))
        assertTrue(runCatching { SmartImport.undoDiary(after, token, setOf(saved.getString("id"))) }.isFailure)
        assertTrue(runCatching { SmartImport.undoDiary(after.copy(staff = "[]"), token, emptySet()) }.isFailure)
        assertNull(SmartImport.appointments(heading + rows, after).updated)
    }

    @Test fun rejectsEveryParticipantInBatchOverlaps() {
        val rows = "Sam,Jo,Cut,2027-01-04,10:00\nSam,Alex,Cut,2027-01-04,10:15\nPat,Alex,Cut,2027-01-04,10:30"
        val batch = SmartImport.appointments(heading + rows, source)
        assertNull(batch.updated)
        assertTrue(batch.lines.all { "overlap in CSV" in it })
    }

    @Test fun rejectsAmbiguityUnknownNamesAndBadDates() {
        val row = "Sam,Jo,Cut,2027-01-04,10:00"
        val ambiguous = source.copy(clients = """[{"name":"Sam"},{"name":"SAM"}]""")
        assertNull(SmartImport.appointments(heading + row, ambiguous).updated)
        for (bad in listOf("Unknown,Jo,Cut,2027-01-04,10:00", row.replace("Jo", "XX"),
                row.replace("Cut", "XX"), row.replace("01-04", "02-30"), row.replace("10:00", "24:01"))) {
            assertNull(SmartImport.appointments(heading + bad, source).updated)
        }
        assertTrue(runCatching { SmartImport.appointments(heading.replace("Time", "Date") + row, source) }.isFailure)
    }

    private val catalogue = """[{"name":"Cut","id":"a"},{"name":"Colour","id":"b"}]"""

    @Test fun staffImportResolvesServicesWithoutCreatingAvailability() {
        val csv = "Role,Services,Staff Name\nStylist,colour | CUT,\"Alex, J\"\nAssistant,,Sam"
        val result = SmartImport.staffBatch(csv, existing, catalogue)
        assertEquals(2, result.count)
        val updated = requireNotNull(result.updated)
        val rows = JSONArray(updated)
        assertTrue(rows.getJSONObject(0).getBoolean("other"))
        val alex = rows.getJSONObject(1)
        assertEquals("Alex, J", alex.getString("name"))
        assertEquals("Stylist", alex.getString("role"))
        assertEquals("""["b","a"]""", alex.getJSONArray("serviceIds").toString())
        assertFalse(alex.getBoolean("publicVisible"))
        assertEquals(0, alex.getJSONObject("weeklySchedule").length())
        assertEquals(0, rows.getJSONObject(2).getJSONArray("serviceIds").length())
        val token = SmartImport.token(existing, updated, catalogue)
        assertEquals(existing, SmartImport.undo(updated, catalogue, token))
        assertTrue(runCatching { SmartImport.undo(updated, "changed", token) }.isFailure)
    }

    @Test fun staffConflictsNeverCreatePartialAssignments() {
        val csv = "Name,Role,Services\nsaved,A,Cut\nSam,A,Cut\nSAM,B,Colour\nJoe,A,Cut|Missing\nLee,B,Cut|cut\nPat,,Cut"
        val result = SmartImport.staffBatch(csv, existing, catalogue)
        assertEquals(0, result.count)
        assertNull(result.updated)
        val ambiguous = """[{"name":"Cut","id":"1"},{"name":"CUT","id":"2"}]"""
        assertNull(SmartImport.staffBatch("Name,Role,Services\nA,B,Cut", "[]", ambiguous).updated)
        assertTrue(runCatching { SmartImport.staffBatch("Name,Role,Hours\nA,B,9-5", "[]", catalogue) }.isFailure)
        assertEquals(1, SmartImport.staffBatch("Name,Role\nA,B", "[]", "[]").count)
    }

    @Test fun serviceBatchDoesNotSaveRejectedRows() {
        val result = SmartImport.serviceBatch("Name,Price,Minutes\nCut,1,20\nTrim,4,15", catalogue)
        assertEquals(1, result.count)
        assertEquals(3, JSONArray(requireNotNull(result.updated)).length())
    }

    private val serviceHeader = "Name,Price,Minutes\n"

    @Test fun privateServicesPreservePricesAndRestoreExactCatalogue() {
        val original = """[{"id":"1","name":"Cut","custom":true}]"""
        val preview = SmartImport.services("\uFEFFDuration (minutes),Service Name,Price (£)\r\n45,\"Cut, finish\",£35.5\n15,Consult,0", original)
        val updated = SmartImport.appendServices(original, preview)
        val rows = JSONArray(updated)
        assertTrue(rows.getJSONObject(0).getBoolean("custom"))
        val item = rows.getJSONObject(1)
        assertEquals("Cut, finish", item.getString("name"))
        assertEquals("35.50", item.getString("price"))
        assertEquals(45, item.getInt("duration"))
        assertFalse(item.getBoolean("publicVisible"))
        assertEquals("0.00", rows.getJSONObject(2).getString("price"))
        assertNotEquals(item.getString("id"), rows.getJSONObject(2).getString("id"))
        val token = SmartImport.token(original, updated, "links")
        assertEquals(original, SmartImport.undo(updated, "links", token))
        assertTrue(runCatching { SmartImport.undo(updated, "new staff assignment", token) }.isFailure)
        assertTrue(runCatching { SmartImport.appendServices("[]", preview) }.isFailure)
    }

    @Test fun skipsBothSidesOfConflictsAndRejectsInvalidAmountsAndDurations() {
        val csv = serviceHeader + " saved ,9,15\nHair  cut,5,20\nHAIR CUT,9,30\nA,-1,10\nB,1.001,15\nC,1e2,20\nD,2,0\nE,3,1441\nF,2\nG,4,15"
        val preview = SmartImport.services(csv, existing)
        assertEquals(listOf("G"), preview.ready.map { it.name })
        assertEquals(2, preview.rows.count { it.issue == "Repeated in file" })
        assertEquals(1, JSONArray(SmartImport.appendServices("[]",
            SmartImport.services(serviceHeader + "G,4,15", "[]"))).length())
    }

    @Test fun rejectsAmbiguousServiceHeadersAndBrokenCatalogues() {
        assertTrue(runCatching { SmartImport.services("Name,Price,Price,Minutes\nCut,1,2,3", "[]") }.isFailure)
        assertTrue(runCatching { SmartImport.services(serviceHeader + "Cut,1,2", "[{}]") }.isFailure)
    }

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
