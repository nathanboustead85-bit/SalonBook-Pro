package com.salonbook.pro

import android.app.Activity
import android.content.Intent
import android.content.ClipData
import android.content.ClipboardManager
import android.content.Context
import android.net.Uri
import android.os.Build
import android.view.View
import android.view.WindowInsets
import android.app.AlertDialog
import android.graphics.Color
import android.graphics.Typeface
import android.graphics.drawable.GradientDrawable
import android.os.Bundle
import android.text.InputType
import android.text.TextWatcher
import android.text.Editable
import android.view.Gravity
import android.widget.*
import org.json.JSONArray
import org.json.JSONObject
import java.util.Locale
import java.util.UUID

/** Isolated-device client contacts. Does not modify booking records or Firebase. */
class ClientActivity : Activity() {
    private val prefs by lazy { getSharedPreferences("salonbook_data", MODE_PRIVATE) }
    private val records = mutableListOf<Client>()
    private lateinit var content: LinearLayout
    private val ink = BoustioDesign.ink
    private val teal = BoustioDesign.teal
    private val muted = BoustioDesign.muted
    private var query = ""
    private var sortBy = "Name A-Z"
    private var contactFilter = "All clients"
    private var clientDataReadable = true
    private val mint = BoustioDesign.mint

    data class Client(val id: String, var name: String, var phone: String,
                      var email: String, var notes: String)

    private fun appointmentLabel(count: Int) = if (count == 1) "1 appointment" else "$count appointments"

    /** wa.me requires international digits without +, spaces or punctuation. UK local numbers use 44. */
    private fun whatsappNumber(phone: String): String? {
        val raw = phone.trim()
        if (!raw.matches(Regex("[+0-9() .-]+"))) return null
        val digits = raw.filter { it.isDigit() }
        val international = when {
            raw.startsWith("+") -> digits
            digits.startsWith("00") -> digits.drop(2)
            digits.startsWith("0") -> "44" + digits.drop(1)
            else -> digits
        }
        return international.takeIf { it.length in 8..15 && !it.startsWith("0") }
    }

    private fun dp(n: Int) = (n * resources.displayMetrics.density).toInt()
    private fun surface(color: Int = Color.WHITE): GradientDrawable =
        GradientDrawable().apply { setColor(color); cornerRadius = dp(18).toFloat() }

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        sortBy = prefs.getString("client_directory_sort_v1", "Name A-Z")
            ?.takeIf { it in listOf("Name A-Z", "Name Z-A", "Most appointments") }
            ?: "Name A-Z"
        query = savedInstanceState?.getString("client_directory_query")
            ?: intent.getStringExtra("boustio_client_query").orEmpty()
        load()
        render()
    }

    override fun onSaveInstanceState(outState: Bundle) {
        outState.putString("client_directory_query", query)
        super.onSaveInstanceState(outState)
    }

    private val diaryRequest = 7314
    private val diaryUndo = "appointment_import_undo_v1"

    private fun diarySource() = SmartImport.DiarySource(storedDiary(), storedClients(),
        requireNotNull(prefs.getString("staff", "[]")), requireNotNull(prefs.getString("services", "[]")),
        requireNotNull(prefs.getString("local_waiting_list_v1", "[]")))

    private fun reviewDiary(uri: android.net.Uri) {
        kotlin.concurrent.thread(name = "appointment-csv") {
            try {
                val source = diarySource()
                val csv = requireNotNull(contentResolver.openInputStream(uri)).use { SmartImport.read(it) }
                val batch = SmartImport.appointments(csv, source)
                val detail = batch.lines.mapIndexed { i, line -> "${i + 1}. $line" }.joinToString("\n")
                runOnUiThread {
                    if (isFinishing || isDestroyed) return@runOnUiThread
                    val dialog = AlertDialog.Builder(this)
                        .setTitle("${batch.count} ready • ${batch.lines.size - batch.count} skipped")
                        .setMessage("Current prices and durations apply. Only the latest appointment batch can be undone.\n\n$detail")
                        .setNegativeButton("Cancel", null)
                    if (batch.count > 0) dialog.setPositiveButton("Import ${batch.count}") { _, _ ->
                        changeDiary(source, requireNotNull(batch.updated))
                    }
                    dialog.show()
                }
            } catch (_: Exception) {
                runOnUiThread {
                    if (!isFinishing && !isDestroyed) notice("Cannot preview. Check CSV headings, file size and saved records.")
                }
            }
        }
    }

    private fun changeDiary(source: SmartImport.DiarySource, addition: String?) {
        try {
            synchronized(PracticeLedger::class.java) {
                require(packageName == "com.salonbook.pro.isolated" && clientDataReadable && source == diarySource())
                val oldToken = prefs.getString(diaryUndo, null)
                val updated = addition ?: SmartImport.undoDiary(source, requireNotNull(oldToken),
                    PracticeLedger(noBackupFilesDir).history().map { it.bookingId }.toSet())
                val token = addition?.let { SmartImport.token(source.bookings, it, source.links()) }
                if (!prefs.edit().putString("bookings", updated).putString(diaryUndo, token).commit()) {
                    val restored = prefs.edit().putString("bookings", source.bookings).putString(diaryUndo, oldToken).commit()
                    notice(if (restored) "Save failed. Diary restored." else "Storage error. Check device storage.")
                    if (!restored) finish()
                    return
                }
            }
        } catch (_: Exception) {
            notice("Diary unchanged. Check for changed records or linked payments.")
            return
        }
        load()
        render()
        notice(if (addition == null) "Appointment import undone" else "Appointments added")
    }

    private val templateRequest = 7313
    private val importRequest = 7312
    private val undoKey = "smart_import_undo_v1"
    private fun storedClients() = requireNotNull(prefs.getString("client_records_v1", "[]"))
    private fun storedDiary() = requireNotNull(prefs.getString("bookings", "[]"))
    private fun notice(value: String) = Toast.makeText(this, value, Toast.LENGTH_LONG).show()

    override fun onActivityResult(requestCode: Int, resultCode: Int, data: Intent?) {
        super.onActivityResult(requestCode, resultCode, data)
        if (requestCode !in listOf(importRequest, templateRequest, diaryRequest) || resultCode != RESULT_OK ||
            packageName != "com.salonbook.pro.isolated" || !clientDataReadable) return
        val uri = data?.data ?: return
        if (uri.scheme != "content") return
        if (requestCode == diaryRequest) return reviewDiary(uri)
        if (requestCode == templateRequest) {
            kotlin.concurrent.thread(name = "customer-template") {
                val saved = runCatching {
                    requireNotNull(contentResolver.openOutputStream(uri, "wt")).use {
                        it.write(SmartImport.template.toByteArray(Charsets.UTF_8))
                    }
                }.isSuccess
                runOnUiThread {
                    if (!isFinishing && !isDestroyed)
                        notice(if (saved) "Template saved. Keep phone numbers formatted as text." else "Could not save template.")
                }
            }
            return
        }
        kotlin.concurrent.thread(name = "customer-csv") {
            try {
                val original = storedClients()
                val diary = storedDiary()
                val text = requireNotNull(contentResolver.openInputStream(uri)).use { SmartImport.read(it) }
                val source = SmartImport.source(text)
                runOnUiThread {
                    if (!isFinishing && !isDestroyed) mapColumns(source, original, diary)
                }
            } catch (error: Exception) {
                val reason = when (error) {
                    is java.nio.charset.CharacterCodingException -> "Save the file as UTF-8 CSV and try again."
                    is IllegalArgumentException -> error.message ?: "Check the CSV format."
                    else -> "Cannot open the CSV or saved directory. Check file access and try again."
                }
                runOnUiThread {
                    if (!isFinishing && !isDestroyed) notice(reason)
                }
            }
        }
    }

    private fun mapColumns(source: SmartImport.Source, original: String, diary: String,
                           initial: Map<String, Int> = source.suggested) {
        val form = LinearLayout(this).apply {
            orientation = LinearLayout.VERTICAL
            setPadding(dp(20), dp(12), dp(20), dp(12))
        }
        form.addView(label("Choose a full name or separate first name and surname. Leave unused fields on Ignore.", 15f))
        if (source.ambiguous.isNotEmpty()) {
            form.addView(label("Multiple matches: ${source.ambiguous.joinToString()}. Choose the intended column or ignore it.", 15f, true))
        }
        val options = listOf("Ignore") + source.header.mapIndexed { index, heading ->
            "${index + 1} • ${heading.ifBlank { "Untitled" }}"
        }
        val selectors = SmartImport.fields.associateWith { field ->
            val caption = label(field, 15f, true)
            form.addView(caption)
            Spinner(this).apply {
                id = View.generateViewId()
                caption.labelFor = id
                adapter = ArrayAdapter(this@ClientActivity, android.R.layout.simple_spinner_dropdown_item, options)
                setSelection((initial[field] ?: -1) + 1)
                form.addView(this)
            }
        }
        val dialog = AlertDialog.Builder(this).setTitle("Match CSV columns")
            .setView(ScrollView(this).apply { addView(form) })
            .setNegativeButton("Cancel", null).setPositiveButton("Preview", null).show()
        val next = dialog.getButton(AlertDialog.BUTTON_POSITIVE)
        next.setOnClickListener {
            val chosen = selectors.mapValues { it.value.selectedItemPosition - 1 }.filterValues { it >= 0 }
            try {
                SmartImport.validate(source.header, chosen)
            } catch (error: IllegalArgumentException) {
                notice(error.message ?: "Check column choices.")
                return@setOnClickListener
            }
            next.isEnabled = false
            kotlin.concurrent.thread(name = "customer-preview") {
                val preview = runCatching { SmartImport.preview(source, chosen, original, diary) }.getOrNull()
                runOnUiThread {
                    if (!isFinishing && !isDestroyed && dialog.isShowing) {
                        dialog.dismiss()
                        if (preview == null) notice("Check saved customer and appointment records before importing.")
                        else previewImport(preview, original, diary) { mapColumns(source, original, diary, chosen) }
                    }
                }
            }
        }
    }

    private fun previewImport(preview: SmartImport.Preview, original: String, diary: String, remap: () -> Unit) {
        val count = preview.ready.size
        val rows = preview.rows.map { r ->
            val c = r.contact
            val status = r.issue ?: "Ready"
            "#${r.row} • $status\n" + listOf(c.name.take(120), c.phone.take(40), c.email.take(254), c.notes.take(2000))
                .filter { it.isNotEmpty() }.joinToString("\n")
        }
        val title = label("Smart Import • $count ready • ${rows.size - count} skipped", 15f, true)
        title.setPadding(dp(20), dp(16), dp(20), dp(12))
        val list = ListView(this)
        list.addHeaderView(label(preview.mapping, 14f), null, false)
        if (preview.issues.isNotEmpty()) {
            list.addHeaderView(Button(this).apply {
                text = "Show skipped records (${preview.issues.size})"
                setOnClickListener {
                    AlertDialog.Builder(this@ClientActivity).setTitle("Skipped records")
                        .setMessage("Numbers count nonblank CSV records, including the header. Fix these entries in the source file and select it again.\n\n" +
                            preview.issues.joinToString("\n"))
                        .setPositiveButton("Back", null).show()
                }
            }, null, false)
        }
        val builder = AlertDialog.Builder(this).setCustomTitle(title)
            .setView(list.apply {
                adapter = ArrayAdapter(this@ClientActivity, android.R.layout.simple_list_item_1, rows)
            })
            .setNeutralButton("Remap") { _, _ -> remap() }
            .setNegativeButton("Cancel", null)
        if (count > 0) builder.setPositiveButton("Review import") { _, _ ->
            AlertDialog.Builder(this).setTitle("Add $count customer profiles?")
                .setMessage("Only ready rows will be added on this device. Existing profiles and bookings stay unchanged. This replaces the previous undo option.")
                .setNegativeButton("Cancel", null).setPositiveButton("Import") { _, _ ->
                    runCatching {
                        require(storedDiary() == diary)
                        val updated = SmartImport.append(original, preview)
                        updateImport(original, updated, SmartImport.token(original, updated, diary))
                    }.onFailure { notice("Import blocked. Reopen the CSV to check the current directory.") }
                }.show()
        }
        builder.show()
    }

    private fun updateImport(original: String, updated: String, token: String?) {
        require(packageName == "com.salonbook.pro.isolated" && clientDataReadable && storedClients() == original)
        val previous = prefs.getString(undoKey, null)
        val saved = prefs.edit().putString("client_records_v1", updated).putString(undoKey, token).commit()
        if (!saved) {
            // SharedPreferences updates its in-memory map even on a failed disk write.
            val restored = prefs.edit().putString("client_records_v1", original).putString(undoKey, previous).commit()
            notice(if (restored) "Save failed. Original profiles restored." else "Storage error. Check device storage before continuing.")
            if (!restored) { clientDataReadable = false; finish() }
            return
        }
        load()
        query = ""
        contactFilter = "All clients"
        render()
        notice(if (token == null) "Import undone" else "Customer profiles added")
    }

    private fun load() {
        try {
            val array = JSONArray(prefs.getString("client_records_v1", "[]") ?: "[]")
            val parsed = mutableListOf<Client>()
            for (i in 0 until array.length()) {
                val row = array.getJSONObject(i)
                val name = row.optString("name").trim()
                if (name.isNotEmpty()) parsed.add(Client(row.optString("id"), name,
                    row.optString("phone"), row.optString("email"), row.optString("notes")))
            }
            records.clear()
            records.addAll(parsed)
            clientDataReadable = true
        } catch (_: Exception) {
            clientDataReadable = false
            Toast.makeText(this, "Client records unavailable; editing disabled to protect saved data", Toast.LENGTH_LONG).show()
        }
    }

    private fun persist(): Boolean {
        if (!clientDataReadable) return false
        val array = JSONArray()
        records.forEach { c ->
            array.put(JSONObject().apply {
                put("id", c.id); put("name", c.name); put("phone", c.phone)
                put("email", c.email); put("notes", c.notes)
            })
        }
        return prefs.edit().putString("client_records_v1", array.toString()).commit()
    }

    private fun label(text: String, size: Float, bold: Boolean = false): TextView =
        TextView(this).apply {
            this.text = text
            textSize = size
            setTextColor(ink)
            if (bold) typeface = Typeface.DEFAULT_BOLD
            setPadding(0, dp(3), 0, dp(3))
        }

    private fun card(title: String, subtitle: String, click: () -> Unit) {
        val panel = LinearLayout(this).apply {
            orientation = LinearLayout.VERTICAL
            setPadding(dp(16), dp(10), dp(16), dp(10))
            background = surface()
            elevation = dp(2).toFloat()
            isClickable = true
            isFocusable = true
            contentDescription = title
            setOnClickListener { click() }
        }
        panel.addView(label(title, 18f, true))
        panel.addView(label(subtitle, 14f).apply { setTextColor(muted) })
        content.addView(panel, LinearLayout.LayoutParams(-1, -2).apply {
            bottomMargin = dp(10)
        })
    }

    private fun render() {
        val root = LinearLayout(this).apply {
            orientation = LinearLayout.VERTICAL
            setBackgroundColor(BoustioDesign.page)
            fitsSystemWindows = true
        }
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.R) {
            root.setOnApplyWindowInsetsListener { view, insets ->
                val bars = insets.getInsets(WindowInsets.Type.systemBars())
                view.setPadding(0, bars.top, 0, bars.bottom)
                insets
            }
        } else root.fitsSystemWindows = true
        window.navigationBarColor = Color.WHITE
        window.statusBarColor = BoustioDesign.page
        @Suppress("DEPRECATION")
        window.decorView.systemUiVisibility =
            View.SYSTEM_UI_FLAG_LIGHT_STATUS_BAR or View.SYSTEM_UI_FLAG_LIGHT_NAVIGATION_BAR
        directoryContainer = null
        val scroll = ScrollView(this)
        content = LinearLayout(this).apply {
            orientation = LinearLayout.VERTICAL
            setPadding(dp(20), dp(14), dp(20), dp(22))
        }
        scroll.addView(content)
        root.addView(scroll, LinearLayout.LayoutParams(-1, 0, 1f))
        root.addView(bottomNavigation())
        setContentView(root)
        val brand = LinearLayout(this).apply {
            orientation = LinearLayout.HORIZONTAL
            gravity = Gravity.CENTER_VERTICAL
            setPadding(0, 0, 0, dp(12))
        }
        brand.addView(ImageView(this).apply {
            setImageResource(R.drawable.boustio_mark)
            contentDescription = "Boustio brand mark"
        }, LinearLayout.LayoutParams(dp(44), dp(44)))
        val brandText = LinearLayout(this).apply {
            orientation = LinearLayout.VERTICAL
            setPadding(dp(12), 0, 0, 0)
        }
        brandText.addView(label("Boustio", 23f, true))
        brandText.addView(label("A booking platform with a difference", 11f).apply {
            setTextColor(teal)
        })
        brand.addView(brandText)
        content.addView(brand)
        content.addView(label("Client management", 25f, true))
        content.addView(label("Private client records saved on this test device.", 14f))
        content.addView(label("YOUR CLIENT DIRECTORY", 12f, true).apply { setTextColor(teal); setPadding(0, dp(16), 0, dp(8)) })
        if (!clientDataReadable) {
            content.addView(label("Client records unavailable. Editing disabled to protect saved data.", 14f, true))
        }
        card("+ Add client", "Save a name, phone, email and notes") { edit() }
        if (packageName == "com.salonbook.pro.isolated" && clientDataReadable) {
            card("Boustio Smart Import", "Preview a local customer CSV • Up to 500 rows") {
                try {
                    startActivityForResult(Intent(Intent.ACTION_OPEN_DOCUMENT).apply {
                        addCategory(Intent.CATEGORY_OPENABLE)
                        type = "*/*"
                        putExtra(Intent.EXTRA_LOCAL_ONLY, true)
                        putExtra(Intent.EXTRA_MIME_TYPES, arrayOf("text/csv", "text/plain", "application/csv", "application/vnd.ms-excel"))
                    }, importRequest)
                } catch (_: android.content.ActivityNotFoundException) { notice("No file picker available") }
            }
            card("Import appointments", "Match saved customers, staff and services • Check availability") {
                AlertDialog.Builder(this).setTitle("Appointment CSV")
                    .setMessage("Use these five headings and exact saved names. Up to 500 rows in a 1 MB UTF-8 file.\n\nCustomer,Staff,Service,Date,Time\nSam,Alex,Cut,2027-01-04,09:30\n\nUse local time. Set staff hours first. No payments are imported.")
                    .setNegativeButton("Cancel", null)
                    .setPositiveButton("Choose CSV") { _, _ ->
                        try {
                            startActivityForResult(Intent(Intent.ACTION_OPEN_DOCUMENT).apply {
                                addCategory(Intent.CATEGORY_OPENABLE)
                                type = "*/*"
                                putExtra(Intent.EXTRA_LOCAL_ONLY, true)
                            }, diaryRequest)
                        } catch (_: android.content.ActivityNotFoundException) { notice("No file picker available") }
                    }.show()
            }
            if (prefs.contains(diaryUndo)) card("Undo appointment import", "Last batch only • Unchanged records without payments") {
                val source = diarySource()
                AlertDialog.Builder(this).setTitle("Remove the last imported appointments?")
                    .setNegativeButton("Cancel", null)
                    .setPositiveButton("Undo") { _, _ -> changeDiary(source, null) }.show()
            }
            card("Save CSV template", "Blank customer headings • Fill in one customer per row") {
                try {
                    startActivityForResult(Intent(Intent.ACTION_CREATE_DOCUMENT).apply {
                        addCategory(Intent.CATEGORY_OPENABLE)
                        type = "text/csv"
                        putExtra(Intent.EXTRA_LOCAL_ONLY, true)
                        putExtra(Intent.EXTRA_TITLE, "Boustio-customers.csv")
                    }, templateRequest)
                } catch (_: android.content.ActivityNotFoundException) { notice("No file picker available") }
            }
            if (prefs.contains(undoKey)) card("Undo last import", "Requires unchanged profiles, bookings and no new links to imported customers") {
                AlertDialog.Builder(this).setTitle("Undo the last import?")
                    .setMessage("Only profiles added by the most recent import will be removed. Linked records block undo.")
                    .setNegativeButton("Cancel", null).setPositiveButton("Undo") { _, _ ->
                        runCatching {
                            synchronized(PracticeLedger::class.java) {
                                synchronized(PracticeShop::class.java) {
                                    val original = storedClients()
                                    val restored = SmartImport.checkedUndo(original, storedDiary(),
                                        requireNotNull(prefs.getString(undoKey, null)),
                                        requireNotNull(prefs.getString("local_waiting_list_v1", "[]")), noBackupFilesDir)
                                    updateImport(original, restored, null)
                                }
                            }
                        }.onFailure {
                            notice(if (it is SmartImport.LinkedProfile)
                                "Undo blocked. Imported customers have linked payments, Shop sales, preferences, rewards or waiting entries."
                            else "Undo unavailable. Check for changed customers, bookings or unreadable records.")
                        }
                    }.show()
            }
        }

        val search = EditText(this).apply {
            hint = "Search clients"
            contentDescription = "Search client directory"
            setSingleLine(true)
            inputType = InputType.TYPE_CLASS_TEXT
            setText(query)
            background = surface()
            setPadding(dp(14), dp(10), dp(14), dp(10))
            addTextChangedListener(object : TextWatcher {
                override fun beforeTextChanged(s: CharSequence?, start: Int, count: Int, after: Int) {}
                override fun onTextChanged(s: CharSequence?, start: Int, before: Int, count: Int) {
                    query = s?.toString()?.trim() ?: ""
                    refreshDirectory()
                }
                override fun afterTextChanged(s: Editable?) {}
            })
        }
        val searchRow = LinearLayout(this).apply {
            orientation = LinearLayout.HORIZONTAL
            gravity = Gravity.CENTER_VERTICAL
        }
        searchRow.addView(search, LinearLayout.LayoutParams(0, dp(52), 1f))
        val clearSearch = Button(this).apply {
            background = surface(mint)
            setTextColor(BoustioDesign.deepTeal)
            minHeight = dp(48)
            text = "Clear"
            contentDescription = "Clear client search"
            isAllCaps = false
            setTextColor(teal)
            setOnClickListener {
                search.setText("")
                search.clearFocus()
            }
        }
        searchRow.addView(clearSearch, LinearLayout.LayoutParams(dp(88), dp(52)))
        content.addView(searchRow, LinearLayout.LayoutParams(-1, -2).apply {
            bottomMargin = dp(12)
        })
        val contactFilterControl = Spinner(this).apply {
            background = surface()
            setPadding(dp(12), 0, dp(12), 0)
            val options = listOf("All clients", "Missing phone", "Missing email", "Missing phone or email")
            adapter = ArrayAdapter(this@ClientActivity, android.R.layout.simple_spinner_dropdown_item, options)
            setSelection(0)
            onItemSelectedListener = object : android.widget.AdapterView.OnItemSelectedListener {
                override fun onNothingSelected(parent: android.widget.AdapterView<*>?) {}
                override fun onItemSelected(parent: android.widget.AdapterView<*>?, view: View?, position: Int, id: Long) {
                    contactFilter = options[position]
                    refreshDirectory()
                }
            }
        }
        content.addView(label("CONTACT DETAILS", 12f, true).apply { setTextColor(teal) })
        content.addView(contactFilterControl, LinearLayout.LayoutParams(-1, dp(48)).apply { bottomMargin = dp(8) })
        val sortControl = Spinner(this).apply {
            background = surface()
            setPadding(dp(12), 0, dp(12), 0)
            val options = listOf("Name A-Z", "Name Z-A", "Most appointments")
            adapter = ArrayAdapter(this@ClientActivity,
                android.R.layout.simple_spinner_dropdown_item, options)
            setSelection(options.indexOf(sortBy).coerceAtLeast(0))
            contentDescription = "Sort client directory"
            onItemSelectedListener = object : android.widget.AdapterView.OnItemSelectedListener {
                override fun onNothingSelected(parent: android.widget.AdapterView<*>?) {}
                override fun onItemSelected(parent: android.widget.AdapterView<*>?,
                    view: View?, position: Int, id: Long) {
                    sortBy = options[position]
                    prefs.edit().putString("client_directory_sort_v1", sortBy).apply()
                    refreshDirectory()
                }
            }
        }
        content.addView(label("SORT CLIENTS", 12f, true).apply { setTextColor(teal) })
        content.addView(sortControl, LinearLayout.LayoutParams(-1, dp(48)).apply {
            bottomMargin = dp(6)
        })
        // One-tap recovery to the full A-Z directory without changing client data.
        content.addView(Button(this).apply {
            background = surface(mint)
            setTextColor(BoustioDesign.deepTeal)
            minHeight = dp(48)
            text = "Reset search and sorting"
            isAllCaps = false
            contentDescription = "Show all clients sorted by name"
            setOnClickListener {
                search.setText("")
                search.clearFocus()
                sortControl.setSelection(0)
                contactFilterControl.setSelection(0)
                contactFilter = "All clients"
                sortBy = "Name A-Z"
                prefs.edit().putString("client_directory_sort_v1", sortBy).apply()
                refreshDirectory()
            }
        }, LinearLayout.LayoutParams(-1, dp(48)).apply {
            bottomMargin = dp(12)
        })
        val directory = LinearLayout(this).apply { orientation = LinearLayout.VERTICAL }
        content.addView(directory)
        directoryContainer = directory
        refreshDirectory()
        content.addView(label("CLIENT MANAGEMENT TOOLS", 12f, true).apply { setTextColor(teal) })
        content.addView(Button(this).apply {
            background = surface(mint)
            setTextColor(BoustioDesign.deepTeal)
            minHeight = dp(48)
            text = "Check possible duplicate clients"
            isAllCaps = false
            setOnClickListener { showPossibleDuplicates() }
        }, LinearLayout.LayoutParams(-1, -2).apply { bottomMargin = dp(12) })
        content.addView(Button(this).apply {
            background = surface(mint)
            setTextColor(BoustioDesign.deepTeal)
            minHeight = dp(48)
            text = "Client data integrity check"
            isAllCaps = false
            setOnClickListener { showClientIntegrityCheck() }
        }, LinearLayout.LayoutParams(-1, -2).apply { bottomMargin = dp(12) })

    }

    /** Review-only comparison. Matching contact details can belong to different people. */
    private fun showPossibleDuplicates() {
        if (!clientDataReadable) {
            Toast.makeText(this, "Client records unavailable; no changes made", Toast.LENGTH_LONG).show()
            return
        }
        fun normalizedPhone(value: String): String? {
            val digits = value.filter { it.isDigit() }
            return digits.takeIf { it.length >= 7 }
        }
        fun normalizedEmail(value: String): String? =
            value.trim().lowercase(Locale.UK).takeIf { it.isNotBlank() }
        val matches = linkedMapOf<String, MutableSet<String>>()
        records.groupBy { normalizedPhone(it.phone) }.forEach { (key, clients) ->
            if (key != null && clients.size > 1) {
                matches.getOrPut("Matching phone number: ${clients.first().phone.trim()}") { linkedSetOf() }
                    .addAll(clients.map { it.name })
            }
        }
        records.groupBy { normalizedEmail(it.email) }.forEach { (key, clients) ->
            if (key != null && clients.size > 1) {
                matches.getOrPut("Matching email: $key") { linkedSetOf() }
                    .addAll(clients.map { it.name })
            }
        }
        val report = if (matches.isEmpty()) {
            "No matching phone numbers or email addresses found among saved client records."
        } else {
            matches.entries.joinToString("\\n\\n") { (reason, names) ->
                "$reason\\n" + names.joinToString("\\n") { "• $it" }
            } + "\\n\\nThese are possible matches only. Shared contact details do not prove duplicate clients."
        }
        AlertDialog.Builder(this)
            .setTitle("Possible duplicate clients")
            .setMessage(report)
            .setPositiveButton("Close", null)
            .show()
    }

    /** Read-only local review; no backup, restore, repair or client edits. */
    private fun showClientIntegrityCheck() {
        if (!clientDataReadable) {
            AlertDialog.Builder(this)
                .setTitle("Client data integrity check")
                .setMessage("Saved client records could not be read. No changes were made. Do not clear app data.")
                .setPositiveButton("Close", null)
                .show()
            return
        }
        val total = records.size
        val missingPhone = records.count { it.phone.isBlank() }
        val missingEmail = records.count { it.email.isBlank() }
        val missingEither = records.count { it.phone.isBlank() || it.email.isBlank() }
        val missingBoth = records.count { it.phone.isBlank() && it.email.isBlank() }
        val uniqueIds = records.map { it.id }.filter { it.isNotBlank() }.toSet().size
        val invalidIds = records.count { it.id.isBlank() }
        val duplicateIds = total - invalidIds - uniqueIds
        val report = listOf(
            "Saved clients: $total",
            "Missing phone: $missingPhone",
            "Missing email: $missingEmail",
            "Missing phone or email: $missingEither",
            "Missing both: $missingBoth",
            "Missing client IDs: $invalidIds",
            "Repeated client IDs: $duplicateIds",
            "",
            "Review only — no records were changed, repaired, merged or deleted."
        ).joinToString("\n")
        AlertDialog.Builder(this)
            .setTitle("Client data integrity check")
            .setMessage(report)
            .setPositiveButton("Close", null)
            .show()
    }

    private var directoryContainer: LinearLayout? = null

    private fun refreshDirectory() {
        val target = directoryContainer ?: return
        target.removeAllViews()
        // Read appointment names once per refresh rather than parsing bookings for every row.
        val bookingNames = readBookingNames()
        val appointmentCounts = bookingNames.groupingBy { it.lowercase(Locale.UK) }.eachCount()
        fun countFor(name: String) = appointmentCounts[name.lowercase(Locale.UK)] ?: 0
        val directoryNames = (records.map { it.name } + bookingNames)
             .distinctBy { it.lowercase(Locale.UK) }
        // Ignore repeated whitespace and letter case when matching names and contact details.
        fun normalized(value: String) = value.trim().replace(Regex("\\s+"), " ")
            .lowercase(Locale.UK)
        val normalizedQuery = normalized(query)
        val matching = directoryNames.filter { name ->
            val contact = records.firstOrNull { it.name.equals(name, ignoreCase = true) }
            val missingPhone = contact?.phone.isNullOrBlank()
            val missingEmail = contact?.email.isNullOrBlank()
            val matchesContactFilter = when (contactFilter) {
                "Missing phone" -> missingPhone
                "Missing email" -> missingEmail
                "Missing phone or email" -> missingPhone || missingEmail
                else -> true
            }
            matchesContactFilter && (normalized(name).contains(normalizedQuery) ||
                (contact?.phone?.let { normalized(it).contains(normalizedQuery) } == true) ||
                (contact?.email?.let { normalized(it).contains(normalizedQuery) } == true) ||
                (contact?.notes?.let { normalized(it).contains(normalizedQuery) } == true))
        }
        val visible = when (sortBy) {
            "Name Z-A" -> matching.sortedWith(compareByDescending(String.CASE_INSENSITIVE_ORDER) { it })
            "Most appointments" -> matching.sortedWith(
                compareByDescending<String> { countFor(it) }
                    .thenBy(String.CASE_INSENSITIVE_ORDER) { it })
            else -> matching.sortedWith(String.CASE_INSENSITIVE_ORDER)
        }
        fun clientLabel(count: Int) = if (count == 1) "1 client" else "$count clients"
        target.addView(label("CLIENT DIRECTORY • ${clientLabel(directoryNames.size).uppercase(Locale.UK)}", 13f, true))
        target.addView(label(
            if (query.isNotBlank()) "Showing ${clientLabel(visible.size)} of ${clientLabel(directoryNames.size)} • Sorted: $sortBy"
            else "Showing ${clientLabel(visible.size)} • Filter: $contactFilter • Sorted: $sortBy", 13f
        ).apply {
            setTextColor(teal)
            contentDescription = "Client directory results: ${clientLabel(visible.size)} of ${clientLabel(directoryNames.size)}. Sorting: $sortBy"
        })
        if (visible.isEmpty()) {
            val emptyMessage = when {
                !clientDataReadable -> "Saved client records are unavailable. Editing is disabled; do not clear app data."
                directoryNames.isEmpty() -> "No clients yet — add a client above."
                query.isNotBlank() -> "No clients match your search. Try a shorter name, phone number or email, or tap Reset search and sorting above to show everyone."
                else -> "No clients to display."
            }
            target.addView(label(emptyMessage, 15f))
        }
        // Alphabetical section markers improve scanning without changing client order.
        var previousSection: String? = null
        visible.forEach { name ->
            if (sortBy != "Most appointments") {
                val section = name.trim().firstOrNull()?.uppercaseChar()?.toString() ?: "#"
                if (section != previousSection) {
                    target.addView(label(section, 13f, true).apply {
                        setTextColor(teal)
                        contentDescription = "Client names beginning with $section"
                    })
                    previousSection = section
                }
            }
            val c = records.firstOrNull { it.name.equals(name, ignoreCase = true) }
            val count = countFor(name)
            val subtitle = listOfNotNull(
                c?.phone?.takeIf { it.isNotBlank() }?.let { "Phone: $it" },
                c?.email?.takeIf { it.isNotBlank() }?.let { "Email: $it" },
                appointmentLabel(count)
            ).joinToString(" • ")
            val panel = LinearLayout(this).apply {
                orientation = LinearLayout.VERTICAL
                setPadding(dp(16), dp(10), dp(16), dp(10))
                background = surface()
                elevation = dp(2).toFloat()
                isClickable = true
                isFocusable = true
                val contactSummary = listOfNotNull(
                    c?.phone?.takeIf { it.isNotBlank() }?.let { "Phone $it" },
                    c?.email?.takeIf { it.isNotBlank() }?.let { "Email $it" }
                ).joinToString(". ")
                contentDescription = listOfNotNull(
                    name,
                    contactSummary.takeIf { it.isNotBlank() },
                    appointmentLabel(count),
                    if (c != null) "Double tap to open client profile"
                    else "Double tap to view appointment history"
                ).joinToString(". ")
                setOnClickListener { if (c != null) details(c.id) else appointmentHistory(name) }
            }
            panel.addView(label(name, 17f, true))
            panel.addView(label(subtitle, 13f).apply { setTextColor(muted) })
            target.addView(panel, LinearLayout.LayoutParams(-1, -2).apply {
                bottomMargin = dp(10)
            })
        }
        target.addView(label("APPOINTMENT HISTORY", 13f, true))
        val total = directoryNames.sumOf { countFor(it) }
        target.addView(label(if (total == 0) "No appointments on this test installation."
            else "${appointmentLabel(total)} — tap a client to view history.", 14f))

    }

    private fun readBookingNames(): List<String> {
        return try {
            val array = JSONArray(prefs.getString("bookings", "[]") ?: "[]")
            (0 until array.length()).mapNotNull { i ->
                array.optJSONObject(i)?.optString("client")?.trim()?.takeIf { it.isNotBlank() }
            }
        } catch (_: Exception) { emptyList() }
    }

    private fun bookingCount(name: String): Int {
        return try {
            val array = JSONArray(prefs.getString("bookings", "[]") ?: "[]")
            (0 until array.length()).count { i ->
                array.optJSONObject(i)?.optString("client")?.trim()?.equals(name, true) == true
            }
        } catch (_: Exception) { 0 }
    }

    private fun appointmentHistory(name: String) {
        val array = try {
            JSONArray(prefs.getString("bookings", "[]") ?: "[]")
        } catch (_: Exception) {
            Toast.makeText(this, "Unable to load appointment history", Toast.LENGTH_LONG).show()
            return
        }
        val entries = (0 until array.length()).mapNotNull { i ->
            val booking = array.optJSONObject(i) ?: return@mapNotNull null
            if (!booking.optString("client").trim().equals(name, true)) return@mapNotNull null
            booking
        }.sortedWith(compareByDescending<JSONObject> {
            it.optString("date") + " " + it.optString("time")
        })
        val list = LinearLayout(this).apply {
            orientation = LinearLayout.VERTICAL
            setPadding(dp(18), dp(8), dp(18), dp(8))
        }
        list.addView(label("${appointmentLabel(entries.size)}", 14f, true).apply {
            setTextColor(teal)
        })
        if (entries.isEmpty()) {
            list.addView(label("No appointments recorded for this client.", 15f).apply {
                contentDescription = "No appointment history for $name"
            })
        } else {
            entries.forEach { booking ->
                val panel = LinearLayout(this).apply {
                    orientation = LinearLayout.VERTICAL
                    setPadding(dp(14), dp(10), dp(14), dp(10))
                    background = surface(mint)
                }
                val dateTime = listOf(FriendlyDate.format(booking.optString("date")), booking.optString("time"))
                    .filter { it.isNotBlank() }.joinToString(" • ")
                val service = booking.optString("service").ifBlank { "Service not provided" }
                panel.isFocusable = true
                panel.contentDescription = "Appointment for $name. Date and time: ${dateTime.ifBlank { "Not provided" }}. Service: $service."
                panel.addView(label(dateTime.ifBlank { "Date not provided" }, 15f, true))
                panel.addView(label(service, 14f))
                list.addView(panel, LinearLayout.LayoutParams(-1, -2).apply {
                    bottomMargin = dp(9)
                })
            }
        }
        val scroll = ScrollView(this).apply { addView(list) }
        AlertDialog.Builder(this).setTitle("Appointment history • $name")
            .setView(scroll)
            .setPositiveButton("Close", null)
            .setNeutralButton("Client profile") { _, _ ->
                val record = records.firstOrNull { it.name.equals(name, true) }
                if (record != null) details(record.id) else edit(prefillName = name)
            }.show()
    }

    private fun bottomNavigation(): LinearLayout = LinearLayout(this).apply {
        orientation = LinearLayout.HORIZONTAL
        setBackgroundColor(Color.WHITE)
        setPadding(dp(9), dp(8), dp(9), dp(8))
        elevation = dp(8).toFloat()
        listOf(
            Triple(R.drawable.nav_home, "Home", false),
            Triple(R.drawable.nav_calendar, "Calendar", false),
            Triple(R.drawable.nav_clients, "Clients", true),
            Triple(R.drawable.nav_settings, "Settings", false)
        ).forEach { (icon, title, selected) ->
            val tab = LinearLayout(this@ClientActivity).apply {
                orientation = LinearLayout.VERTICAL
                gravity = Gravity.CENTER
                background = surface(if (selected) mint else Color.WHITE)
                setPadding(0, dp(6), 0, dp(6))
                isClickable = true
                isFocusable = true
                contentDescription = title
                setOnClickListener {
                    if (selected) render() else {
                        startActivity(Intent(this@ClientActivity, MainActivity::class.java)
                            .putExtra("boustio_tab", title)
                            .addFlags(Intent.FLAG_ACTIVITY_CLEAR_TOP or Intent.FLAG_ACTIVITY_SINGLE_TOP))
                        finish()
                    }
                }
            }
            tab.addView(ImageView(this@ClientActivity).apply {
                setImageResource(icon)
                setColorFilter(if (selected) teal else muted)
            }, LinearLayout.LayoutParams(dp(25), dp(25)))
            tab.addView(label(title, 12f, selected).apply {
                gravity = Gravity.CENTER
                setPadding(0, dp(3), 0, 0)
                setTextColor(if (selected) BoustioDesign.deepTeal else muted)
            })
            BoustioDesign.navigationTab(tab, selected)
            addView(tab, LinearLayout.LayoutParams(0, -2, 1f))
        }
    }

    private fun details(id: String) {
        val c = records.firstOrNull { it.id == id } ?: return
        val profile = LinearLayout(this).apply {
            orientation = LinearLayout.VERTICAL
            setPadding(dp(20), dp(16), dp(20), dp(16))
            background = surface()
        }
        profile.addView(label("CONTACT DETAILS", 12f, true).apply { setTextColor(teal) })
        profile.addView(label("Phone", 12f).apply { setTextColor(muted) })
        profile.addView(label(c.phone.ifBlank { "Not provided" }, 16f).apply { contentDescription = "Phone: ${c.phone.ifBlank { "Not provided" }}" })
        profile.addView(label("Email", 12f).apply { setTextColor(muted) })
        profile.addView(label(c.email.ifBlank { "Not provided" }, 16f).apply { contentDescription = "Email: ${c.email.ifBlank { "Not provided" }}" })
        val contactRow = LinearLayout(this).apply { orientation = LinearLayout.HORIZONTAL }
        profile.addView(contactRow)
        val extraActions = mutableListOf<Button>()
        fun contactAction(button: Button) {
            contactRow.addView(button, LinearLayout.LayoutParams(0, dp(52), 1f).apply { marginEnd = dp(5) })
        }
        if (c.phone.isNotBlank()) {
            contactAction(Button(this).apply {
            background = surface(mint)
            setTextColor(BoustioDesign.deepTeal)
            minHeight = dp(48)
                text = "Call"
                background = surface(Color.rgb(221, 244, 232))
                contentDescription = "Call client"
                textSize = 12f
                isAllCaps = false
                setOnClickListener {
                    try {
                        startActivity(Intent(Intent.ACTION_DIAL, Uri.fromParts("tel", c.phone.trim(), null)))
                    } catch (_: android.content.ActivityNotFoundException) {
                        Toast.makeText(this@ClientActivity, "No phone app available", Toast.LENGTH_SHORT).show()
                    }
                }
            })
        }
        if (c.email.isNotBlank()) {
            contactAction(Button(this).apply {
            background = surface(mint)
            setTextColor(BoustioDesign.deepTeal)
            minHeight = dp(48)
                text = "Email"
                background = surface(Color.rgb(225, 237, 252))
                contentDescription = "Email client"
                textSize = 12f
                isAllCaps = false
                setOnClickListener {
                    try {
                        startActivity(Intent(Intent.ACTION_SENDTO, Uri.fromParts("mailto", c.email.trim(), null)))
                    } catch (_: android.content.ActivityNotFoundException) {
                        Toast.makeText(this@ClientActivity, "No email app available", Toast.LENGTH_SHORT).show()
                    }
                }
            })
        }
        if (c.phone.isNotBlank()) {
            extraActions.add(Button(this).apply {
            background = surface(mint)
            setTextColor(BoustioDesign.deepTeal)
            minHeight = dp(48)
                text = "Copy phone number"
                isAllCaps = false
                setOnClickListener {
                    val clipboard = getSystemService(Context.CLIPBOARD_SERVICE) as ClipboardManager
                    clipboard.setPrimaryClip(ClipData.newPlainText("Client phone number", c.phone.trim()))
                    Toast.makeText(this@ClientActivity, "Phone number copied", Toast.LENGTH_SHORT).show()
                }
            })
        }
        if (c.email.isNotBlank()) {
            extraActions.add(Button(this).apply {
            background = surface(mint)
            setTextColor(BoustioDesign.deepTeal)
            minHeight = dp(48)
                text = "Copy email address"
                isAllCaps = false
                setOnClickListener {
                    val clipboard = getSystemService(Context.CLIPBOARD_SERVICE) as ClipboardManager
                    clipboard.setPrimaryClip(ClipData.newPlainText("Client email address", c.email.trim()))
                    Toast.makeText(this@ClientActivity, "Email address copied", Toast.LENGTH_SHORT).show()
                }
            })
        }
        whatsappNumber(c.phone)?.let { number ->
            contactAction(Button(this).apply {
            background = surface(mint)
            setTextColor(BoustioDesign.deepTeal)
            minHeight = dp(48)
                text = "WhatsApp"
                background = surface(Color.rgb(218, 245, 225))
                contentDescription = "WhatsApp client"
                textSize = 12f
                isAllCaps = false
                setOnClickListener {
                    try {
                        startActivity(Intent(Intent.ACTION_VIEW, Uri.parse("https://wa.me/$number")))
                    } catch (_: android.content.ActivityNotFoundException) {
                        Toast.makeText(this@ClientActivity, "No app available to open WhatsApp", Toast.LENGTH_SHORT).show()
                    }
                }
            })
        }
        extraActions.add(Button(this).apply {
            background = surface(mint)
            setTextColor(BoustioDesign.deepTeal)
            minHeight = dp(48)
            text = "Copy client summary"
            isAllCaps = false
            setOnClickListener {
                val summary = listOfNotNull(
                    c.name.trim().takeIf { it.isNotBlank() },
                    c.phone.trim().takeIf { it.isNotBlank() }?.let { "Phone: $it" },
                    c.email.trim().takeIf { it.isNotBlank() }?.let { "Email: $it" }
                ).joinToString("\n")
                val clipboard = getSystemService(Context.CLIPBOARD_SERVICE) as ClipboardManager
                clipboard.setPrimaryClip(ClipData.newPlainText("Client contact summary", summary))
                Toast.makeText(this@ClientActivity, "Client summary copied", Toast.LENGTH_SHORT).show()
            }
        })
        extraActions.add(Button(this).apply {
            background = surface(mint)
            setTextColor(BoustioDesign.deepTeal)
            minHeight = dp(48)
            text = "Share client contact"
            isAllCaps = false
            setOnClickListener {
                val summary = listOfNotNull(
                    c.name.trim().takeIf { it.isNotBlank() },
                    c.phone.trim().takeIf { it.isNotBlank() }?.let { "Phone: $it" },
                    c.email.trim().takeIf { it.isNotBlank() }?.let { "Email: $it" }
                ).joinToString("\n")
                val share = Intent(Intent.ACTION_SEND).apply {
                    type = "text/plain"
                    putExtra(Intent.EXTRA_TEXT, summary)
                }
                try {
                    startActivity(Intent.createChooser(share, "Share client contact"))
                } catch (_: android.content.ActivityNotFoundException) {
                    Toast.makeText(this@ClientActivity, "No app available to share contact", Toast.LENGTH_SHORT).show()
                }
            }
        })
        profile.addView(label("CLIENT NOTES", 12f, true).apply { setTextColor(teal) })
        profile.addView(label(c.notes.ifBlank { "No notes saved" }, 15f).apply { contentDescription = "Client notes: ${c.notes.ifBlank { "No notes saved" }}" })
        profile.addView(label("${appointmentLabel(bookingCount(c.name))} • View history below", 13f).apply {
            setTextColor(muted)
            contentDescription = "${appointmentLabel(bookingCount(c.name))}. Use History button to view appointments."
        })
        val dialog = AlertDialog.Builder(this)
            .setTitle(c.name)
            .setView(ScrollView(this).apply { addView(profile) })
            .setPositiveButton("Edit") { _, _ -> edit(c.id) }
            .setNeutralButton("History") { _, _ -> appointmentHistory(c.name) }
            .setNegativeButton("More", null)
            .create()
        dialog.setOnShowListener {
            dialog.getButton(AlertDialog.BUTTON_NEGATIVE).setOnClickListener {
                AlertDialog.Builder(this)
                    .setTitle("Client actions")
                    .setItems((extraActions.map { it.text.toString() } + listOf("Delete client", "Cancel")).toTypedArray()) { _, choice ->
                        if (choice < extraActions.size) extraActions[choice].performClick()
                        else if (choice == extraActions.size) { dialog.dismiss(); delete(c.id) }
                    }.show()
            }
        }
        dialog.show()
        dialog.window?.apply {
            setBackgroundDrawable(android.graphics.drawable.ColorDrawable(Color.WHITE))
            setLayout(android.view.ViewGroup.LayoutParams.MATCH_PARENT, android.view.ViewGroup.LayoutParams.MATCH_PARENT)
        }
    }

    private fun edit(id: String? = null, prefillName: String = "") {
        if (!clientDataReadable) {
            Toast.makeText(this, "Editing unavailable until client data can be read safely", Toast.LENGTH_LONG).show()
            return
        }
        val current = records.firstOrNull { it.id == id }
        val form = LinearLayout(this).apply {
            orientation = LinearLayout.VERTICAL
            setPadding(dp(20), dp(6), dp(20), 0)
        }
        fun field(hintText: String, value: String, kind: Int): EditText =
            EditText(this).apply {
                hint = hintText
                setText(value)
                inputType = kind
                form.addView(this)
            }
        val name = field("Name (required)", current?.name ?: prefillName,
            InputType.TYPE_CLASS_TEXT or InputType.TYPE_TEXT_FLAG_CAP_WORDS)
        val phone = field("Phone", current?.phone ?: "", InputType.TYPE_CLASS_PHONE)
        val email = field("Email", current?.email ?: "",
            InputType.TYPE_CLASS_TEXT or InputType.TYPE_TEXT_VARIATION_EMAIL_ADDRESS)
        val notes = field("Notes", current?.notes ?: "",
            InputType.TYPE_CLASS_TEXT or InputType.TYPE_TEXT_FLAG_MULTI_LINE)
        val dialog = AlertDialog.Builder(this)
            .setTitle(if (current == null) "Add client" else "Edit client")
            .setView(form)
            .setNegativeButton("Cancel", null)
            .setPositiveButton("Save", null)
            .create()
        dialog.setOnShowListener {
            dialog.getButton(AlertDialog.BUTTON_POSITIVE).setOnClickListener {
                val n = name.text.toString().trim()
                val p = phone.text.toString().trim()
                val e = email.text.toString().trim()
                val note = notes.text.toString().trim()
                if (n.isEmpty() || n.length > 120 || p.length > 40 ||
                    e.length > 254 || note.length > 2000) {
                    name.error = "Name required; check field lengths"
                    return@setOnClickListener
                }
                if (e.isNotEmpty() && !android.util.Patterns.EMAIL_ADDRESS.matcher(e).matches()) {
                    email.error = "Enter a valid email"
                    return@setOnClickListener
                }
                if (records.any { it.id != current?.id && it.name.equals(n, true) }) {
                    name.error = "This client name already exists"
                    return@setOnClickListener
                }
                val before = records.map { it.copy() }
                if (current == null) records.add(Client(UUID.randomUUID().toString(), n, p, e, note))
                else { current.name = n; current.phone = p; current.email = e; current.notes = note }
                if (!persist()) {
                    records.clear()
                    records.addAll(before)
                    Toast.makeText(this, "Save failed; please retry", Toast.LENGTH_LONG).show()
                    return@setOnClickListener
                }
                dialog.dismiss()
                render()
            }
        }
        dialog.show()
    }

    private fun delete(id: String) {
        if (!clientDataReadable) {
            Toast.makeText(this, "Deletion unavailable until client data can be read safely", Toast.LENGTH_LONG).show()
            return
        }
        val c = records.firstOrNull { it.id == id } ?: return
        val bookingArray = try {
            JSONArray(prefs.getString("bookings", "[]") ?: "[]")
        } catch (_: Exception) {
            Toast.makeText(this, "Unable to verify appointment history", Toast.LENGTH_LONG).show()
            return
        }
        for (i in 0 until bookingArray.length()) {
            if (bookingArray.optJSONObject(i)?.optString("client")
                    ?.trim()?.equals(c.name, true) == true) {
                Toast.makeText(this, "Client has bookings; deletion blocked", Toast.LENGTH_LONG).show()
                return
            }
        }
        AlertDialog.Builder(this).setTitle("Delete ${c.name}?")
            .setMessage("Delete this saved contact profile? This cannot be undone.")
            .setNegativeButton("Cancel", null)
            .setPositiveButton("Delete") { _, _ ->
                val before = records.toList()
                records.removeAll { it.id == id }
                if (!persist()) {
                    records.clear()
                    records.addAll(before)
                    Toast.makeText(this, "Delete failed; please retry", Toast.LENGTH_LONG).show()
                }
                render()
            }.show()
    }
}
