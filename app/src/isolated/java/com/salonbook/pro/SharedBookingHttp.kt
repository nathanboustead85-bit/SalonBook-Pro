package com.salonbook.pro

import java.net.HttpURLConnection
import java.net.URL
import java.net.URLEncoder
import com.google.gson.Strictness
import com.google.gson.stream.JsonReader
import com.google.gson.stream.JsonToken
import org.json.JSONArray
import org.json.JSONObject

// Keep integer revisions distinct from decimal values and reject duplicate fields
// at every depth. Mutation receipts have a smaller, flat schema.
internal fun singleReply(raw: String, flatReceipt: Boolean = false): JSONObject {
    check(raw.none { it < ' ' && it !in "\r\n\t" })
    return JsonReader(raw.reader()).use { input ->
        input.strictness = Strictness.STRICT
        fun value(depth: Int): Any {
            check(depth <= 32)
            return when (input.peek()) {
                JsonToken.BEGIN_OBJECT -> {
                    check(!flatReceipt || depth == 0)
                    input.beginObject()
                    val result = JSONObject()
                    while (input.hasNext()) {
                        val name = input.nextName()
                        check(!result.has(name) && (!flatReceipt || result.length() < 6))
                        result.put(name, value(depth + 1))
                    }
                    input.endObject()
                    result
                }
                JsonToken.BEGIN_ARRAY -> {
                    check(!flatReceipt || depth == 0)
                    input.beginArray()
                    val items = JSONArray()
                    while (input.hasNext()) items.put(value(depth + 1))
                    input.endArray()
                    items
                }
                JsonToken.BOOLEAN -> input.nextBoolean()
                JsonToken.STRING -> input.nextString()
                JsonToken.NUMBER -> {
                    val number = input.nextString()
                    if (flatReceipt) number.toInt()
                    else number.toIntOrNull() ?: number.toLongOrNull() ?: number.toBigDecimal()
                }
                JsonToken.NULL -> {
                    check(!flatReceipt)
                    input.nextNull()
                    JSONObject.NULL
                }
                else -> error("Unexpected JSON value")
            }
        }
        check(input.peek() == JsonToken.BEGIN_OBJECT)
        val result = value(0) as JSONObject
        check(input.peek() == JsonToken.END_DOCUMENT)
        result
    }
}

// JVM integration harness only; no production host or Android permission changes.
internal class SharedBookingHttp {
    private fun checkInterrupted() {
        if (Thread.currentThread().isInterrupted) throw InterruptedException()
    }

    private fun request(path: String, token: String, body: String? = null): Pair<Int,String> {
        require(token.matches(Regex("[A-Za-z0-9_.-]{1,8192}")))
        require(body == null || body.toByteArray(Charsets.UTF_8).size <= 65536)
        val c = URL("http://127.0.0.1:5000/api/$path").openConnection() as HttpURLConnection
        try {
            c.instanceFollowRedirects = false
            c.connectTimeout = 5000
            c.readTimeout = 5000
            c.setRequestProperty("Authorization", "Bearer $token")
            c.setRequestProperty("X-Boustio-Synthetic", "emulator-test")
            c.useCaches = false
            if (body != null) {
                c.requestMethod = "POST"
                c.doOutput = true
                c.setRequestProperty("Content-Type", "application/json")
                writeSubmission(c,body)
            }
            checkInterrupted()
            val status = c.responseCode
            checkInterrupted()
            if (status !in 200..299) return status to ""
            return status to readReceipt(c.inputStream,c.getHeaderField("Content-Length"))
        } finally { c.disconnect() }
    }
    internal fun writeSubmission(connection: HttpURLConnection, body: String) {
        // Avoid buffered POST replay if the server commits then drops the response.
        val bytes = body.toByteArray(Charsets.UTF_8)
        connection.setFixedLengthStreamingMode(bytes.size)
        checkInterrupted()
        connection.outputStream.use { stream ->
            // Opening the stream may block. Cancellation here must precede the body.
            checkInterrupted()
            stream.write(bytes)
        }
        // Once bytes may have left the device the caller must reconcile, never replay.
        checkInterrupted()
    }
    internal fun readReceipt(input: java.io.InputStream, length: String?): String {
        val output = java.io.ByteArrayOutputStream()
        input.use { stream ->
            val expected = length?.let {
                require(it.matches(Regex("[0-9]+")))
                it.toInt().also { size -> require(size <= 1048576) }
            }
            val buffer = ByteArray(4096)
            while (true) {
                checkInterrupted()
                val n = stream.read(buffer)
                // A read can return normally after cancellation, including at EOF.
                checkInterrupted()
                if (n == -1) break
                check(n in 1..buffer.size && output.size() + n <= (expected ?: 1048576))
                output.write(buffer,0,n)
            }
            check(expected == null || output.size() == expected)
        }
        return output.toByteArray().decodeToString(throwOnInvalidSequence = true)
    }
    fun submit(route: String, token: String, body: String): Pair<Int,String> {
        require(route in setOf("business-booking","business-manage"))
        return request(route,token,body)
    }
    internal fun reconciliationSummary(slug:String, token:String, from:String, to:String): JSONObject {
        require(slug.matches(Regex("test-[a-f0-9]{32}")))
        val query = JSONObject().put("slug",slug).put("action","reconciliationSummary").put("from",from).put("to",to)
        val (status,raw) = request("manual-payments",token,query.toString())
        check(status==200)
        return singleReply(raw)
    }

    internal fun expenseSummary(slug:String, token:String, from:String, to:String): JSONObject {
        require(slug.matches(Regex("test-[a-f0-9]{32}")))
        val query = JSONObject().put("slug",slug).put("action","expenseSummary").put("from",from).put("to",to)
        val (status,raw) = request("manual-payments",token,query.toString())
        check(status==200)
        return singleReply(raw)
    }

    internal fun manualRecords(slug: String, token: String): JSONObject {
        require(slug.matches(Regex("test-[a-f0-9]{32}")))
        val query = JSONObject().put("slug",slug).put("action","read")
        val (status,raw) = request("manual-payments",token,query.toString())
        check(status == 200)
        return singleReply(raw)
    }

    internal fun ownerDeposits(slug: String, token: String): JSONObject {
        require(slug.matches(Regex("test-[a-f0-9]{32}")))
        val query = JSONObject().put("slug",slug).put("action","depositPolicy")
        val (status,raw) = request("manual-payments",token,query.toString())
        check(status == 200)
        return singleReply(raw)
    }

    internal fun ownerShop(slug: String, token: String): JSONObject {
        require(slug.matches(Regex("test-[a-f0-9]{32}")))
        val (status,raw) = request("business-shop",token,
            JSONObject().put("slug",slug).put("action","inventory").toString())
        check(status == 200)
        return singleReply(raw)
    }

    fun ownerCalendar(token: String): JSONObject {
        val (status,raw) = request("business-setup?calendar=1",token)
        check(status == 200)
        return singleReply(raw)
    }
    private val historyId=Regex("[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}")

    fun importHistoryPage(slug:String, token:String, cursor:String?=null):JSONObject {
        require(slug.matches(Regex("test-[a-f0-9]{32}")))
        require(cursor==null || historyId.matches(cursor))
        val body=JSONObject().put("action","history").put("slug",slug).put("paged",true)
        if(cursor!=null) body.put("cursor",cursor)
        val (status,raw)=request("smart-import",token,body.toString())
        if(status==409 && cursor!=null) throw HistoryCursorConflict()
        check(status==200)
        return parseImportHistory(raw,slug,cursor)
    }

    internal fun parseImportHistory(raw:String,slug:String,cursor:String?=null):JSONObject {
        val data=singleReply(raw)
        check(data.length()==4 && data.get("slug")==slug && data.get("synthetic")==true)
        val rows=data.getJSONArray("history")
        check(rows.length()<=50)
        val seen=mutableSetOf<String>()
        var previous=Long.MAX_VALUE
        fun time(value:Any):Long {
            check(value is Int || value is Long)
            return (value as Number).toLong().also { check(it in 1L..8640000000000000L) }
        }
        for(i in 0 until rows.length()){
            val row=rows.getJSONObject(i)
            val id=row.get("token")
            check(row.length()==9 && id is String && id.matches(historyId) && id!=cursor && seen.add(id))
            val at=time(row.get("approvedAt"))
            check(at<=previous)
            previous=at
            val undone=row.get("undone")
            val canUndo=row.get("canUndo")
            check(undone is Boolean && canUndo is Boolean)
            if(undone) check(!canUndo && time(row.get("undoneAt"))>=at)
            else check(row.get("undoneAt")===JSONObject.NULL)
            fun count(key:String,max:Int):Int {
                val value=row.get(key)
                check(value is Int && value in 0..max)
                return value
            }
            val diary=count("customers",400)+count("appointments",150)
            val staff=count("staff",100)
            val services=count("services",100)
            check(if(staff+services>0) staff>0 && diary==0 else diary>0)
        }
        val next=data.get("nextCursor")
        check(next===JSONObject.NULL || (rows.length()==50 && next==rows.getJSONObject(49).get("token")))
        // Only a fully validated, exhausted continuation can restart the current session.
        if(cursor!=null && rows.length()==0) throw HistoryCursorConflict()
        return data
    }

    fun calendar(slug: String, date: String, token: String): JSONObject {
        require(slug in setOf("kody-blends","demo-boustio"))
        require(java.time.LocalDate.parse(date).toString() == date)
        val (status,raw) = request("business-calendar?slug="+URLEncoder.encode(slug,"UTF-8")+"&date="+date,token)
        check(status == 200)
        return parseCalendar(singleReply(raw),slug,date)
    }

    internal fun parseCalendar(data: JSONObject, slug: String, date: String): JSONObject {
        check(data.length()==5 && data.get("slug")==slug && data.get("date")==date)
        check(data.get("previewOnly")==true && data.get("acceptingBookings")==false)
        CalendarRows.validate(data,date)
        return data
    }
    fun customers(slug: String, token: String, active: () -> Boolean): JSONObject =
        customerPages(slug,null,active) { directoryRead(it,token) }

    fun searchCustomers(slug: String, token: String, search: String, active: () -> Boolean): JSONObject =
        customerPages(slug,search,active) { directoryRead(it,token) }

    private fun directoryRead(path: String, token: String): JSONObject {
        val (status,raw) = request(path,token)
        check(status == 200)
        return singleReply(raw)
    }

    // URL encoding otherwise substitutes a question mark for an unpaired surrogate.
    private fun directoryText(value: String) = value.none { it.isISOControl() } &&
        Charsets.UTF_8.newEncoder().canEncode(value)

    // JavaScript trim includes U+FEFF, which can arrive with copied text.
    // Trim IDs only to detect blank values. Requests keep the original ID.
    private fun directoryTrim(value: String) = value.trim { it.isWhitespace() || it == '\uFEFF' }

    internal fun customerPages(slug: String, search: String?, active: () -> Boolean,
                               read: (String) -> JSONObject): JSONObject {
        require(slug in setOf("kody-blends","demo-boustio"))
        fun normalize(value: String) =
            directoryTrim(java.text.Normalizer.normalize(value,java.text.Normalizer.Form.NFKC)).lowercase()
        val term = search?.let {
            require(directoryTrim(it).length>=2 && it.length<=80 && directoryText(it))
            normalize(it).also { normalized -> require(normalized.length in 2..80) }
        }
        val filter = search?.let { "&search="+URLEncoder.encode(it,"UTF-8") }.orEmpty()
        val path = "business-customers?slug=$slug&pageSize=100"+filter
        return collectCustomers(slug,active,acceptLabel={ label ->
            term == null || normalize(label).contains(term)
        }) { cursor ->
            val suffix = cursor?.let { "&after="+URLEncoder.encode(it,"UTF-8") }.orEmpty()
            read(path+suffix)
        }
    }

    fun customer(slug: String, token: String, id: String, active: () -> Boolean): JSONObject =
        lookupCustomer(slug,id,active) { directoryRead(it,token) }

    internal fun lookupCustomer(slug: String, id: String, active: () -> Boolean,
                                read: (String) -> JSONObject): JSONObject {
        require(slug in setOf("kody-blends","demo-boustio"))
        require(directoryTrim(id).isNotEmpty() && id.length<=128 && '/' !in id && directoryText(id))
        val path = "business-customers?slug=$slug&customerId="+URLEncoder.encode(id,"UTF-8")
        check(active())
        val data = parseCustomers(read(path),slug)
        val rows = data.getJSONArray("customers")
        check(rows.length()==0 || (rows.length()==1 && rows.getJSONObject(0).getString("id")==id))
        check(active())
        return data
    }

    // Publish only a complete traversal. The emulator caps the source at 5,000 appointments.
    internal fun collectCustomers(slug: String, active: () -> Boolean,
                                  acceptLabel: (String) -> Boolean = { true },
                                  page: (String?) -> JSONObject): JSONObject {
        val all = org.json.JSONArray()
        var last: String? = null
        repeat(50) {
            check(active())
            val data = parseCustomers(page(last),slug,paged=true)
            check(active())
            val rows = data.getJSONArray("customers")
            val cursor = data.get("nextCursor")
            for (index in 0 until rows.length()) {
                val row = rows.getJSONObject(index)
                val id = row.getString("id")
                // A mismatched page invalidates the search before any further request.
                check(acceptLabel(row.getString("label")))
                last?.let { check(id > it) }
                last = id
                all.put(row)
            }
            if (cursor === JSONObject.NULL) {
                check(rows.length()>0 || all.length()==0)
                return JSONObject().put("slug",slug).put("customers",all)
                    .put("previewOnly",true).put("acceptingBookings",false)
            }
            check(rows.length()==100 && cursor==last)
        }
        error("Directory limit exceeded")
    }

    internal fun parseCustomers(data: JSONObject, slug: String, paged: Boolean = false): JSONObject {
        check(data.length()==(if (paged) 5 else 4) && data.get("slug")==slug)
        check(data.get("previewOnly")==true && data.get("acceptingBookings")==false)
        val rows=data.getJSONArray("customers")
        check(rows.length()<=(if (paged) 100 else 500))
        val seen=mutableSetOf<String>()
        for (index in 0 until rows.length()) {
            val row=rows.getJSONObject(index)
            check(row.length()==2)
            val id=row.get("id")
            val label=row.get("label")
            check(id is String && directoryTrim(id).isNotEmpty() && id.length<=128 &&
                '/' !in id && directoryText(id) && seen.add(id))
            check(label is String && directoryTrim(label).isNotEmpty() && directoryText(label))
        }
        return data
    }


    // Owner-scoped GET only. A saved preference grants no payment capability.
    fun paymentPreference(token: String): String? = readPreference(token,null)

    fun onboardedPreference(slug: String, token: String): String? {
        require(slug.matches(Regex("test-[a-f0-9]{32}")))
        return readPreference(token,slug)
    }

    private fun readPreference(token: String, expectedSlug: String?): String? {
        val (status,raw) = request("business-setup",token)
        check(status == 200)
        return parsePreference(singleReply(raw),expectedSlug)
    }

    internal fun parsePreference(response: JSONObject, expectedSlug: String? = null): String? {
        check(response.length() == 3 && response.get("synthetic") == true && response.get("acceptingBookings") == false)
        if (response.get("setup") === JSONObject.NULL) return null
        val setup = response.getJSONObject("setup")
        val name = setup.get("name")
        check(name is String && name.trim().length in 2..80)
        // The emulator adds both the business slug and service details on completion.
        val completed = setup.has("details")
        check(completed == setup.has("slug"))
        if (expectedSlug != null) check(completed && setup.get("slug") == expectedSlug)
        val expectedFields = (if (completed) 3 else 1) + (if (setup.has("paymentPreference")) 1 else 0)
        check(setup.length() == expectedFields)
        if (completed) {
            val slug = setup.get("slug")
            check(slug is String && slug.matches(Regex("test-[a-f0-9]{32}")))
            val details = setup.getJSONObject("details")
            val service = details.get("service")
            val duration = details.get("duration")
            val hours = details.getJSONArray("hours")
            check(details.length() == 3 && service is String && service.trim().length in 2..80)
            check(duration is Int && duration in 15..480 && hours.length() == 2)
            fun minutes(index: Int): Int {
                val value = hours.get(index)
                check(value is String && value.matches(Regex("(?:[01][0-9]|2[0-3]):[0-5][0-9]")))
                return value.take(2).toInt() * 60 + value.takeLast(2).toInt()
            }
            check(minutes(1) - minutes(0) >= duration)
        }
        if (!setup.has("paymentPreference")) return "later"
        val preference = setup.get("paymentPreference")
        check(preference is String && preference in setOf(
            "later","existing","stripe","square","sumup","paypal","worldpay","other","cash","bank"
        ))
        return preference
    }
}

internal object CalendarRows {
    private val time = Regex("(?:[01][0-9]|2[0-3]):[0-5][0-9]")
    private val identifier = Regex("synthetic-[a-zA-Z0-9-]{1,80}")

    // The calendar contract excludes contact details, notes and import metadata.
    private fun checkedId(row: JSONObject, expectedDate: String?): String {
        if (expectedDate == null) {
            check(row.length() == 8)
        } else {
            check(row.length() == 10 && row.get("date") == expectedDate)
            for (field in listOf("staffId","serviceId")) {
                val ref = row.get(field)
                check(ref is String && ref.matches(Regex("[a-zA-Z0-9-]{1,80}")))
            }
        }
        val id = row.get("id")
        val date = row.get("date")
        val start = row.get("start")
        val end = row.get("end")
        val revision = row.get("revision")
        check(id is String && identifier.matches(id))
        check(date is String && date.length == 10 && java.time.LocalDate.parse(date).toString() == date)
        check(start is String && end is String && time.matches(start) && time.matches(end) && start < end)
        check(revision is Int && revision >= 0)
        check(row.get("status") == "confirmed" || row.get("status") == "cancelled")
        for (key in listOf("staff","service")) {
            val label = row.get(key)
            check(label is String && label.isNotBlank() && label.length <= 80)
        }
        return id
    }

    fun validate(data: JSONObject, expectedDate: String?) {
        val rows = data.getJSONArray("appointments")
        check(rows.length() <= 500)
        val ids = mutableSetOf<String>()
        for (i in 0 until rows.length()) {
            check(ids.add(checkedId(rows.getJSONObject(i),expectedDate)))
        }
    }
}

internal class HistoryCursorConflict : IllegalStateException()
internal data class ImportHistoryPage(val data:JSONObject,val restarted:Boolean)

// One reader per subscriber view. Only a rejected continuation can restart
// history, and a newer refresh or changed identity cancels that fallback.
internal class ImportHistoryReader(
    session:()->Pair<String,String>?,
    online:()->Boolean,
    private val read:(String,String,String?)->JSONObject=SharedBookingHttp()::importHistoryPage
) {
    private val current=SessionRead<ImportHistoryPage>(session,online)

    fun refresh(cursor:String?,clear:()->Unit,render:(ImportHistoryPage)->Unit) =
        current.refreshCurrent(clear,render) { (slug,token),active ->
            try {
                ImportHistoryPage(read(slug,token,cursor),false)
            } catch (_:HistoryCursorConflict) {
                if(cursor==null || !active()) null
                else ImportHistoryPage(read(slug,token,null),true)
            }
        }
}
