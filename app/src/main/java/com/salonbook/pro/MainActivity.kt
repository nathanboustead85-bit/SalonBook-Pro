package com.salonbook.pro

import android.app.Activity
import android.app.AlertDialog
import android.app.DatePickerDialog
import android.app.TimePickerDialog
import android.content.Intent
import android.graphics.Color
import android.graphics.drawable.GradientDrawable
import android.graphics.Typeface
import android.os.Bundle
import android.view.Gravity
import android.view.View
import android.view.WindowInsets
import android.os.Build
import android.view.ViewGroup
import android.widget.*
import org.json.JSONArray
import org.json.JSONObject
import java.text.SimpleDateFormat
import java.util.Calendar
import java.util.Locale
import java.util.UUID

class MainActivity : Activity() {

    private val purple = BoustioDesign.teal
    private val dark = BoustioDesign.ink
    private val background = Color.rgb(244, 250, 249)

    private val prefs by lazy {
        getSharedPreferences("salonbook_data", MODE_PRIVATE)
    }

    private val bookings = mutableListOf<Booking>()
    private var selectedDate = today()
    private lateinit var container: LinearLayout
    private var activeTab = "Home"
    private var activeScreen = "Home"
    private var activePreview = ""
    private data class Route(val screen: String, val preview: String, val scroll: Int)
    private val backRoutes = java.util.ArrayDeque<Route>()
    private var renderedRoute: Route? = null
    private var restoringRoute = false

    @Suppress("DEPRECATION")
    override fun onBackPressed() {
        if (activeScreen == "Home") {
            AlertDialog.Builder(this).setTitle("Exit Boustio?")
                .setMessage("Your saved records will remain on this device.")
                .setPositiveButton("Exit") { _, _ -> finish() }
                .setNegativeButton("Stay", null).show()
            return
        }
        val previous = backRoutes.pollLast()
        restoringRoute = true
        try {
            if (previous != null) {
                restoreScreen(if (previous.screen == "ClientDetails") "Clients" else previous.screen, previous.preview)
                val scroll = screenScroll
                scroll.post { scroll.scrollTo(0, previous.scroll) }
            } else {
                restoreScreen(when (activeScreen) {
                    "Preview" -> "Hub"
                    "ClientDetails" -> "Clients"
                    else -> "Home"
                }, null)
            }
        } finally { restoringRoute = false }
    }
    private lateinit var screenScroll: ScrollView
    // Keep draft fields in memory only across configuration recreation; never persist personal data.
    private var activeDraftSnapshot: (() -> Bundle)? = null
    private var firstResume = true
    override fun onRetainNonConfigurationInstance(): Any? = activeDraftSnapshot?.invoke()

    private var refreshAfterChild = false
    private fun openChild(intent: Intent) {
        refreshAfterChild = true
        startActivity(intent)
    }
    override fun onSaveInstanceState(outState: Bundle) {
        super.onSaveInstanceState(outState)
        outState.putStringArray("accountant_request", pendingAccountant)
        outState.putString("practice_csv_start", pendingReportStart)
        outState.putInt("practice_csv_period", pendingReportPeriod)
        // Never place client names or unfinished appointment fields in this navigation bundle.
        outState.putStringArrayList("navigation_history", ArrayList(backRoutes.map { if (it.screen == "ClientDetails") "Clients" else it.screen }))
        outState.putStringArrayList("navigation_history_previews", ArrayList(backRoutes.map { it.preview }))
        outState.putIntArray("navigation_history_scrolls", backRoutes.map { it.scroll }.toIntArray())
        outState.putString("navigation_screen", if (activeScreen == "ClientDetails") "Clients" else activeScreen)
        outState.putString("navigation_preview", activePreview)
        outState.putString("navigation_date", selectedDate)
        outState.putInt("navigation_scroll", if (::screenScroll.isInitialized) screenScroll.scrollY else 0)
    }
    private fun restoreScreen(route: String?, preview: String?) {
        when (route) {
            "Calendar" -> showCalendar()
            "Clients" -> showClients()
            "Settings" -> showBusinessSettings()
            "Appointments" -> showAppointments()
            "Hub" -> showBusinessHub()
            "Storefront" -> showStorefront()
            "Collections" -> showStorefront(true)
            "Preview" -> showFeaturePreview(preview.orEmpty())
            else -> showDashboard()
        }
    }
    private val muted = BoustioDesign.muted
    private val mint = BoustioDesign.mint

    data class Booking(
        val id: String,
        var client: String,
        var service: String,
        var date: String,
        var time: String,
        var notes: String,
        var serviceId: String = "",
        var staffId: String = "",
        var duration: Int = 0,
        var price: String = ""
    )

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        pendingAccountant = savedInstanceState?.getStringArray("accountant_request")
        pendingReportStart = savedInstanceState?.getString("practice_csv_start")
        pendingReportPeriod = savedInstanceState?.getInt("practice_csv_period", -1) ?: -1
        loadBookings()
        if (savedInstanceState != null && intent?.getStringExtra("boustio_tab") == null) {
            selectedDate = savedInstanceState.getString("navigation_date") ?: today()
            restoreScreen(savedInstanceState.getString("navigation_screen"), savedInstanceState.getString("navigation_preview"))
            val routes = savedInstanceState.getStringArrayList("navigation_history").orEmpty()
            val previews = savedInstanceState.getStringArrayList("navigation_history_previews").orEmpty()
            val scrolls = savedInstanceState.getIntArray("navigation_history_scrolls") ?: intArrayOf()
            routes.take(32).forEachIndexed { i, route ->
                if (route in setOf("Home", "Calendar", "Clients", "Settings", "Appointments", "Hub", "Preview")) {
                    backRoutes.addLast(Route(route, previews.getOrNull(i).orEmpty(), scrolls.getOrNull(i)?.coerceAtLeast(0) ?: 0))
                }
            }
            val offset = savedInstanceState.getInt("navigation_scroll")
            screenScroll.post { screenScroll.scrollTo(0, offset) }
        } else openRequestedTab()
        (lastNonConfigurationInstance as? Bundle)?.let { draft ->
            val id = draft.getString("existingId")
            val existing = id?.let { key -> bookings.firstOrNull { it.id == key } }
            if (id == null || existing != null) {
                window.decorView.post {
                    if (!isFinishing && !isDestroyed) bookingDialog(existing, selectedDate, draft)
                }
            }
        }
    }

    override fun onNewIntent(intent: Intent) {
        super.onNewIntent(intent)
        setIntent(intent)
        backRoutes.clear()
        renderedRoute = null
        openRequestedTab()
    }

    private fun openRequestedTab() {
        when (intent?.getStringExtra("boustio_tab")) {
            "Calendar" -> showCalendar()
            "Clients" -> showClients()
            "Settings" -> showBusinessSettings()
            else -> showDashboard()
        }
        intent?.removeExtra("boustio_tab")
    }

    override fun onResume() {
        super.onResume()
        if (firstResume) { firstResume = false; return }
        if (refreshAfterChild && ::container.isInitialized) {
            refreshAfterChild = false
            val offset = screenScroll.scrollY
            loadBookings()
            restoreScreen(if (activeScreen == "ClientDetails") "Clients" else activeScreen, activePreview)
            screenScroll.post { screenScroll.scrollTo(0, offset) }
        }
    }

    private fun today(): String =
        SimpleDateFormat("yyyy-MM-dd", Locale.UK)
            .format(System.currentTimeMillis())

    private fun readRecords(key: String): List<JSONObject> {
        return try {
            val array = JSONArray(
                prefs.getString(key, "[]") ?: "[]"
            )

            (0 until array.length()).map {
                array.getJSONObject(it)
            }
        } catch (_: Exception) {
            emptyList()
        }
    }

    private fun dp(value: Int): Int = (value * resources.displayMetrics.density).toInt()

    private fun screen(title: String) {
        val next = Route(activeScreen, activePreview, 0)
        val previous = renderedRoute
        if (!restoringRoute && previous != null &&
            (previous.screen != next.screen || previous.preview != next.preview)) {
            if (next.screen == "Home") backRoutes.clear()
            else {
                if (backRoutes.size >= 32) backRoutes.removeFirst()
                backRoutes.addLast(previous.copy(scroll = if (::screenScroll.isInitialized) screenScroll.scrollY else 0))
            }
        }
        renderedRoute = next
        val root = LinearLayout(this).apply {
            orientation = LinearLayout.VERTICAL
            setBackgroundColor(BoustioDesign.page)
        }
        val scroll = ScrollView(this).apply {
            isFillViewport = false
        }
        container = LinearLayout(this).apply {
            orientation = LinearLayout.VERTICAL
            setPadding(dp(20), dp(24), dp(20), dp(30))
        }
        screenScroll = scroll
        scroll.addView(container, android.widget.FrameLayout.LayoutParams(-1, -2, Gravity.CENTER_HORIZONTAL))
        root.addView(scroll, LinearLayout.LayoutParams(-1, 0, 1f))
        val navigation = bottomNavigation()
        root.addView(navigation, LinearLayout.LayoutParams(-1, -2).apply { gravity = Gravity.CENTER_HORIZONTAL })
        root.addOnLayoutChangeListener { _, left, _, right, _, _, _, _, _ ->
            val available = right - left - root.paddingLeft - root.paddingRight
            if (available > 0) {
                val contentWidth = minOf(available, dp(840))
                val navigationWidth = minOf(available, dp(720))
                if (container.layoutParams.width != contentWidth) {
                    container.layoutParams = container.layoutParams.apply { width = contentWidth }
                }
                if (navigation.layoutParams.width != navigationWidth) {
                    navigation.layoutParams = navigation.layoutParams.apply { width = navigationWidth }
                }
            }
        }
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.R) {
            root.setOnApplyWindowInsetsListener { view, insets ->
                val bars = insets.getInsets(WindowInsets.Type.systemBars())
                view.setPadding(bars.left, bars.top, bars.right, bars.bottom)
                insets
            }
        } else {
            root.fitsSystemWindows = true
        }
        window.navigationBarColor = Color.WHITE
        window.statusBarColor = BoustioDesign.page
        @Suppress("DEPRECATION")
        window.decorView.systemUiVisibility =
            View.SYSTEM_UI_FLAG_LIGHT_STATUS_BAR or View.SYSTEM_UI_FLAG_LIGHT_NAVIGATION_BAR
        setContentView(root)

        val brand = LinearLayout(this).apply {
            orientation = LinearLayout.HORIZONTAL
            gravity = Gravity.CENTER_VERTICAL
            setPadding(0, 0, 0, dp(25))
        }
        brand.addView(ImageView(this).apply {
            setImageResource(R.drawable.boustio_mark)
            contentDescription = "Boustio brand mark"
            scaleType = ImageView.ScaleType.FIT_CENTER
        }, LinearLayout.LayoutParams(dp(52), dp(52)))
        val brandText = LinearLayout(this).apply {
            orientation = LinearLayout.VERTICAL
            setPadding(dp(12), 0, 0, 0)
        }
        brandText.addView(dashboardLabel("Boustio", 25f, true))
        brandText.addView(TextView(this).apply {
            text = "A booking platform with a difference"
            textSize = 11f
            setTextColor(Color.rgb(17, 106, 96))
        })
        brand.addView(brandText)
        container.addView(brand)
        container.addView(TextView(this).apply {
            text = title
            textSize = 28f
            typeface = Typeface.DEFAULT_BOLD
            setTextColor(dark)
            setPadding(0, 0, 0, dp(8))
        })
    }

    private fun bottomNavigation(): LinearLayout =
        LinearLayout(this).apply {
            orientation = LinearLayout.HORIZONTAL
            setBackgroundColor(Color.WHITE)
            setPadding(dp(9), dp(8), dp(9), dp(8))
            elevation = dp(8).toFloat()
            listOf(
                Triple(R.drawable.nav_home, "Home", { showDashboard() }),
                Triple(R.drawable.nav_calendar, "Calendar", { showCalendar() }),
                Triple(R.drawable.nav_clients, "Clients", { openChild(Intent(this@MainActivity, ClientActivity::class.java)) }),
                Triple(R.drawable.nav_settings, "Settings", { showBusinessSettings() })
            ).forEach { (symbol, label, action) ->
                val selected = activeTab == label
                val item = LinearLayout(this@MainActivity).apply {
                    orientation = LinearLayout.VERTICAL
                    gravity = Gravity.CENTER
                    background = rounded(if (selected) mint else Color.WHITE, dp(15).toFloat())
                    setPadding(0, dp(6), 0, dp(6))
                    isClickable = true
                    isFocusable = true
                    contentDescription = label
                    setOnClickListener { action() }
                }
                item.addView(ImageView(this@MainActivity).apply {
                    setImageResource(symbol)
                    setColorFilter(if (selected) purple else muted)
                    contentDescription = null
                }, LinearLayout.LayoutParams(dp(25), dp(25)))
                item.addView(TextView(this@MainActivity).apply {
                    text = label
                    textSize = 12f
                    gravity = Gravity.CENTER
                    typeface = if (selected) Typeface.DEFAULT_BOLD else Typeface.DEFAULT
                    setTextColor(if (selected) BoustioDesign.deepTeal else muted)
                })
                BoustioDesign.navigationTab(item, selected)
                addView(item, LinearLayout.LayoutParams(0, -2, 1f))
            }
        }

    private fun sectionLabel(label: String) {
        container.addView(TextView(this).apply {
            text = label.uppercase(Locale.UK)
            if (android.os.Build.VERSION.SDK_INT >= 28) isAccessibilityHeading = true
            textSize = 13f
            typeface = Typeface.DEFAULT_BOLD
            setTextColor(muted)
        }, LinearLayout.LayoutParams(-1, -2).apply {
            topMargin = dp(26)
            bottomMargin = dp(10)
        })
    }

    private fun premiumCard(
        symbol: String, title: String, description: String, action: () -> Unit
    ) = premiumCard(symbol, title, description, "", action)

    private fun premiumCard(
        symbol: String, title: String, description: String, photo: String, action: () -> Unit
    ) {
        val card = LinearLayout(this).apply {
            orientation = LinearLayout.HORIZONTAL
            gravity = Gravity.CENTER_VERTICAL
            setPadding(dp(15), dp(16), dp(14), dp(16))
            background = rounded(Color.WHITE, dp(20).toFloat())
            elevation = dp(2).toFloat()
            isClickable = true
            isFocusable = true
            contentDescription = title
            tooltipText = description
            accessibilityDelegate = object : android.view.View.AccessibilityDelegate() {
                override fun onInitializeAccessibilityNodeInfo(host: android.view.View,
                    info: android.view.accessibility.AccessibilityNodeInfo) {
                    super.onInitializeAccessibilityNodeInfo(host, info)
                    info.hintText = description
                }
            }
            setOnClickListener { action() }
        }
        val tile = BoustioDesign.tileFor(title)
        val thumbnail = if (photo.isEmpty()) null else shopThumbnail(photo)
        if (thumbnail != null) card.addView(ImageView(this).apply {
            setImageBitmap(thumbnail)
            scaleType = ImageView.ScaleType.CENTER_CROP
            background = rounded(Color.WHITE, dp(14).toFloat())
            clipToOutline = true
        }, LinearLayout.LayoutParams(dp(72), dp(72)))
        else card.addView(FeatureIcon(this, tile).apply {
            background = rounded(tile.background, dp(14).toFloat())
        }, LinearLayout.LayoutParams(dp(54), dp(54)))
        val labels = LinearLayout(this).apply {
            orientation = LinearLayout.VERTICAL
            setPadding(dp(15), 0, dp(6), 0)
        }
        labels.addView(dashboardLabel(title, 16f, true))
        labels.addView(TextView(this).apply {
            text = description
            textSize = 14f
            setTextColor(muted)
        })
        card.addView(labels, LinearLayout.LayoutParams(0, -2, 1f))
        card.addView(TextView(this).apply {
            text = "›"
            textSize = 28f
            setTextColor(purple)
        })
        container.addView(card, LinearLayout.LayoutParams(-1, -2).apply {
            bottomMargin = dp(14)
        })
    }

    private fun businessProfile() {
        val key = "local_business_profile_v1"
        val original = prefs.getString(key, null)
        val saved = try { JSONObject(original ?: "{}") } catch (_: Exception) {
            message("Business profile could not be read. Existing data has not been changed.")
            return
        }
        val form = LinearLayout(this).apply { orientation = LinearLayout.VERTICAL; setPadding(dp(20), dp(12), dp(20), dp(12)) }
        val fields = linkedMapOf("name" to "Business name", "description" to "About your business", "phone" to "Business phone", "email" to "Business email", "address" to "Business address")
        val inputs = fields.mapValues { (field, label) ->
            form.addView(dashboardLabel(label, 14f, true))
            EditText(this).apply {
                hint = label
                setText(saved.optString(field))
                filters = arrayOf(android.text.InputFilter.LengthFilter(if (field == "description") 1000 else 250))
                form.addView(this)
            }
        }
        val paymentOptions = linkedMapOf(
            "later" to "Set up payments later",
            "existing" to "Keep my provider or card terminal",
            "stripe" to "Stripe",
            "square" to "Square",
            "sumup" to "SumUp",
            "paypal" to "PayPal",
            "worldpay" to "Worldpay",
            "other" to "Another external provider",
            "cash" to "Cash",
            "bank" to "Bank transfer"
        )
        val paymentChoice = android.widget.Spinner(this).apply {
            adapter = android.widget.ArrayAdapter(this@MainActivity, android.R.layout.simple_spinner_dropdown_item, paymentOptions.values.toList())
            setSelection(paymentOptions.keys.indexOf(saved.optString("paymentPreference")).coerceAtLeast(0))
            contentDescription = "Customer payment preference"
            minimumHeight = dp(48)
        }
        form.addView(dashboardLabel("Customer payments", 16f, true))
        form.addView(dashboardLabel("Your business. Your money. Your choice.", 14f))
        form.addView(paymentChoice)
        form.addView(dashboardLabel("Preference only. No provider is connected. External payments require manual recording. Stripe Connect is planned.", 13f))
        form.addView(dashboardLabel("Zero Boustio booking and shop commission. Provider fees may apply. Premium is separate at £24.99 monthly after a 30-day free trial.", 13f))
        form.addView(dashboardLabel("Saved on this TEST device only. Public publishing and registration are disabled.", 13f))
        val scroll = ScrollView(this).apply { addView(form) }
        val dialog = AlertDialog.Builder(this).setTitle("Business profile").setView(scroll)
            .setPositiveButton("Save", null).setNegativeButton("Cancel", null).create()
        dialog.show()
        dialog.getButton(AlertDialog.BUTTON_POSITIVE).setOnClickListener {
            val values = inputs.mapValues { it.value.text.toString().trim() }
            val error = BusinessProfileValidation.error(values)
            if (error != null) { message(error); return@setOnClickListener }
            if (prefs.getString(key, null) != original) { message("Profile changed. Reopen before saving."); return@setOnClickListener }
            val updated = JSONObject(saved.toString())
            updated.put("paymentPreference", paymentOptions.keys.elementAt(paymentChoice.selectedItemPosition.coerceAtLeast(0)))
            values.forEach { (field, value) -> updated.put(field, value) }
            if (prefs.edit().putString(key, updated.toString()).commit()) { dialog.dismiss(); message("Business profile saved locally.") }
            else message("Profile save failed. Please try again.")
        }
    }

    private fun showBusinessSettings() {
        activeScreen = "Settings"
        activePreview = ""
        activeTab = "Settings"
        screen("Business settings")
        container.addView(TextView(this).apply {
            text = "Make Boustio work beautifully for your business."
            textSize = 17f
            setTextColor(muted)
            setPadding(0, 0, 0, dp(20))
        })
        val introduction = LinearLayout(this).apply {
            orientation = LinearLayout.VERTICAL
            setPadding(dp(20), dp(20), dp(20), dp(20))
            background = rounded(Color.WHITE, dp(22).toFloat())
            elevation = dp(2).toFloat()
        }
        introduction.addView(TextView(this).apply {
            text = "YOUR BUSINESS • BOUSTIO"
            textSize = 12f
            typeface = Typeface.DEFAULT_BOLD
            setTextColor(purple)
        })
        introduction.addView(dashboardLabel("Everything in its place", 21f, true))
        introduction.addView(TextView(this).apply {
            text = "Manage your services, team, booking link and account from one place."
            textSize = 14f
            setTextColor(muted)
        })
        container.addView(introduction)
        sectionLabel("Business management")
        premiumCard("›", "Business profile", "Edit local business details") { businessProfile() }
        premiumCard("▦", "Business hub", "Organised business tools and previews") { showBusinessHub() }
        premiumCard("▤", "Services & Prices", "Manage your service catalogue") {
            openChild(Intent(this, ManagementActivity::class.java).putExtra("staff", false))
        }
        premiumCard("♟", "Staff & Working Hours", "Manage your team and availability") {
            openChild(Intent(this, ManagementActivity::class.java).putExtra("staff", true))
        }
        premiumCard("🔗", "My Boustio Booking Link", "Public booking profile • not connected") {
            message("Booking link is not connected in this test build.")
        }
        premiumCard("☏", "Customer Messages", "Private chat inbox • preview only") {
            showFeaturePreview("messages")
        }
        sectionLabel("Booking preferences")
        premiumCard("›", "Booking page & cancellation policy", "Edit private local drafts; not published") {
            showBookingPreferenceDraft()
        }
        premiumCard("›", "Notifications & reminders", "Fictional examples; delivery disabled") {
            showNotificationRehearsal()
        }
        sectionLabel("Account and tools")
        premiumCard("☁", "Cloud Account & Backup", "Cloud account, backup and restore") {
            openChild(Intent(this, CloudActivity::class.java))
        }
        premiumCard("▦", "Test Appointment Availability", "Check booking slots") {
            showCalendar()
        }
        sectionLabel("Appointments")
        premiumCard("▣", "All Appointments", "Browse and manage every booking") {
            showAppointments()
        }
        container.addView(dashboardLabel("BOUSTIO • A BOOKING PLATFORM WITH A DIFFERENCE", 10f))
    }

    private fun showBookingPreferenceDraft() {
        val form = LinearLayout(this).apply {
            orientation = LinearLayout.VERTICAL
            setPadding(dp(20), dp(8), dp(20), dp(8))
        }
        val welcome = EditText(this).apply {
            hint = "Booking page welcome message"
            filters = arrayOf(android.text.InputFilter.LengthFilter(300))
            setText(prefs.getString("local_booking_welcome_draft_v1", ""))
        }
        val policy = EditText(this).apply {
            hint = "Cancellation policy draft"
            filters = arrayOf(android.text.InputFilter.LengthFilter(1000))
            setText(prefs.getString("local_booking_policy_draft_v1", ""))
        }
        form.addView(welcome)
        form.addView(policy)
        val dialog = AlertDialog.Builder(this)
            .setTitle("Private booking page drafts")
            .setMessage("Saved on this device only. These drafts do not change booking availability, enforce policies or publish to customers.")
            .setView(form)
            .setNegativeButton("Cancel", null)
            .setPositiveButton("Save draft", null)
            .create()
        dialog.setOnShowListener {
            dialog.getButton(AlertDialog.BUTTON_POSITIVE).setOnClickListener {
                val welcomeText = welcome.text.toString().trim()
                val policyText = policy.text.toString().trim()
                if (welcomeText.length > 300 || policyText.length > 1000) {
                    message("Draft exceeds the allowed length.")
                } else if (prefs.edit().putString("local_booking_welcome_draft_v1", welcomeText)
                        .putString("local_booking_policy_draft_v1", policyText).commit()) {
                    dialog.dismiss()
                    message("Private drafts saved.")
                } else {
                    message("Unable to save drafts. Please retry.")
                }
            }
        }
        dialog.show()
    }

    private fun text(
        value: String,
        size: Float = 16f
    ) {
        container.addView(TextView(this).apply {
            text = value
            textSize = size
            setTextColor(dark)
            setPadding(8, 12, 8, 12)
        })
    }

    private fun rounded(fill: Int, radius: Float = 22f): GradientDrawable =
        GradientDrawable().apply {
            setColor(fill)
            cornerRadius = radius
        }

    private fun button(label: String, action: () -> Unit) {
        val b = Button(this).apply {
            text = label
            BoustioDesign.primaryButton(this)
            setOnClickListener { action() }
        }
        container.addView(b, LinearLayout.LayoutParams(
            ViewGroup.LayoutParams.MATCH_PARENT,
            ViewGroup.LayoutParams.WRAP_CONTENT
        ).apply { bottomMargin = 14 })
    }

    private fun dashboardLabel(value: String, size: Float = 15f, strong: Boolean = false) =
        TextView(this).apply {
            text = value
            textSize = size
            setTextColor(dark)
            if (strong) typeface = Typeface.DEFAULT_BOLD
            setPadding(8, 5, 8, 5)
        }

    private fun dashboardStat(label: String, count: Int): LinearLayout =
        LinearLayout(this).apply {
            orientation = LinearLayout.VERTICAL
            background = rounded(Color.WHITE)
            setPadding(18, 18, 18, 18)
            elevation = 2f
            addView(dashboardLabel(count.toString(), 27f, true))
            addView(dashboardLabel(label, 12f))
        }

    private fun homeAction(label: String, detail: String, action: () -> Unit) {
        premiumCard("›", label, detail, action)
    }

    private fun showDashboard() {
        activeScreen = "Home"
        activePreview = ""
        activeTab = "Home"
        screen("Good to see you")
        container.addView(TextView(this).apply {
            text = "Here's what's happening with your business today."
            textSize = 16f
            setTextColor(muted)
            setPadding(0, 0, 0, dp(18))
        })

        val summary = LinearLayout(this).apply {
            orientation = LinearLayout.VERTICAL
            background = rounded(Color.WHITE, dp(22).toFloat())
            elevation = dp(2).toFloat()
            setPadding(dp(18), dp(18), dp(18), dp(18))
        }
        summary.addView(TextView(this).apply {
            text = "YOUR BUSINESS • TODAY"
            textSize = 12f
            typeface = Typeface.DEFAULT_BOLD
            setTextColor(purple)
        })
        summary.addView(dashboardLabel("Your business at a glance", 21f, true))
        val stats = LinearLayout(this).apply {
            orientation = LinearLayout.HORIZONTAL
            weightSum = 3f
        }
        val dashboardDate = today()
        val upcomingBookings = bookings.filter { it.date >= dashboardDate }
        listOf(
            dashboardStat("Today", upcomingBookings.count { it.date == dashboardDate }),
            dashboardStat("Upcoming", upcomingBookings.size),
            dashboardStat("Total bookings", bookings.size)
        ).forEach { stat ->
            stats.addView(stat, LinearLayout.LayoutParams(0, ViewGroup.LayoutParams.MATCH_PARENT, 1f).apply {
                marginEnd = dp(4)
            })
        }
        summary.addView(stats)
        container.addView(summary)

        sectionLabel("Quick actions")
        homeAction("New appointment", "Add a booking to your calendar") { bookingDialog() }
        homeAction("Appointment calendar", "View your diary and available dates") { showCalendar() }
        homeAction("Clients", "View your customer records") { showClients() }

        sectionLabel("Upcoming appointments")
        val upcoming = upcomingBookings
            .sortedWith(compareBy<Booking> { it.date }.thenBy { it.time })
            .take(3)
        if (upcoming.isEmpty()) {
            val empty = LinearLayout(this).apply {
                orientation = LinearLayout.VERTICAL
                background = rounded(Color.WHITE, dp(20).toFloat())
                elevation = dp(2).toFloat()
                setPadding(dp(20), dp(20), dp(20), dp(20))
            }
            empty.addView(dashboardLabel("No upcoming appointments", 17f, true))
            empty.addView(TextView(this).apply {
                text = "Your next bookings will appear here."
                textSize = 14f
                setTextColor(muted)
            })
            container.addView(empty, LinearLayout.LayoutParams(-1, -2).apply {
                bottomMargin = dp(14)
            })
        } else {
            upcoming.forEach { bookingCard(it) }
        }
        homeAction("View all appointments", "Browse and manage every booking") {
            showAppointments()
        }

        sectionLabel("Team and services")
        homeAction("Services & Prices", "Manage your local service catalogue") {
            openChild(Intent(this, ManagementActivity::class.java).putExtra("staff", false))
        }
        homeAction("Staff & Working Hours", "Manage local staff and availability") {
            openChild(Intent(this, ManagementActivity::class.java).putExtra("staff", true))
        }
        homeAction("Employee access plans", "Preview proposed staff roles; no live permissions") {
            showFeaturePreview("team")
        }
        homeAction("Staff portfolios & salon gallery", "Manage private photo drafts") {
            showFeaturePreview("portfolio")
        }
        sectionLabel("Customer communication")
        homeAction("Customer messaging", "Private chat, photo and voice-note rehearsal") {
            showFeaturePreview("messages")
        }
        homeAction("Notifications & reminders", "Preview booking and cancellation notices; delivery disabled") {
            showNotificationRehearsal()
        }
        sectionLabel("Manage your business")
        homeAction("Business hub", "Explore all business tools and feature previews") { showBusinessHub() }
        homeAction("Business settings", "Services, staff, booking link and account") {
            showBusinessSettings()
        }
        container.addView(dashboardLabel("BOUSTIO • ISOLATED TEST PREVIEW", 10f),
            LinearLayout.LayoutParams(-1, -2).apply { topMargin = dp(14) })
    }

    private fun showNotificationRehearsal() {
        AlertDialog.Builder(this)
            .setTitle("Notifications & reminders")
            .setMessage("ISOLATED PREVIEW — delivery disabled\n\nBooking confirmation: Your appointment is confirmed.\n\nReminder: Your appointment is tomorrow.\n\nCancellation: Your appointment has been cancelled. Please contact the business to rearrange.\n\nEmail, WhatsApp and push delivery are disabled. These are fictional examples, not queued notifications. No customer information is used.")
            .setPositiveButton("Close", null)
            .show()
    }

    private var mediaPreviewResult: ((android.net.Uri, Int) -> Unit)? = null

    private var pendingReportStart: String? = null
    private var pendingReportPeriod = -1
    private val practiceCsvRequest = 7191

    private fun exportPracticeReport(period: Int) {
        if (packageName != "com.salonbook.pro.isolated") return
        val range = DiaryReporting.window(today(), period) ?: return
        val csv = runCatching {
            PracticeLedger.dailyCsv(PracticeLedger(noBackupFilesDir).read() + shopReceipts(), range)
        }.getOrElse { message("Cannot read practice payments"); return }
        if (csv == null) {
            message("No practice receipts or refunds in this period")
            return
        }
        AlertDialog.Builder(this).setTitle("Export practice totals?")
            .setMessage("${range.label()}\n\nIncludes days with payments or refunds. No staff or customer details. The CSV is unencrypted and will remain outside the app. Choose a private local folder.")
            .setNegativeButton("Cancel", null)
            .setPositiveButton("Choose folder") { _, _ ->
                pendingReportStart = range.start.toString()
                pendingReportPeriod = period
                try {
                    startActivityForResult(Intent(Intent.ACTION_CREATE_DOCUMENT).apply {
                        addCategory(Intent.CATEGORY_OPENABLE)
                        type = "text/csv"
                        putExtra(Intent.EXTRA_LOCAL_ONLY, true)
                        putExtra(Intent.EXTRA_TITLE, "Boustio-practice-${range.start}-to-${range.endExclusive.minusDays(1)}.csv")
                    }, practiceCsvRequest)
                } catch (_: android.content.ActivityNotFoundException) {
                    pendingReportStart = null
                    message("No file picker available")
                }
            }.show()
    }

    private fun finishPracticeExport(resultCode: Int, uri: android.net.Uri?) {
        val start = pendingReportStart
        val period = pendingReportPeriod
        pendingReportStart = null
        pendingReportPeriod = -1
        if (packageName != "com.salonbook.pro.isolated" || resultCode != RESULT_OK) return
        if (start == null || uri == null || uri.scheme != "content") {
            message("Export cancelled. Choose a local file and try again.")
            return
        }
        kotlin.concurrent.thread(name = "practice-csv") {
            val saved = runCatching {
                val range = requireNotNull(DiaryReporting.window(start, period))
                val csv = requireNotNull(PracticeLedger.dailyCsv(PracticeLedger(noBackupFilesDir).read() + shopReceipts(), range))
                requireNotNull(contentResolver.openOutputStream(uri, "wt")).use {
                    it.write(csv.toByteArray(Charsets.UTF_8))
                }
            }.isSuccess
            runOnUiThread {
                if (!isDestroyed) message(if (saved) "Practice CSV saved" else "Export failed. Check the destination for an incomplete file.")
            }
        }
    }

    private fun shopReceipts() = PracticeShop(noBackupFilesDir).read().receipts()

    private fun chooseShopExport(report: ShopReports.Report) {
        if (packageName != "com.salonbook.pro.isolated") return
        AlertDialog.Builder(this).setTitle("Export ${report.title.lowercase(Locale.UK)}?")
            .setMessage("Practice data only. CSV files can include product or supplier names and costs. Contact details are excluded. Choose a private local folder as the file is unencrypted.")
            .setNegativeButton("Cancel", null).setPositiveButton("Choose location") { _, _ ->
                try {
                    startActivityForResult(Intent(Intent.ACTION_CREATE_DOCUMENT).apply {
                        addCategory(Intent.CATEGORY_OPENABLE)
                        type = "text/csv"
                        putExtra(Intent.EXTRA_LOCAL_ONLY, true)
                        putExtra(Intent.EXTRA_TITLE, "Boustio-practice-${report.name.lowercase(Locale.UK)}-${today()}.csv")
                    }, report.request)
                } catch (_: android.content.ActivityNotFoundException) { message("No file picker available") }
            }.show()
    }

    private fun showExpenses(month: java.time.YearMonth = java.time.YearMonth.now()) {
        if (packageName != "com.salonbook.pro.isolated") return
        val shop = PracticeShop(noBackupFilesDir)
        val state = runCatching { shop.read() }.getOrElse {
            message("Cannot read practice expenses. Changes are blocked.")
            return
        }
        val today = java.time.LocalDate.now()
        val rows = state.expenses.filter { it.due(month) != null }.sortedBy { it.due(month) }
        val unpaid = rows.filter { month !in it.paid }.sumOf { it.amount }
        val paid = state.expenses.sumOf { item ->
            item.amount.multiply(item.paid.values.count { java.time.YearMonth.from(it) == month }.toBigDecimal())
        }
        val panel = LinearLayout(this).apply { orientation = LinearLayout.VERTICAL }
        val navigation = LinearLayout(this)
        panel.addView(navigation)
        panel.addView(TextView(this).apply {
            text = "Paid in month £${paid.setScale(2).toPlainString()}\nUnpaid due this month £${unpaid.setScale(2).toPlainString()}\n" +
                if (rows.isEmpty()) "No expenses scheduled." else "Tap a scheduled expense to review it."
            setTextColor(BoustioDesign.deepTeal)
            setPadding(dp(18), dp(8), dp(18), dp(8))
        })
        val list = ListView(this)
        list.adapter = ArrayAdapter(this, android.R.layout.simple_list_item_1, rows.map { item ->
            val status = item.paid[month]?.let { "Paid $it" } ?: "Due ${item.due(month)}"
            "${item.label} • £${item.amount.toPlainString()}\n${item.category.label} • $status" +
                if (item.monthly) " • Monthly" else ""
        })
        panel.addView(list, LinearLayout.LayoutParams(-1, -2))
        val builder = AlertDialog.Builder(this).setTitle("Practice expenses • $month").setView(panel)
            .setPositiveButton("Add", null).setNegativeButton("Close", null)
        if (state.expenses.any { it.paid.isNotEmpty() })
            builder.setNeutralButton("Paid CSV") { _, _ -> chooseShopExport(ShopReports.Report.EXPENSES) }
        val dialog = builder.show()
        fun reopen(target: java.time.YearMonth) { dialog.dismiss(); showExpenses(target) }
        for (step in listOf(-1L, 1L)) navigation.addView(Button(this).apply {
            text = if (step < 0) "Previous" else "Next"
            setOnClickListener { reopen(month.plusMonths(step)) }
        }, LinearLayout.LayoutParams(0, -2, 1f))
        fun dateField(date: java.time.LocalDate) = EditText(this).apply {
            setSingleLine()
            hint = "YYYY-MM-DD"
            setText(date.toString())
        }
        dialog.getButton(AlertDialog.BUTTON_POSITIVE).setOnClickListener {
            val form = LinearLayout(this).apply {
                orientation = LinearLayout.VERTICAL
                setPadding(dp(18), dp(8), dp(18), dp(8))
            }
            val title = EditText(this).apply { hint = "Expense name"; setSingleLine() }
            val categories = PracticeShop.Category.values()
            val category = Spinner(this).apply {
                adapter = ArrayAdapter(this@MainActivity, android.R.layout.simple_spinner_dropdown_item, categories.map { it.label })
            }
            val amount = EditText(this).apply {
                hint = "Amount (£)"
                inputType = android.text.InputType.TYPE_CLASS_NUMBER or android.text.InputType.TYPE_NUMBER_FLAG_DECIMAL
            }
            val start = dateField(if (month == java.time.YearMonth.from(today)) today else month.atDay(1))
            val monthly = CheckBox(this).apply { text = "Repeat monthly" }
            form.addView(TextView(this).apply { text = "Schedule practice overheads only. Exclude stock purchases and any payments already recorded under supplier invoices." })
            form.addView(title)
            form.addView(category)
            form.addView(amount)
            form.addView(TextView(this).apply { text = "First due date (YYYY-MM-DD)" })
            form.addView(start)
            form.addView(monthly)
            val editor = AlertDialog.Builder(this).setTitle("Schedule expense")
                .setView(ScrollView(this).apply { addView(form) }).setNegativeButton("Cancel", null)
                .setPositiveButton("Schedule", null).show()
            editor.getButton(AlertDialog.BUTTON_POSITIVE).setOnClickListener {
                val label = title.text.toString().trim()
                val date = runCatching { java.time.LocalDate.parse(start.text.toString().trim()) }.getOrNull()
                val value = DiaryReporting.tillAmount(amount.text.toString())
                when {
                    label.isBlank() || label.length > 80 -> title.error = "Enter up to 80 characters"
                    value == null || value.signum() <= 0 -> amount.error = "Enter a positive amount"
                    date == null || date.year !in 1900..9999 -> start.error = "Enter a valid YYYY-MM-DD date"
                    else -> runCatching {
                        shop.addExpense(PracticeShop.Expense(UUID.randomUUID().toString(), label,
                            categories[category.selectedItemPosition], date, value, monthly.isChecked))
                    }.onSuccess { editor.dismiss(); reopen(java.time.YearMonth.from(date)) }
                        .onFailure { message("Could not save expense") }
                }
            }
        }
        list.setOnItemClickListener { _, _, index, _ ->
            val item = rows[index]
            val whenPaid = dateField(today)
            val detail = AlertDialog.Builder(this).setTitle(item.label).setNegativeButton("Close", null)
            val info = "£${item.amount.toPlainString()} due ${item.due(month)}"
            if (month in item.paid) detail.setMessage("$info\nPaid ${item.paid[month]}")
            else {
                detail.setMessage("$info\nEnter payment date (YYYY-MM-DD). No money moves.")
                    .setView(whenPaid).setPositiveButton("Mark paid", null)
                if (item.paid.keys.none { it >= month }) detail.setNeutralButton("Stop") { _, _ ->
                    AlertDialog.Builder(this).setTitle("Stop from $month?")
                        .setMessage("Remove this and later scheduled amounts. Earlier records stay unchanged.")
                        .setNegativeButton("Back", null).setPositiveButton("Stop") { _, _ ->
                            runCatching { shop.stopExpense(item, month) }.onFailure { message("Could not stop expense") }
                            reopen(month)
                        }.show()
                }
            }
            val entry = detail.show()
            if (month !in item.paid) entry.getButton(AlertDialog.BUTTON_POSITIVE).setOnClickListener {
                val date = runCatching { java.time.LocalDate.parse(whenPaid.text.toString().trim()) }.getOrNull()
                if (date == null || date > today || date.year < 1900) whenPaid.error = "Enter a valid date up to today"
                else {
                    runCatching { shop.payExpense(item, month, date) }.onFailure { message("Could not record payment") }
                    entry.dismiss()
                    reopen(month)
                }
            }
        }
    }

    private val statementRequest = 7204
    private var pendingStatement: String? = null

    private val accountantRequest = 7203
    private var pendingAccountant: Array<String>? = null

    private fun accountantData(start: java.time.LocalDate, end: java.time.LocalDate): ShopReports.AccountantPack? {
        require(packageName == "com.salonbook.pro.isolated")
        val shop = PracticeShop(noBackupFilesDir).read()
        return ShopReports(shop).accountantPack(PracticeLedger(noBackupFilesDir).read(), start, end)
    }

    private fun showAccountantExport() {
        if (packageName != "com.salonbook.pro.isolated") return
        val today = java.time.LocalDate.now()
        val form = LinearLayout(this).apply {
            orientation = LinearLayout.VERTICAL
            setPadding(dp(20), dp(12), dp(20), dp(12))
        }
        fun dateButton(title: String, initial: java.time.LocalDate): Button {
            val button = Button(this)
            fun setDate(day: java.time.LocalDate) {
                button.tag = day
                button.text = "$title • $day"
                button.setTextColor(BoustioDesign.deepTeal)
            }
            setDate(initial)
            button.setOnClickListener {
                val value = button.tag as java.time.LocalDate
                android.app.DatePickerDialog(this, { _, year, month, day ->
                    setDate(java.time.LocalDate.of(year, month + 1, day))
                }, value.year, value.monthValue - 1, value.dayOfMonth).apply {
                    datePicker.maxDate = System.currentTimeMillis()
                }.show()
            }
            form.addView(button)
            return button
        }
        val from = dateButton("From", today.withDayOfMonth(1))
        val through = dateButton("Through", today)
        form.addView(TextView(this).apply { text = "Includes both dates. Only recorded practice activity is included." })
        val dialog = AlertDialog.Builder(this).setTitle("Custom financial report")
            .setView(form).setNegativeButton("Cancel", null).setPositiveButton("Preview", null).show()
        val next = dialog.getButton(AlertDialog.BUTTON_POSITIVE)
        next.setOnClickListener {
            val start = from.tag as java.time.LocalDate
            val end = through.tag as java.time.LocalDate
            if (start > end) {
                message("Choose an end date on or after the start date.")
                return@setOnClickListener
            }
            next.isEnabled = false
            from.isEnabled = false
            through.isEnabled = false
            kotlin.concurrent.thread(name = "accountant-preview") {
                val result = runCatching { accountantData(start, end)?.let { it to it.fingerprint() } }
                runOnUiThread {
                    if (!dialog.isShowing || isFinishing || isDestroyed) return@runOnUiThread
                    next.isEnabled = true
                    from.isEnabled = true
                    through.isEnabled = true
                    val snapshot = result.getOrNull()
                    if (snapshot == null) {
                        message(if (result.isFailure) "Cannot read practice records." else "No recorded activity for these dates.")
                        return@runOnUiThread
                    }
                    val (pack, hash) = snapshot
                    val a = pack.totals
                    fun money(value: java.math.BigDecimal?) = if (value == null) "Unknown"
                        else (if (value.signum() < 0) "−£" else "£") + value.abs().setScale(2).toPlainString()
                    val details = listOf(
                        a.range.label(), "Net appointments ${money(a.appointments)}", "Net retail ${money(a.retail)}",
                        "Refunds already deducted ${money(a.refunds)}", "Net receipts ${money(a.netReceipts)}",
                        "Supplier payments ${money(a.supplierPaid)}", "Paid overheads ${money(a.overheads)}",
                        "Recorded cash flow ${money(a.cashFlow)}", "Operating estimate ${money(a.operatingEstimate)}",
                        "", "ZIP contents", pack.files.keys.joinToString(", "), "",
                        "Practice figures only. No tax calculation. The ZIP is unencrypted. Save it in a private local folder."
                    ).joinToString("\n")
                    AlertDialog.Builder(this).setTitle("Accountant export").setMessage(details)
                        .setNegativeButton("Edit dates", null).setPositiveButton("Save ZIP") { _, _ ->
                            pendingAccountant = arrayOf(start.toString(), end.toString(), hash)
                            try {
                                startActivityForResult(Intent(Intent.ACTION_CREATE_DOCUMENT).apply {
                                    addCategory(Intent.CATEGORY_OPENABLE)
                                    type = "application/zip"
                                    putExtra(Intent.EXTRA_LOCAL_ONLY, true)
                                    putExtra(Intent.EXTRA_TITLE, "Boustio-practice-$start-to-$end.zip")
                                }, accountantRequest)
                                dialog.dismiss()
                            } catch (_: android.content.ActivityNotFoundException) {
                                pendingAccountant = null
                                message("No file picker available")
                            }
                        }.show()
                }
            }
        }
    }

    private fun finishAccountantExport(resultCode: Int, uri: android.net.Uri?) {
        val request = pendingAccountant
        pendingAccountant = null
        if (packageName != "com.salonbook.pro.isolated" || resultCode != RESULT_OK) return
        if (request == null || request.size != 3 || uri == null || uri.scheme != "content") {
            message("Export cancelled. Preview the report again.")
            return
        }
        kotlin.concurrent.thread(name = "accountant-zip") {
            val status = runCatching {
                val pack = accountantData(java.time.LocalDate.parse(request[0]), java.time.LocalDate.parse(request[1]))
                if (pack == null || pack.fingerprint() != request[2]) "Records changed. Preview again before exporting."
                else {
                    pack.writeZip(requireNotNull(contentResolver.openOutputStream(uri, "wt")))
                    "Practice ZIP saved"
                }
            }.getOrDefault("Export failed. Check the destination for an incomplete file.")
            runOnUiThread { if (!isDestroyed) message(status) }
        }
    }

    private fun showFinancialOverview() {
        if (packageName != "com.salonbook.pro.isolated") return
        val today = java.time.LocalDate.now()
        fun gbp(value: java.math.BigDecimal?) = if (value == null) "Unknown"
            else (if (value.signum() < 0) "−£" else "£") + value.abs().setScale(2).toPlainString()
        kotlin.concurrent.thread(name = "practice-trends") {
            val reports = runCatching { ShopReports(PracticeShop(noBackupFilesDir).read()) }.getOrNull()
            val reminders = reports?.reminders(today)
            val figures = runCatching {
                val shop = requireNotNull(reports)
                val appointments = PracticeLedger(noBackupFilesDir).read()
                shop.trends(appointments, today) to shop.taxYears(appointments, today)
            }.getOrNull()
            runOnUiThread {
                if (isFinishing || isDestroyed) return@runOnUiThread
                if (reminders == null) {
                    message("Unable to read practice records.")
                    return@runOnUiThread
                }
                val overdue = reminders.filter { it.due < today }.sumOf { it.amount }
                val upcoming = reminders.filter { it.due >= today }.sumOf { it.amount }
                val form = LinearLayout(this).apply {
                    orientation = LinearLayout.VERTICAL
                    setPadding(dp(18), dp(10), dp(18), dp(12))
                }
                fun line(value: String, bold: Boolean = false) {
                    form.addView(TextView(this).apply {
                        text = value
                        textSize = if (bold) 17f else 15f
                        setTextColor(if (bold) BoustioDesign.deepTeal else BoustioDesign.ink)
                        if (bold) setTypeface(typeface, android.graphics.Typeface.BOLD)
                        setPadding(0, dp(if (bold) 12 else 4), 0, dp(3))
                    })
                }
                line("Practice payment reminders", true)
                line("Overdue ${gbp(overdue)} • Today through ${today.plusDays(14)}: ${gbp(upcoming)}")
                if (reminders.isEmpty()) line("No outstanding payments due in this window.")
                else form.addView(Button(this).apply {
                    text = "View payments (${reminders.size})"
                    setOnClickListener {
                        val labels = reminders.map {
                            val tag = when {
                                it.due < today -> "Overdue"
                                it.due == today -> "Due today"
                                else -> "Upcoming"
                            }
                            "$tag • ${it.due} • ${gbp(it.amount)}\n${it.description}"
                        }
                        AlertDialog.Builder(this@MainActivity).setTitle("Expenses and supplier balances")
                            .setItems(labels.toTypedArray(), null).setPositiveButton("Close", null).show()
                    }
                })
                if (figures == null) line("Receipt data unavailable. Check the practice ledger.")
                else {
                    val (months, years) = figures
                    line("Recorded cash flow", true)
                    line("Net receipts less supplier payments and paid overheads. Bars extend left for outflows and right for inflows. The current month runs through today.")
                    val peak = months.maxOf { it.cashFlow.abs().toDouble() }.coerceAtLeast(0.01)
                    val format = java.time.format.DateTimeFormatter.ofPattern("MMM yyyy", Locale.UK)
                    months.forEach { month ->
                        val label = month.range.start.format(format)
                        if (month.entries == 0) line("$label • No entries")
                        else {
                            line("$label • ${gbp(month.cashFlow)}", true)
                            val ratio = (month.cashFlow.toDouble() / peak).toFloat()
                            form.addView(object : android.view.View(this@MainActivity) {
                                private val brush = android.graphics.Paint(android.graphics.Paint.ANTI_ALIAS_FLAG)
                                override fun onDraw(canvas: android.graphics.Canvas) {
                                    val centre = width / 2f
                                    val end = centre + centre * ratio
                                    brush.color = android.graphics.Color.rgb(229, 242, 240)
                                    canvas.drawRect(0f, 0f, width.toFloat(), height.toFloat(), brush)
                                    brush.color = if (ratio < 0) android.graphics.Color.rgb(159, 68, 38) else BoustioDesign.teal
                                    canvas.drawRect(minOf(centre, end), 0f, maxOf(centre, end), height.toFloat(), brush)
                                    brush.color = BoustioDesign.ink
                                    canvas.drawRect(centre - 1f, 0f, centre + 1f, height.toFloat(), brush)
                                }
                            }, LinearLayout.LayoutParams(-1, dp(14)))
                            line("Net receipts ${gbp(month.netReceipts)} • Paid out ${gbp(month.supplierPaid + month.overheads)}")
                        }
                    }
                    line("UK personal tax years", true)
                    line("6 April to 5 April. Current year through today. Practice figures exclude tax calculations and unrecorded costs.")
                    years.forEach { year ->
                        line(year.range.label(), true)
                        if (year.entries == 0) line("No recorded activity")
                        else {
                            line("Net receipts ${gbp(year.netReceipts)} • Supplier payments ${gbp(year.supplierPaid)}")
                            line("Paid overheads ${gbp(year.overheads)} • Cash flow ${gbp(year.cashFlow)}")
                            line("Operating estimate ${gbp(year.operatingEstimate)}")
                        }
                    }
                    if (years.any { it.entries > 0 }) form.addView(Button(this).apply {
                        text = "Export UK tax years CSV"
                        setOnClickListener { chooseShopExport(ShopReports.Report.UK_TAX) }
                    })
                }
                AlertDialog.Builder(this).setTitle("Trends & payments")
                    .setView(ScrollView(this).apply { addView(form) }).setNegativeButton("Close", null).show()
            }
        }
    }

    private fun showBusinessPerformance() {
        if (packageName != "com.salonbook.pro.isolated") return
        val date = java.time.LocalDate.now()
        kotlin.concurrent.thread(name = "business-performance") {
            val snapshot = runCatching {
                val state = PracticeShop(noBackupFilesDir).read()
                val reports = ShopReports(state)
                val services = PracticeLedger(noBackupFilesDir).read()
                Triple(state, reports.comparison(services, date),
                    reports.csv(ShopReports.Report.SUMMARY, date, services) != null)
            }.getOrNull()
            runOnUiThread {
                if (isFinishing || isDestroyed) return@runOnUiThread
                if (snapshot == null) {
                    message("Cannot read practice records. Dashboard unavailable.")
                    return@runOnUiThread
                }
                val (state, periods, canExport) = snapshot
                val (current, previous) = periods
                val panel = LinearLayout(this).apply {
                    orientation = LinearLayout.VERTICAL
                    setPadding(dp(20), dp(12), dp(20), dp(16))
                }
                fun money(value: java.math.BigDecimal?) = if (value == null) "Unknown"
                    else (if (value.signum() < 0) "−£" else "£") + value.abs().setScale(2).toPlainString()
                fun line(value: String, emphasis: Boolean = false) {
                    panel.addView(TextView(this).apply {
                        text = value
                        textSize = if (emphasis) 18f else 15f
                        setTextColor(if (emphasis) BoustioDesign.deepTeal else BoustioDesign.ink)
                        if (emphasis) setTypeface(typeface, android.graphics.Typeface.BOLD)
                        setPadding(0, dp(if (emphasis) 12 else 4), 0, dp(3))
                    })
                }
                line("Practice records only. Cash flow deducts supplier payments and paid overheads. The operating estimate uses net appointment receipts plus retail gross profit less paid overheads. It excludes taxes and unrecorded costs.")
                fun period(a: ShopReports.ActivityTotals) {
                    line(a.range.label(), true)
                    if (a.entries == 0) { line("No recorded activity"); return }
                    line("Cash ${money(a.cash)} • Card ${money(a.card)}")
                    line("Refunds ${money(a.refunds)}")
                    line("Net appointments ${money(a.appointments)} • Net retail ${money(a.retail)}")
                    line("Net receipts ${money(a.netReceipts)}")
                    line("Supplier payments ${money(a.supplierPaid)}")
                    line("Paid overheads ${money(a.overheads)}")
                    line("Recorded cash flow ${money(a.cashFlow)}", true)
                    line("Operating estimate ${money(a.operatingEstimate)}")
                    line("Retail gross profit ${money(a.retailProfit)}")
                }
                period(current)
                period(previous)
                if (current.entries > 0 && previous.entries > 0) {
                    line("Change from previous period", true)
                    fun delta(n: java.math.BigDecimal) = (if (n.signum() > 0) "+" else "") + money(n)
                    line("Net receipts ${delta(current.netReceipts - previous.netReceipts)}")
                    line("Supplier payments ${delta(current.supplierPaid - previous.supplierPaid)}")
                    line("Paid overheads ${delta(current.overheads - previous.overheads)}")
                    line("Recorded cash flow ${delta(current.cashFlow - previous.cashFlow)}")
                }
                line("Open supplier balances today", true)
                line("Outstanding ${money(state.invoices.sumOf { it.balance })} • Overdue ${money(state.invoices.filter { it.due < date }.sumOf { it.balance })}")
                line("The summary covers 11 complete months and this month through today.")
                val builder = AlertDialog.Builder(this).setTitle("Business performance")
                    .setView(ScrollView(this).apply { addView(panel) }).setNegativeButton("Close", null)
                if (canExport) builder.setPositiveButton("Summary CSV") { _, _ -> chooseShopExport(ShopReports.Report.SUMMARY) }
                if (state.invoices.any { it.payments.isNotEmpty() })
                    builder.setNeutralButton("Payments CSV") { _, _ -> chooseShopExport(ShopReports.Report.PAYMENTS) }
                builder.show()
            }
        }
    }

    private fun showShopReconciliation() {
        if (packageName != "com.salonbook.pro.isolated") return
        val today = java.time.LocalDate.now()
        kotlin.concurrent.thread(name = "shop-reconciliation") {
            val data = runCatching {
                val state = PracticeShop(noBackupFilesDir).read()
                state.products.associate { it.id to it.name } to ShopReports(state).reconcileShop(today)
            }.getOrNull()
            runOnUiThread {
                if (isFinishing || isDestroyed) return@runOnUiThread
                if (data == null) { message("Unable to reconcile Shop records. No data changed."); return@runOnUiThread }
                val (names, result) = data
                fun money(amount: java.math.BigDecimal?) = amount?.let { "£" + it.setScale(2).toPlainString() } ?: "Unavailable"
                val list = ListView(this)
                list.addHeaderView(TextView(this).apply {
                    setTextColor(BoustioDesign.deepTeal)
                    setPadding(dp(18), dp(12), dp(18), dp(12))
                    textSize = 16f
                    text = buildString {
                        append("Month to date • $today")
                        append("\nNet Shop receipts " + money(result.receiptNet))
                        append("\nNet sales after returns " + money(result.profit.netSales))
                        append(if (result.salesAgree) "\nSales and receipts agree" else "\nReview sales and receipts")
                        append("\nCost of sales " + money(result.profit.costOfSales))
                        append("\nGross profit " + money(result.profit.gross))
                        if (result.profit.missingLines > 0) append("\nMissing costs on ${result.profit.missingLines} lines")
                        append("\n\nSupplier payments this month " + money(result.supplierPaid))
                        append("\nOutstanding across issued invoices " + money(result.payable))
                        append("\nSupplier payments affect cash flow. Gross profit uses costs recorded at sale.")
                        append("\n\nAll recorded sales and restocks")
                        append("\nMovement discrepancies • ${result.differences.size}")
                        append("\nProducts without opening history • ${result.missingOpening}")
                        append("\nReview missing or mismatched records against physical stock. This check makes no adjustments.")
                    }
                }, null, false)
                list.adapter = ArrayAdapter(this, android.R.layout.simple_list_item_1, result.differences.map {
                    "${names[it.key.product]} • ${it.key.reason.label} • ${it.key.day}\nOrder …${it.key.order.takeLast(8)} • Expected ${it.expected} units • Logged ${it.recorded}"
                })
                AlertDialog.Builder(this).setTitle("Practice Shop reconciliation").setView(list)
                    .setPositiveButton("Close", null).show()
            }
        }
    }

    private fun showShopReports() {
        if (packageName != "com.salonbook.pro.isolated") return
        val state = runCatching { PracticeShop(noBackupFilesDir).read() }.getOrElse {
            message("Cannot read shop records.")
            return
        }
        val reports = ShopReports(state)
        val months = reports.monthly()
        val options = ShopReports.Report.values()
        fun export(report: ShopReports.Report) {
            val available = when (report) {
                ShopReports.Report.STOCK, ShopReports.Report.PERFORMANCE -> state.products.isNotEmpty()
                ShopReports.Report.PAYMENTS -> state.invoices.any { it.payments.isNotEmpty() }
                ShopReports.Report.EXPENSES -> state.expenses.any { it.paid.isNotEmpty() }
                ShopReports.Report.ANNUAL, ShopReports.Report.UK_TAX -> {
                    val available = runCatching {
                        reports.csv(report, appointments = PracticeLedger(noBackupFilesDir).read()) != null
                    }.getOrElse { message("Cannot read practice receipts"); return }
                    available
                }
                ShopReports.Report.SUMMARY -> {
                    showBusinessPerformance()
                    return
                }
                ShopReports.Report.INVOICES -> state.invoices.isNotEmpty()
                ShopReports.Report.SUPPLIERS -> state.suppliers.isNotEmpty()
                ShopReports.Report.ORDERS -> state.orders.isNotEmpty()
                ShopReports.Report.RETAIL -> reports.csv(report) != null
                ShopReports.Report.MONTHS -> months.isNotEmpty()
            }
            if (!available) { message("No records for this report"); return }
            chooseShopExport(report)
        }
        val summary = buildString {
            append("Practice estimates use the unit cost saved at order time and the month each delivery arrived. See Supplier invoices for separately recorded practice payments.")
            if (months.isEmpty()) append("\n\nNo purchase order deliveries recorded.")
            val format = java.time.format.DateTimeFormatter.ofPattern("MMMM yyyy", Locale.UK)
            months.forEach { month ->
                append("\n\n${month.month.format(format)} • ${month.units} units")
                if (month.missing > 0) {
                    append("\nKnown subtotal £${month.knownCost.toPlainString()} • ${month.missing} units missing cost")
                } else append("\nEstimated cost £${month.knownCost.toPlainString()}")
            }
        }
        fun performance(review: Boolean) {
            val end = java.time.LocalDate.now()
            val start = end.minusDays(29)
            val rows = reports.performance(end)
            val totals = state.profit(DiaryReporting.Window(start, end.plusDays(1)))
            fun money(value: java.math.BigDecimal?) = if (value == null) "Unknown"
                else (if (value.signum() < 0) "−£" else "£") + value.abs().setScale(2).toPlainString()
            val ranked = rows.filter { it.netUnits > 0 }
            val display = if (review) rows.filter { it.status != ShopReports.Availability.ACTIVE }
                .sortedBy { if (it.status == ShopReports.Availability.SLOW) 0 else 1 } else rows
            val intro = buildString {
                append("Practice • $start to $end\n")
                if (review) {
                    append("Slow-moving means 0 or 1 unit sold with stock available throughout the period. Stockouts and limited history are shown separately.")
                    if (display.isEmpty()) append("\nNo products to review.")
                } else {
                    append("Net sales ${money(totals.netSales)} • Gross profit ${money(totals.gross)}")
                    totals.margin?.let { append(" • Margin ${it.toPlainString()}%") }
                    if (totals.missingLines > 0) append("\nMissing recorded costs on ${totals.missingLines} sale line(s).")
                    append("\nRanked by net units, then net sales. Returns count on their refund date.")
                    if (ranked.isEmpty()) append("\nNo products with positive net units.")
                }
            }
            val list = ListView(this)
            list.addHeaderView(TextView(this).apply {
                text = intro
                setTextColor(BoustioDesign.deepTeal)
                textSize = 16f
                setPadding(dp(18), dp(12), dp(18), dp(12))
            }, null, false)
            val labels = display.mapIndexed { index, row ->
                val rank = if (!review && row.netUnits > 0) "#${index + 1} " else ""
                buildString {
                    append("$rank${row.product.name} • ${row.product.stock} in stock")
                    if (review) append("\n${row.status.label}")
                    append("\nSold ${row.sold} • Returned ${row.returned} • Net ${row.netUnits}")
                    append("\nSales ${money(row.profit.netSales)} • Gross profit ${money(row.profit.gross)}")
                }
            }
            list.adapter = ArrayAdapter(this, android.R.layout.simple_list_item_1, labels)
            AlertDialog.Builder(this).setTitle(if (review) "Stock review" else "Best sellers")
                .setView(list).setNegativeButton("Close", null)
                .setPositiveButton("Export all products") { _, _ -> export(ShopReports.Report.PERFORMANCE) }.show()
        }
        AlertDialog.Builder(this).setTitle("Shop reports")
            .setItems(arrayOf("Best sellers • 30 days", "Stock review • 30 days", "Monthly delivery costs", "Export CSV")) { _, index ->
                when (index) {
                    0 -> performance(false)
                    1 -> performance(true)
                    2 -> AlertDialog.Builder(this).setTitle("Monthly delivery costs").setMessage(summary)
                        .setNegativeButton("Close", null).setPositiveButton("Export CSV") { _, _ -> export(ShopReports.Report.MONTHS) }.show()
                    else -> AlertDialog.Builder(this).setTitle("Choose a Shop report")
                        .setItems(options.map { it.title }.toTypedArray()) { _, selected -> export(options[selected]) }
                        .setNegativeButton("Cancel", null).show()
                }
            }.setNegativeButton("Close", null).show()
    }

    private fun showSupplierInvoices() {
        if (packageName != "com.salonbook.pro.isolated") return
        val shop = PracticeShop(noBackupFilesDir)
        val state = runCatching { shop.read() }.getOrElse {
            message("Unable to read Shop data. No changes made.")
            return
        }
        val day = java.time.LocalDate.now()
        fun money(value: java.math.BigDecimal) = "£" + value.setScale(2).toPlainString()
        fun summary(rows: List<PracticeShop.Invoice>): String {
            val balance = rows.sumOf { it.balance }
            val overdue = rows.filter { it.due < day }.sumOf { it.balance }
            return "${money(balance)} due • ${money(overdue)} overdue"
        }
        val vendors = state.suppliers.sortedBy { it.name.lowercase(Locale.UK) }
        if (vendors.isEmpty()) {
            message("Add a supplier in Suppliers & orders first.")
            return
        }
        val invoices = state.invoices.groupBy { it.supplierId }
        val vendorLabels = vendors.map { vendor ->
            "${vendor.name}\n${summary(invoices[vendor.id].orEmpty())}"
        }
        AlertDialog.Builder(this).setTitle("Practice invoices\n" + summary(state.invoices))
            .setItems(vendorLabels.toTypedArray()) { _, selected ->
                val vendor = vendors[selected]
                val rows = invoices[vendor.id].orEmpty().sortedWith(
                    compareBy<PracticeShop.Invoice> { it.balance.signum() == 0 }.thenBy { it.due })
                val orders = state.groups.filter { it.lines.first().supplierId == vendor.id }.reversed()
                val list = ListView(this)
                val panel = AlertDialog.Builder(this).setTitle(vendor.name)
                    .setNegativeButton("Close", null).setPositiveButton("Add invoice", null)
                if (rows.isEmpty()) panel.setMessage("No invoices recorded. Practice only. No payments are sent.")
                else {
                    list.adapter = ArrayAdapter(this, android.R.layout.simple_list_item_1, rows.map {
                        "${it.number} • ${it.status(day)} • Due ${it.due}\n${money(it.balance)} remaining of ${money(it.amount)}"
                    })
                    panel.setView(list)
                }
                val dialog = panel.show()
                fun refresh() { dialog.dismiss(); showSupplierInvoices() }
                fun amountField() = EditText(this).apply {
                    hint = "Amount (£)"
                    inputType = android.text.InputType.TYPE_CLASS_NUMBER or android.text.InputType.TYPE_NUMBER_FLAG_DECIMAL
                    isSaveEnabled = false
                }
                dialog.getButton(AlertDialog.BUTTON_POSITIVE).setOnClickListener {
                    val form = LinearLayout(this).apply {
                        orientation = LinearLayout.VERTICAL
                        setPadding(dp(18), dp(10), dp(18), dp(10))
                    }
                    fun field(caption: String, value: String = ""): EditText {
                        form.addView(TextView(this).apply { text = caption; setTextColor(BoustioDesign.deepTeal) })
                        return EditText(this).apply { setSingleLine(); setText(value); form.addView(this) }
                    }
                    val number = field("Invoice number")
                    val issued = field("Issued (YYYY-MM-DD)", day.toString())
                    val due = field("Due (YYYY-MM-DD)")
                    val amount = amountField()
                    form.addView(amount)
                    val options = listOf("No linked order") + orders.map {
                        val line = it.lines.first()
                        "#${line.reference.take(8)} • ${line.day} • ${it.lines.size} product(s)"
                    }
                    val link = Spinner(this).apply {
                        adapter = ArrayAdapter(this@MainActivity, android.R.layout.simple_spinner_dropdown_item, options)
                        form.addView(this)
                    }
                    val editor = AlertDialog.Builder(this).setTitle("Practice invoice")
                        .setView(ScrollView(this).apply { addView(form) }).setNegativeButton("Cancel", null)
                        .setPositiveButton("Save", null).show()
                    editor.getButton(AlertDialog.BUTTON_POSITIVE).setOnClickListener save@{
                        val code = number.text.toString().trim()
                        val start = runCatching { java.time.LocalDate.parse(issued.text.toString().trim()) }.getOrNull()
                        val end = runCatching { java.time.LocalDate.parse(due.text.toString().trim()) }.getOrNull()
                        val total = DiaryReporting.tillAmount(amount.text.toString())
                        when {
                            code.isBlank() || code.length > 80 -> number.error = "Enter up to 80 characters"
                            rows.any { it.number.equals(code, true) } -> number.error = "Already recorded for this supplier"
                            start == null || start > day -> issued.error = "Enter a valid date up to today"
                            end == null || end < start -> due.error = "Enter a date on or after issue"
                            total == null || total.signum() <= 0 -> amount.error = "Enter a positive amount in pounds"
                            else -> {
                                val order = orders.getOrNull(link.selectedItemPosition - 1)?.lines?.first()?.reference.orEmpty()
                                runCatching { shop.addInvoice(PracticeShop.Invoice(vendor.id, code, start, end, total, order)) }
                                    .onFailure { message("Unable to save. Check existing invoices."); return@save }
                                editor.dismiss()
                                refresh()
                            }
                        }
                    }
                }
                list.setOnItemClickListener { _, _, index, _ ->
                    val invoice = rows[index]
                    val details = buildString {
                        append("Issued ${invoice.issued} • Due ${invoice.due}")
                        if (invoice.order.isNotEmpty()) append("\nOrder #${invoice.order.take(8)}")
                        append("\nTotal ${money(invoice.amount)} • Paid ${money(invoice.paid)}")
                        invoice.payments.sortedBy { it.day }.forEach { append("\n${it.day} • ${money(it.amount)}") }
                        append("\nBalance ${money(invoice.balance)}")
                    }
                    val entry = AlertDialog.Builder(this).setTitle(invoice.number).setMessage(details)
                        .setNegativeButton("Close", null)
                    if (invoice.balance.signum() > 0) entry.setPositiveButton("Record payment") { _, _ ->
                        val amount = amountField()
                        val payment = AlertDialog.Builder(this).setTitle("Practice payment")
                            .setMessage("${vendor.name} • ${invoice.number}\nBalance ${money(invoice.balance)}\nRecorded for $day. No money moves.")
                            .setView(amount).setNegativeButton("Cancel", null).setPositiveButton("Record", null).show()
                        payment.getButton(AlertDialog.BUTTON_POSITIVE).setOnClickListener {
                            val value = DiaryReporting.tillAmount(amount.text.toString())
                            if (value == null || value.signum() <= 0 || value > invoice.balance) {
                                amount.error = "Enter £0.01 to ${money(invoice.balance)}"
                            } else {
                                runCatching { shop.recordPayment(invoice, PracticeShop.Payment(day, value)) }
                                    .onFailure { message("Payment not recorded. Check the current balance.") }
                                payment.dismiss()
                                refresh()
                            }
                        }
                    }
                    entry.show()
                }
            }.setNegativeButton("Close", null).show()
    }

    private fun showPurchasing() {
        if (packageName != "com.salonbook.pro.isolated") return
        val shop = PracticeShop(noBackupFilesDir)
        val state = runCatching { shop.read() }.getOrElse {
            message("Cannot read shop records. Changes are blocked.")
            return
        }
        val suppliers = state.suppliers.sortedBy { it.name.lowercase(Locale.UK) }
        val items = state.products.sortedBy { it.name.lowercase(Locale.UK) }.sortedByDescending { it.low }
        val orders = state.groups.reversed().sortedBy { it.outstanding == 0L }
        fun cost(value: java.math.BigDecimal?) = value?.let { "£" + it.toPlainString() } ?: "Unknown"
        val names = items.associate { it.id to it.name }
        val vendors = suppliers.associate { it.id to it.name }
        fun lineLabel(o: PracticeShop.Purchase): String {
            val status = when {
                o.cancelled -> "${o.units - o.received} cancelled"
                o.outstanding == 0 -> "Complete"
                else -> "${o.outstanding} outstanding"
            }
            return "${names[o.productId]} • ${cost(o.unitCost)} per unit\n${o.received} of ${o.units} received • $status"
        }
        val labels = orders.map { group ->
            val first = group.lines.first()
            val status = when {
                group.outstanding > 0 -> "${group.outstanding} units outstanding"
                group.lines.any { it.cancelled } -> "Closed with cancellations"
                else -> "Complete"
            }
            "${vendors[first.supplierId]} • #${first.reference.take(8)} • ${first.day}\n" +
                "${group.lines.size} product(s) • $status\nEstimated costs • Ordered ${cost(group.orderedCost)}" +
                "\nReceived ${cost(group.receivedCost)} • Outstanding ${cost(group.outstandingCost)}"
        }
        val panel = AlertDialog.Builder(this).setTitle("Practice purchase orders")
            .setNegativeButton("Close", null).setNeutralButton("Suppliers", null).setPositiveButton("New order", null)
        val list = ListView(this)
        if (orders.isEmpty()) panel.setMessage("Add a supplier and choose a product from Boustio Shop. Orders stay on this device. Nothing is sent.")
        else {
            list.adapter = ArrayAdapter(this, android.R.layout.simple_list_item_1, labels)
            panel.setView(list)
        }
        val dialog = panel.show()
        fun change(save: () -> Unit) {
            runCatching { save() }.onFailure { message("Unable to save. Check the latest order, supplier and stock figures.") }
            dialog.dismiss()
            showPurchasing()
        }
        fun form() = LinearLayout(this).apply {
            orientation = LinearLayout.VERTICAL
            setPadding(dp(20), dp(12), dp(20), dp(12))
        }
        fun edit(supplier: PracticeShop.Supplier?) {
            val fields = form()
            val name = EditText(this).apply { hint = "Supplier name"; setSingleLine(); setText(supplier?.name.orEmpty()) }
            val contact = EditText(this).apply { hint = "Contact details (optional)"; setSingleLine(); setText(supplier?.contact.orEmpty()) }
            fields.addView(name)
            fields.addView(contact)
            val editor = AlertDialog.Builder(this).setTitle("Practice supplier").setView(fields)
                .setNegativeButton("Cancel", null).setPositiveButton("Save", null).show()
            editor.getButton(AlertDialog.BUTTON_POSITIVE).setOnClickListener {
                val title = name.text.toString().trim()
                val details = contact.text.toString().trim()
                when {
                    title.isBlank() || title.length > 100 -> name.error = "Enter up to 100 characters"
                    suppliers.any { it.id != supplier?.id && it.name.equals(title, true) } -> name.error = "Supplier already exists"
                    details.length > 160 -> contact.error = "Use up to 160 characters"
                    else -> {
                        editor.dismiss()
                        change { shop.saveSupplier(supplier, PracticeShop.Supplier(supplier?.id ?: UUID.randomUUID().toString(), title, details)) }
                    }
                }
            }
        }
        dialog.getButton(AlertDialog.BUTTON_NEUTRAL).setOnClickListener {
            AlertDialog.Builder(this).setTitle("Suppliers • Tap to edit")
                .setItems(suppliers.map { it.name + "\n" + it.contact }.toTypedArray()) { _, i -> edit(suppliers[i]) }
                .setPositiveButton("Add supplier") { _, _ -> edit(null) }.setNegativeButton("Close", null).show()
        }
        fun number(title: String) = EditText(this).apply {
            hint = title
            inputType = android.text.InputType.TYPE_CLASS_NUMBER
        }
        dialog.getButton(AlertDialog.BUTTON_POSITIVE).setOnClickListener {
            if (suppliers.isEmpty()) { edit(null); return@setOnClickListener }
            if (items.isEmpty()) { message("Add products in Boustio Shop first"); return@setOnClickListener }
            val fields = form()
            fun choices(title: String, values: List<String>): Spinner {
                fields.addView(TextView(this).apply { text = title; setTextColor(BoustioDesign.deepTeal) })
                return Spinner(this).apply {
                    adapter = ArrayAdapter(this@MainActivity, android.R.layout.simple_spinner_dropdown_item, values)
                    fields.addView(this)
                }
            }
            val vendor = choices("Supplier", suppliers.map { it.name })
            fields.addView(TextView(this).apply {
                text = "Enter quantities for one or more products. Suggestions bring stock above the low-stock warning after pending deliveries. Costs use current catalogue values."
                setTextColor(BoustioDesign.deepTeal)
            })
            val quantities = items.associateWith { product ->
                val caption = TextView(this).apply {
                    text = "${product.name} • ${cost(product.cost)} each\n${product.stock} in stock • ${state.outstanding(product)} on order"
                    setPadding(0, dp(12), 0, dp(4))
                    setTextColor(BoustioDesign.ink)
                }
                fields.addView(caption)
                number("Suggested: ${state.suggested(product)} • Blank skips").apply {
                    id = android.view.View.generateViewId()
                    caption.labelFor = id
                    fields.addView(this)
                }
            }
            val editor = AlertDialog.Builder(this).setTitle("Local purchase order")
                .setView(ScrollView(this).apply { addView(fields) })
                .setNegativeButton("Cancel", null).setPositiveButton("Review", null).show()
            editor.getButton(AlertDialog.BUTTON_POSITIVE).setOnClickListener save@{
                val selected = linkedMapOf<PracticeShop.Product, Int>()
                for ((product, field) in quantities) {
                    val units = field.text.toString().ifBlank { "0" }.toIntOrNull()
                    if (units == null || units !in 0..999999) {
                        field.error = "Enter 0 to 999999 units"
                        field.requestFocus()
                        return@save
                    }
                    if (units > 0) selected[product] = units
                }
                if (selected.isEmpty()) { message("Enter at least one quantity"); return@save }
                val supplier = suppliers[vendor.selectedItemPosition]
                val total = if (selected.keys.any { it.cost == null }) null
                    else selected.entries.sumOf { (p, n) -> requireNotNull(p.cost).multiply(n.toBigDecimal()) }
                val summary = selected.entries.joinToString("\n") { (p, n) ->
                    "$n × ${p.name} • ${cost(p.cost?.multiply(n.toBigDecimal()))}"
                }
                AlertDialog.Builder(this).setTitle(supplier.name)
                    .setMessage("$summary\n\nEstimated order cost: ${cost(total)}\nNothing will be sent. Stock changes only on delivery.")
                    .setNegativeButton("Edit", null).setPositiveButton("Save order") { _, _ ->
                        editor.dismiss()
                        change { shop.order(supplier, selected) }
                    }.show()
            }
        }
        fun showLine(order: PracticeShop.Purchase) {
            val events = state.movements.filter { it.reason == PracticeShop.Reason.PURCHASE && it.order == order.id }
            val detail = AlertDialog.Builder(this).setTitle("Order #${order.reference.take(8)}")
                .setMessage(lineLabel(order) + events.joinToString("") { "\n${it.day} • Received ${it.after - it.before}" })
                .setNegativeButton("Close", null)
            val quantity = number("Units arrived today")
            if (order.outstanding > 0) {
                detail.setView(quantity).setPositiveButton("Receive", null)
                    .setNeutralButton("Cancel balance") { _, _ ->
                        AlertDialog.Builder(this).setTitle("Cancel ${order.outstanding} outstanding units?")
                            .setMessage("Received items stay in stock. No supplier will be contacted.")
                            .setNegativeButton("Back", null).setPositiveButton("Confirm") { _, _ -> change { shop.cancelBalance(order) } }.show()
                    }
            }
            val receipt = detail.show()
            if (order.outstanding > 0) receipt.getButton(AlertDialog.BUTTON_POSITIVE).setOnClickListener {
                val count = quantity.text.toString().toIntOrNull()
                val available = 999999 - items.single { it.id == order.productId }.stock
                val max = minOf(order.outstanding, available)
                if (count == null || count !in 1..max) {
                    quantity.error = if (max == 0) "Stock limit reached" else "Enter 1 to $max units"
                    return@setOnClickListener
                }
                receipt.dismiss()
                change { shop.receive(order, count) }
            }
        }
        list.setOnItemClickListener { _, _, i, _ ->
            val group = orders[i]
            val lines = group.lines.sortedBy { it.outstanding == 0 }
            AlertDialog.Builder(this).setTitle("Select an order line")
                .setItems(lines.map { lineLabel(it) }.toTypedArray()) { _, index -> showLine(lines[index]) }
                .setNegativeButton("Close", null).show()
        }
    }

    private val shopPhotoRequest = 7351
    private var pendingShopPhoto: ((ByteArray?) -> Unit)? = null

    private fun shopThumbnail(key: String): android.graphics.Bitmap? = runCatching {
        val file = PracticeShop(noBackupFilesDir).photoFile(key)
        android.graphics.BitmapFactory.decodeFile(file.path, android.graphics.BitmapFactory.Options().apply {
            inSampleSize = 2
        })
    }.getOrNull()

    private val collectionBasket = linkedMapOf<PracticeShop.Product, Int>()

    private fun showStorefront(manage: Boolean = false) {
        if (packageName != "com.salonbook.pro.isolated") return
        val shop = PracticeShop(noBackupFilesDir)
        val state = runCatching { shop.read() }.getOrElse {
            message("Unable to read the shop. Orders are blocked.")
            return
        }
        activeScreen = if (manage) "Collections" else "Storefront"
        activePreview = ""
        screen(if (manage) "Collection orders" else "Boustio Shop")
        text("Practice only • Collect in salon • No online orders or real payments")
        fun price(n: java.math.BigDecimal) = "£" + n.toPlainString()
        fun reference(order: PracticeShop.Pickup) = order.id.take(8).uppercase(Locale.UK)
        if (manage) {
            val queue = state.pickups.asReversed().sortedBy { !it.active }
            sectionLabel("${queue.count { it.active }} awaiting collection")
            if (queue.isEmpty()) text("Place a practice order in the storefront to see it here.")
            for (order in queue) {
                val summary = order.lines.joinToString("\n") {
                    "${it.units} × ${it.name} • ${price(it.price * it.units.toBigDecimal())}"
                }
                val title = "#${reference(order)} • ${order.stage.name.lowercase(Locale.UK)}"
                fun change(next: PracticeShop.Stage, card: Boolean? = null) {
                    runCatching { shop.progress(order, next, card) }
                        .onFailure { message("Order changed or unavailable. Review the queue.") }
                    showStorefront(true)
                }
                premiumCard("›", title, "${order.day} • ${price(order.total)}\n$summary") {
                    val dialog = AlertDialog.Builder(this).setTitle(title)
                        .setMessage("$summary\n\nTotal ${price(order.total)}")
                        .setNegativeButton("Close", null)
                    if (order.active) {
                        dialog.setNeutralButton("Cancel order") { _, _ ->
                            AlertDialog.Builder(this).setTitle("Release stock for #${reference(order)}?")
                                .setNegativeButton("Keep order", null)
                                .setPositiveButton("Cancel order") { _, _ -> change(PracticeShop.Stage.CANCELLED) }.show()
                        }
                        if (order.stage == PracticeShop.Stage.PLACED) {
                            dialog.setPositiveButton("Mark ready") { _, _ -> change(PracticeShop.Stage.READY) }
                        } else {
                            dialog.setPositiveButton("Collect") { _, _ ->
                                AlertDialog.Builder(this).setTitle("Record ${price(order.total)} practice sale?")
                                    .setMessage("Collection reduces stock and adds one receipt. No money moves.")
                                    .setNegativeButton("Back", null)
                                    .setNeutralButton("Cash") { _, _ -> change(PracticeShop.Stage.COLLECTED, false) }
                                    .setPositiveButton("Card") { _, _ -> change(PracticeShop.Stage.COLLECTED, true) }.show()
                            }
                        }
                    }
                    dialog.show()
                }
            }
        } else {
            val basket = collectionBasket
            if (basket.any { (p, n) -> p !in state.products || n > state.available(p) }) {
                basket.clear()
                text("Availability changed. Choose your items again.")
            }
            val total = basket.entries.fold(java.math.BigDecimal("0.00")) { sum, (p, n) ->
                sum + p.sellingPrice * n.toBigDecimal()
            }
            sectionLabel("Your basket • ${price(total)}")
            if (basket.isEmpty()) text("Choose a product below to add it to your basket.")
            else {
                val detail = basket.entries.joinToString("\n") { (p, n) ->
                    "$n × ${p.name} • ${price(p.sellingPrice * n.toBigDecimal())}"
                }
                premiumCard("›", "Review collection order", detail) {
                    val snapshot = basket.toMap()
                    AlertDialog.Builder(this).setTitle("Reserve for ${price(total)}?")
                        .setMessage("$detail\n\nStock will be held until collection or cancellation.")
                        .setNegativeButton("Keep shopping", null)
                        .setNeutralButton("Clear basket") { _, _ -> basket.clear(); showStorefront() }
                        .setPositiveButton("Reserve") { _, _ ->
                            val order = runCatching { shop.reserve(snapshot) }.getOrNull()
                            if (order != null) basket.clear()
                            showStorefront()
                            if (order == null) message("Cannot reserve. Check stock and try again.")
                            else AlertDialog.Builder(this).setTitle("Reserved • #${reference(order)}")
                                .setMessage("$detail\n\n${price(total)} due at collection. Keep this reference.")
                                .setPositiveButton("Done", null).show()
                        }.show()
                }
            }
            if (state.products.none { it.visible }) text("Enable storefront visibility in the product editor to show your range.")
            state.products.filter { it.visible }.sortedBy { it.name.lowercase(Locale.UK) }.groupBy { it.category.ifBlank { "Shop essentials" } }
                .forEach { (category, products) ->
                    sectionLabel(category)
                    for (p in products) {
                        val available = state.available(p)
                        val count = basket[p] ?: 0
                        val label = if (available == 0) "Sold out" else "$available available • $count in basket"
                        val pricing = if (p.offer == null) price(p.price)
                            else "Offer ${price(p.sellingPrice)} • Regular ${price(p.price)}"
                        val details = if (p.description.isEmpty()) "" else "\n${p.description}"
                        premiumCard(if (count > 0) "✓" else "+", p.name, "$pricing\n$label$details", p.photo) {
                            if (available == 0) { message("Sold out"); return@premiumCard }
                            val entry = EditText(this).apply {
                                inputType = android.text.InputType.TYPE_CLASS_NUMBER
                                setText(maxOf(1, count).toString())
                                selectAll()
                            }
                            val dialog = AlertDialog.Builder(this).setTitle(p.name)
                                .setMessage("Quantity • up to $available at ${price(p.sellingPrice)} each").setView(entry)
                                .setNegativeButton("Back", null).setPositiveButton("Update basket", null)
                            if (count > 0) dialog.setNeutralButton("Remove") { _, _ -> basket.remove(p); showStorefront() }
                            val shown = dialog.show()
                            shown.getButton(AlertDialog.BUTTON_POSITIVE).setOnClickListener {
                                val n = entry.text.toString().toIntOrNull()
                                if (n == null || n !in 1..available) entry.error = "Enter 1 to $available"
                                else { basket[p] = n; shown.dismiss(); showStorefront() }
                            }
                        }
                    }
                }
        }
        button("Business hub") { showBusinessHub() }
    }

    private fun showShop() {
        if (packageName != "com.salonbook.pro.isolated") return
        val shop = PracticeShop(noBackupFilesDir)
        val state = runCatching { shop.read() }.getOrElse {
            message("Cannot read shop data. Changes are blocked.")
            return
        }
        val products = state.products.sortedBy { it.name.lowercase(Locale.UK) }
        fun heading(value: String) = TextView(this).apply {
            text = value
            setTextColor(BoustioDesign.deepTeal)
            textSize = 18f
            setPadding(dp(20), dp(16), dp(20), dp(8))
        }
        val title = "Boustio Shop • Practice\n${products.size} products • ${products.count { it.low }} low or out of stock"
        val basketButton = Button(this).apply {
            text = "New basket"
            setTextColor(BoustioDesign.deepTeal)
            isEnabled = products.any { it.stock > 0 }
        }
        val search = EditText(this).apply {
            hint = "Search name, category or barcode"
            setSingleLine(true)
        }
        fun showMovements(product: PracticeShop.Product?) {
            val events = state.movements.asReversed().filter { product == null || it.productId == product.id }
            val history = AlertDialog.Builder(this).setTitle(product?.name ?: "Stock movements")
                .setNegativeButton("Close", null)
            if (events.isEmpty()) history.setMessage("No movements recorded yet. Earlier adjustments were not tracked.")
            else history.setItems(events.map { event ->
                val difference = event.after - event.before
                val sign = if (difference > 0) "+" else ""
                val reference = if (event.order.isBlank()) "" else " • #${event.order.take(8)}"
                "${event.day} • ${event.name}\n${event.reason.label}$reference • $sign$difference • ${event.before} → ${event.after}"
            }.toTypedArray(), null)
            history.show()
        }
        val inventory = Button(this).apply {
            text = "Stock"
            setTextColor(BoustioDesign.deepTeal)
            setOnClickListener {
                val values = state.valuation()
                fun money(n: java.math.BigDecimal) = "£" + n.setScale(2).toPlainString()
                val summary = buildString {
                    append("${values.units} units • Retail value ${money(values.retail)}")
                    append("\nKnown cost ${money(values.knownCost)}")
                    if (values.missingUnits > 0) append("\nTotal cost unavailable • ${values.missingUnits} units missing cost")
                    else append("\nPotential gross profit ${money(values.retail - values.knownCost)}")
                    append("\nCurrent catalogue prices and costs. Tap a product for its stock history.")
                }
                val view = ListView(this@MainActivity)
                view.addHeaderView(TextView(this@MainActivity).apply {
                    setPadding(dp(18), dp(14), dp(18), dp(14))
                    text = summary
                    setTextColor(BoustioDesign.deepTeal)
                    textSize = 16f
                }, null, false)
                view.adapter = ArrayAdapter(this@MainActivity, android.R.layout.simple_list_item_1, products.map { item ->
                    val units = item.stock.toBigDecimal()
                    val cost = item.cost?.let { money(it.multiply(units)) } ?: if (item.stock == 0) "£0.00" else "Unknown"
                    "${item.name} • ${item.stock} units\nCost $cost • Retail ${money(item.price.multiply(units))}"
                })
                view.setOnItemClickListener { _, _, position, _ ->
                    products.getOrNull(position - 1)?.let { showMovements(it) }
                }
                AlertDialog.Builder(this@MainActivity).setTitle("Practice stock valuation")
                    .setView(view).setNeutralButton("All movements") { _, _ -> showMovements(null) }
                    .setNegativeButton("Close", null).show()
            }
        }
        val catalogue = AlertDialog.Builder(this).setCustomTitle(LinearLayout(this).apply {
            orientation = LinearLayout.VERTICAL
            addView(heading(title))
            addView(LinearLayout(this@MainActivity).apply {
                orientation = LinearLayout.HORIZONTAL
                addView(basketButton, LinearLayout.LayoutParams(0, -2, 1f))
                addView(inventory, LinearLayout.LayoutParams(0, -2, 1f))
            })
            if (products.isNotEmpty()) addView(search)
        })
            .setPositiveButton("Add product", null).setNeutralButton("Sales", null)
            .setNegativeButton("Close", null)
        if (products.isEmpty()) catalogue.setMessage("Add your first product to practise stock control and sales. No money moves.")
        val list = ListView(this)
        var visibleProducts = products
        if (products.isNotEmpty()) {
            fun filterProducts(value: String) {
                visibleProducts = state.search(value)
                list.adapter = ArrayAdapter(this, android.R.layout.simple_list_item_1, visibleProducts.map {
                    val status = when { it.stock == 0 -> "Out of stock"; it.low -> "Low stock"; else -> "In stock" }
                    val details = listOf(it.category, it.barcode).filter { part -> part.isNotEmpty() }.joinToString(" • ")
                    "${it.name} • £${it.sellingPrice.toPlainString()}${if (it.offer != null) " offer" else ""}\n${if (it.visible) "Listed" else "Hidden"} • $status • ${it.stock} units • ${state.available(it)} available • Alert at ${it.threshold}" +
                        if (details.isEmpty()) "" else "\n$details"
                })
                search.error = if (visibleProducts.isEmpty()) "No matching products" else null
            }
            filterProducts("")
            search.addTextChangedListener(object : android.text.TextWatcher {
                override fun beforeTextChanged(s: CharSequence?, start: Int, count: Int, after: Int) {}
                override fun onTextChanged(s: CharSequence?, start: Int, before: Int, count: Int) {
                    filterProducts(s?.toString().orEmpty())
                }
                override fun afterTextChanged(s: android.text.Editable?) {}
            })
            catalogue.setView(list)
        }
        val dialog = catalogue.show()
        fun refresh() { dialog.dismiss(); showShop() }
        fun editProduct(previous: PracticeShop.Product?) {
            val form = LinearLayout(this).apply {
                orientation = LinearLayout.VERTICAL
                setPadding(dp(20), dp(8), dp(20), dp(8))
            }
            val number = android.text.InputType.TYPE_CLASS_NUMBER
            fun field(title: String, initial: String, type: Int): EditText {
                val caption = heading(title).apply { textSize = 14f; setPadding(0, dp(6), 0, 0) }
                form.addView(caption)
                return EditText(this).apply {
                    id = android.view.View.generateViewId()
                    caption.labelFor = id
                    inputType = type
                    setText(initial)
                    form.addView(this)
                }
            }
            val name = field("Product name", previous?.name.orEmpty(), android.text.InputType.TYPE_CLASS_TEXT)
            val price = field("Unit price (£)", previous?.price?.toPlainString().orEmpty(),
                number or android.text.InputType.TYPE_NUMBER_FLAG_DECIMAL)
            val offer = field("Offer price (£) • Clear to end promotion", previous?.offer?.toPlainString().orEmpty(),
                number or android.text.InputType.TYPE_NUMBER_FLAG_DECIMAL)
            val description = field("Storefront description • 500 characters", previous?.description.orEmpty(),
                android.text.InputType.TYPE_CLASS_TEXT or android.text.InputType.TYPE_TEXT_FLAG_MULTI_LINE)
            val visible = CheckBox(this).apply {
                text = "Show in the practice storefront"
                isChecked = previous?.visible ?: false
                setTextColor(BoustioDesign.deepTeal)
                form.addView(this)
            }
            var photo = previous?.photo.orEmpty()
            var replacement: ByteArray? = null
            val preview = ImageView(this).apply {
                contentDescription = "Product photo"
                scaleType = ImageView.ScaleType.FIT_CENTER
                if (photo.isNotEmpty()) setImageBitmap(shopThumbnail(photo))
                visibility = if (drawable == null) android.view.View.GONE else android.view.View.VISIBLE
                form.addView(this, LinearLayout.LayoutParams(-1, dp(150)))
            }
            val choose = Button(this).apply {
                text = "Choose product photo"
                BoustioDesign.primaryButton(this)
                form.addView(this)
            }
            val remove = Button(this).apply {
                text = "Remove photo"
                visibility = if (photo.isEmpty()) android.view.View.GONE else android.view.View.VISIBLE
                setOnClickListener {
                    photo = ""
                    replacement = null
                    preview.setImageDrawable(null)
                    preview.visibility = android.view.View.GONE
                    visibility = android.view.View.GONE
                }
                form.addView(this)
            }
            val cost = field("Unit cost (£) • Leave blank if unknown", previous?.cost?.toPlainString().orEmpty(),
                number or android.text.InputType.TYPE_NUMBER_FLAG_DECIMAL)
            val category = field("Category (optional)", previous?.category.orEmpty(), android.text.InputType.TYPE_CLASS_TEXT)
            val barcode = field("Barcode (optional, 6–18 digits)", previous?.barcode.orEmpty(), number)
            val stock = field("Units currently in stock", previous?.stock?.toString().orEmpty(), number)
            val threshold = field("Low-stock warning at", previous?.threshold?.toString() ?: "3", number)
            val reasons = listOf(PracticeShop.Reason.COUNT, PracticeShop.Reason.DELIVERY, PracticeShop.Reason.LOSS)
            val reason = Spinner(this).apply {
                adapter = ArrayAdapter(this@MainActivity, android.R.layout.simple_spinner_dropdown_item, reasons.map { it.label })
            }
            if (previous != null) {
                form.addView(heading("Reason for stock change"))
                form.addView(reason)
            }
            val editor = AlertDialog.Builder(this).setTitle(if (previous == null) "Add product" else "Edit product and stock")
                .setView(ScrollView(this).apply { addView(form) })
                .setNegativeButton("Cancel", null).setPositiveButton("Save", null).show()
            val save = editor.getButton(AlertDialog.BUTTON_POSITIVE)
            editor.setOnDismissListener { pendingShopPhoto = null }
            choose.setOnClickListener {
                choose.isEnabled = false
                remove.isEnabled = false
                save.isEnabled = false
                pendingShopPhoto = { bytes ->
                    choose.isEnabled = true
                    remove.isEnabled = true
                    save.isEnabled = true
                    if (bytes != null) {
                        replacement = bytes
                        preview.setImageBitmap(android.graphics.BitmapFactory.decodeByteArray(bytes, 0, bytes.size))
                        preview.visibility = android.view.View.VISIBLE
                        remove.visibility = android.view.View.VISIBLE
                    }
                }
                try {
                    startActivityForResult(Intent(Intent.ACTION_OPEN_DOCUMENT).apply {
                        type = "image/*"
                        addCategory(Intent.CATEGORY_OPENABLE)
                        putExtra(Intent.EXTRA_LOCAL_ONLY, true)
                    }, shopPhotoRequest)
                } catch (_: android.content.ActivityNotFoundException) {
                    pendingShopPhoto?.invoke(null)
                    pendingShopPhoto = null
                    message("No local image picker available")
                }
            }
            save.setOnClickListener {
                val label = name.text.toString().trim()
                val amount = DiaryReporting.tillAmount(price.text.toString())
                val offerText = offer.text.toString().trim()
                val promo = if (offerText.isEmpty()) null else DiaryReporting.tillAmount(offerText)
                val details = description.text.toString().trim()
                val costText = cost.text.toString().trim()
                val unitCost = DiaryReporting.tillAmount(costText)
                val group = category.text.toString().trim()
                val code = barcode.text.toString().trim()
                val units = stock.text.toString().toIntOrNull()
                val limit = threshold.text.toString().toIntOrNull()
                val adjustment = reasons.getOrNull(reason.selectedItemPosition) ?: PracticeShop.Reason.COUNT
                when {
                    label.isBlank() || label.length > 100 -> name.error = "Enter a name up to 100 characters"
                    products.any { it.id != previous?.id && it.name.equals(label, true) } -> name.error = "Product already exists"
                    amount == null || amount.signum() <= 0 || amount > java.math.BigDecimal("999999.99") -> price.error = "Enter £0.01 to £999999.99"
                    offerText.isNotEmpty() && (promo == null || promo.signum() <= 0 || promo >= amount) ->
                        offer.error = "Enter a positive price below the regular price"
                    details.length > 500 || details.any { it.isISOControl() && it != '\n' } ->
                        description.error = "Use up to 500 characters without control codes"
                    costText.isNotEmpty() && (unitCost == null || unitCost > java.math.BigDecimal("999999.99")) -> cost.error = "Enter £0 to £999999.99 or leave blank"
                    group.length > 60 -> category.error = "Use up to 60 characters"
                    code.isNotEmpty() && !code.matches(Regex("[0-9]{6,18}")) -> barcode.error = "Use 6 to 18 digits"
                    code.isNotEmpty() && products.any { it.id != previous?.id && it.barcode == code } -> barcode.error = "Barcode already assigned"
                    units == null || units !in 0..999999 -> stock.error = "Enter 0 to 999999"
                    previous != null && adjustment == PracticeShop.Reason.DELIVERY && units <= previous.stock ->
                        stock.error = "Enter the new total after the delivery"
                    previous != null && adjustment == PracticeShop.Reason.LOSS && units >= previous.stock ->
                        stock.error = "Enter the reduced total after the loss"
                    limit == null || limit !in 0..999999 -> threshold.error = "Enter 0 to 999999"
                    else -> {
                        runCatching {
                            shop.saveListing(previous, PracticeShop.Product(previous?.id ?: UUID.randomUUID().toString(),
                                label, amount, units, limit, unitCost, group, code, details, promo, visible.isChecked, photo), adjustment, replacement)
                        }.onFailure { message("Unable to save. Reopen the shop to check stock."); return@setOnClickListener }
                        editor.dismiss()
                        refresh()
                    }
                }
            }
        }
        dialog.getButton(AlertDialog.BUTTON_POSITIVE).setOnClickListener { editProduct(null) }
        dialog.getButton(AlertDialog.BUTTON_NEUTRAL).setOnClickListener {
            val history = state.sales.reversed()
            if (history.isEmpty()) message("No practice shop sales yet")
            else AlertDialog.Builder(this).setTitle("Sales and returns").setItems(history.map {
                "${it.date} • #${it.orderId.take(8)} • ${it.name}\n${it.quantity} × £${it.price.toPlainString()} • ${if (it.byCard) "Card" else "Cash"} • ${it.remaining} refundable"
            }.toTypedArray()) { _, index ->
                val item = history[index]
                val form = LinearLayout(this).apply {
                    orientation = LinearLayout.VERTICAL
                    setPadding(dp(18), dp(8), dp(18), dp(8))
                }
                val units = EditText(this).apply {
                    hint = "Units to return (up to ${item.remaining})"
                    inputType = android.text.InputType.TYPE_CLASS_NUMBER
                }
                val restock = CheckBox(this).apply { text = "Return these units to stock" }
                val info = TextView(this).apply {
                    text = "Sold ${item.quantity} for £${item.total.toPlainString()}" + item.returns.joinToString("") {
                        "\n${it.day} • ${it.units} refunded • ${if (it.restock) "Restocked" else "Kept out of stock"}"
                    }
                }
                form.addView(info)
                val builder = AlertDialog.Builder(this).setTitle(item.name)
                    .setView(ScrollView(this).apply { addView(form) }).setNegativeButton("Close", null)
                if (item.remaining > 0) {
                    form.addView(units)
                    form.addView(restock)
                    builder.setPositiveButton("Review refund", null)
                }
                val detail = builder.show()
                if (item.remaining > 0) detail.getButton(AlertDialog.BUTTON_POSITIVE).setOnClickListener review@{
                    val count = units.text.toString().toIntOrNull()
                    if (count == null || count < 1 || count > item.remaining) {
                        units.error = "Choose 1 to ${item.remaining}"
                        return@review
                    }
                    val amount = item.price.multiply(count.toBigDecimal())
                    val replenish = restock.isChecked
                    AlertDialog.Builder(this).setTitle("Refund £${amount.toPlainString()}?")
                        .setMessage("Practice ${if (item.byCard) "card" else "cash"} refund for $count × ${item.name}. " +
                            if (replenish) "These units will go back into stock." else "Stock will stay unchanged.")
                        .setNegativeButton("Cancel", null).setPositiveButton("Record refund") { _, _ ->
                            runCatching { shop.refund(item, count, replenish) }
                                .onSuccess { message("Practice refund saved") }
                                .onFailure { message("Refund failed. Check sales and stock.") }
                            detail.dismiss()
                            refresh()
                        }.show()
                }
            }.setPositiveButton("Close", null).show()
        }
        basketButton.setOnClickListener {
            val form = LinearLayout(this).apply {
                orientation = LinearLayout.VERTICAL
                setPadding(dp(20), dp(8), dp(20), dp(8))
            }
            val fields = products.filter { state.available(it) > 0 }.associateWith { product ->
                val label = heading("${product.name} • £${product.sellingPrice.toPlainString()}").apply {
                    setPadding(0, dp(8), 0, 0)
                }
                form.addView(label)
                EditText(this).apply {
                    id = android.view.View.generateViewId()
                    label.labelFor = id
                    inputType = android.text.InputType.TYPE_CLASS_NUMBER
                    hint = "Quantity • ${state.available(product)} available"
                    form.addView(this)
                }
            }
            val basket = AlertDialog.Builder(this).setTitle("Practice basket")
                .setView(ScrollView(this).apply { addView(form) })
                .setPositiveButton("Review", null).setNegativeButton("Cancel", null).show()
            basket.getButton(AlertDialog.BUTTON_POSITIVE).setOnClickListener review@{
                val chosen = linkedMapOf<PracticeShop.Product, Int>()
                for ((product, field) in fields) {
                    val count = field.text.toString().ifBlank { "0" }.toIntOrNull()
                    if (count == null || count !in 0..state.available(product)) {
                        field.error = "Enter 0 to ${state.available(product)}"
                        field.requestFocus()
                        return@review
                    }
                    if (count > 0) chosen[product] = count
                }
                if (chosen.isEmpty()) { message("Enter at least one quantity"); return@review }
                val total = chosen.entries.sumOf { it.key.sellingPrice.multiply(it.value.toBigDecimal()) }
                if (total > java.math.BigDecimal("999999999.99")) {
                    message("Reduce the basket total")
                    return@review
                }
                val (picker, selectedCustomer) = shopCustomerPicker()
                fun record(card: Boolean) {
                    runCatching { shop.checkout(chosen, card, customerId = selectedCustomer()) }
                        .onSuccess { message("Practice basket saved") }
                        .onFailure { message("Checkout failed. Check stock and sales history.") }
                    basket.dismiss()
                    refresh()
                }
                val summary = chosen.entries.joinToString("\n") { (product, count) ->
                    "$count × ${product.name} • £${product.sellingPrice.multiply(count.toBigDecimal()).toPlainString()}"
                }
                AlertDialog.Builder(this).setTitle("Record £${total.toPlainString()}?").setView(picker)
                    .setMessage("$summary\n\nStock will be reduced. No money moves.")
                    .setNegativeButton("Edit", null).setNeutralButton("Cash") { _, _ -> record(false) }
                    .setPositiveButton("Card") { _, _ -> record(true) }.show()
            }
        }
        list.setOnItemClickListener { _, _, index, _ ->
            val product = visibleProducts.getOrNull(index) ?: return@setOnItemClickListener
            val quantity = EditText(this).apply {
                inputType = android.text.InputType.TYPE_CLASS_NUMBER
                hint = "Units to sell"
                setText("1")
                selectAll()
            }
            val actions = AlertDialog.Builder(this).setTitle(product.name)
                .setMessage("£${product.sellingPrice.toPlainString()} each • ${state.available(product)} available")
                .setNeutralButton("Edit stock / price") { _, _ -> editProduct(product) }
                .setNegativeButton("Close", null)
            if (state.available(product) > 0) actions.setView(quantity).setPositiveButton("Sell", null)
            val sale = actions.show()
            if (state.available(product) > 0) sale.getButton(AlertDialog.BUTTON_POSITIVE).setOnClickListener {
                val count = quantity.text.toString().toIntOrNull()
                if (count == null || count !in 1..state.available(product)) {
                    quantity.error = "Choose 1 to ${state.available(product)}"
                    return@setOnClickListener
                }
                val total = product.sellingPrice.multiply(count.toBigDecimal())
                if (total > java.math.BigDecimal("999999999.99")) {
                    quantity.error = "Reduce the quantity to stay within the receipt limit"
                    return@setOnClickListener
                }
                val (picker, selectedCustomer) = shopCustomerPicker()
                fun record(card: Boolean) {
                    runCatching { shop.sell(product, count, card, customerId = selectedCustomer()) }
                        .onSuccess { message("Practice sale saved") }
                        .onFailure { message("Sale failed. Check stock and sales history.") }
                    sale.dismiss()
                    refresh()
                }
                AlertDialog.Builder(this).setTitle("Record £${total.toPlainString()}?").setView(picker)
                    .setMessage("$count × ${product.name}\nPractice only. Stock will fall to ${product.stock - count}. No money moves.")
                    .setNegativeButton("Cancel", null).setNeutralButton("Cash") { _, _ -> record(false) }
                    .setPositiveButton("Card") { _, _ -> record(true) }.show()
            }
        }
    }

    private fun savePracticeStatement(csv: String, filename: String) {
        if (packageName != "com.salonbook.pro.isolated") return
        pendingStatement = csv
        runCatching {
            startActivityForResult(Intent(Intent.ACTION_CREATE_DOCUMENT).apply {
                addCategory(Intent.CATEGORY_OPENABLE)
                type = "text/csv"
                putExtra(Intent.EXTRA_TITLE, filename)
            }, statementRequest)
        }.onFailure {
            pendingStatement = null
            message("Document picker unavailable")
        }
    }

    private fun showHourlyHistory(id: String, employee: String, editable: Boolean) {
        if (packageName != "com.salonbook.pro.isolated") return
        val ledger = PracticeLedger(noBackupFilesDir)
        val changes = runCatching { ledger.hourlyHistory(id) }.getOrElse {
            message("Hourly history unavailable")
            return
        }
        val zone = java.time.ZoneId.systemDefault()
        val history = changes.asReversed().joinToString("\n") {
            java.time.Instant.ofEpochSecond(it.at).atZone(zone).toOffsetDateTime().toString() +
                " • " + (it.rate?.let { value -> "£$value/h" } ?: "Unset")
        }
        val dialog = AlertDialog.Builder(this).setTitle(employee)
            .setMessage("Hourly rates • newest first\n" + history.ifEmpty { "No saved rate" })
            .setNegativeButton("Close", null)
        if (editable) dialog.setPositiveButton("Change rate") { _, _ ->
            val field = EditText(this).apply {
                hint = "GBP per hour"
                inputType = android.text.InputType.TYPE_CLASS_NUMBER or android.text.InputType.TYPE_NUMBER_FLAG_DECIMAL
                isSaveEnabled = false
            }
            val editor = AlertDialog.Builder(this).setTitle(employee).setView(field)
                .setMessage("Applies from the time you save, including during an open shift. Enter 0 for commission only. Clear the field to unset the rate.")
                .setNegativeButton("Cancel", null).setPositiveButton("Save", null).show()
            editor.getButton(AlertDialog.BUTTON_POSITIVE).setOnClickListener {
                val raw = field.text.toString().trim()
                val rate = DiaryReporting.tillAmount(raw)
                if (raw.isNotEmpty() && rate == null) field.error = "Use a non-negative amount with up to two decimal places"
                else if (rate == changes.lastOrNull()?.rate) field.error = "Rate unchanged"
                else {
                    editor.dismiss()
                    kotlin.concurrent.thread(name = "hourly-save") {
                        val saved = runCatching { ledger.changeHourly(id, rate, changes.size, java.time.Instant.now().epochSecond) }.isSuccess
                        runOnUiThread {
                            if (!isFinishing && !isDestroyed) {
                                if (!saved) message("Rate unchanged. Review history and device time.")
                                showHourlyHistory(id, employee, editable)
                            }
                        }
                    }
                }
            }
        }
        dialog.show()
    }

    private fun customerDirectory(): Map<String, String> = readRecords("client_records_v1")
        .groupBy { it.optString("id") }.mapNotNull { (id, rows) ->
            val name = rows.singleOrNull()?.optString("name")?.trim()
            if (id.isBlank() || name.isNullOrBlank()) null else id to name
        }.toMap()

    private fun shopCustomerPicker(): Pair<Spinner, () -> String?> {
        val options = customerDirectory().entries.sortedBy { it.value.lowercase() }
        val picker = Spinner(this).apply {
            isSaveEnabled = false
            contentDescription = "Optional customer link"
            adapter = ArrayAdapter(this@MainActivity, android.R.layout.simple_spinner_dropdown_item,
                listOf("No customer link") + options.map { it.value + " • " + it.key.takeLast(6) })
        }
        return picker to { options.getOrNull(picker.selectedItemPosition - 1)?.key }
    }

    private fun showMarketingPreferences() {
        if (packageName != "com.salonbook.pro.isolated") return
        val customers = readRecords("client_records_v1").groupBy { it.optString("id") }
            .filter { (id, rows) -> id.isNotBlank() && rows.size == 1 && rows.single().optString("name").isNotBlank() }
            .mapValues { it.value.single() }
        val ledger = PracticeLedger(noBackupFilesDir)
        kotlin.concurrent.thread(name = "practice-preferences") {
            val state = runCatching { ledger.preferences() }.getOrNull()
            runOnUiThread {
                if (isFinishing || isDestroyed) return@runOnUiThread
                if (state == null) { message("Preference history unavailable. Delivery remains blocked."); return@runOnUiThread }
                val ids = customers.keys.sortedBy { customers.getValue(it).optString("name").lowercase() }
                val channels = PracticeLedger.MarketingChannel.values()
                val grant = PracticeLedger.MarketingChoice.GRANTED
                val withdraw = PracticeLedger.MarketingChoice.WITHDRAWN
                fun name(id: String) = customers.getValue(id).optString("name") + " • " + id.takeLast(6)
                fun contact(row: JSONObject, c: PracticeLedger.MarketingChannel) = (row.opt(c.field) as? String)?.trim().orEmpty()
                fun status(id: String, c: PracticeLedger.MarketingChannel) =
                    state.status(id, c, contact(customers.getValue(id), c))
                val list = ListView(this)
                list.addHeaderView(TextView(this).apply {
                    setTextColor(BoustioDesign.deepTeal)
                    setPadding(dp(18), dp(12), dp(18), dp(12))
                    text = "Practice marketing only. Choices are manually recorded and unverified. No delivery or campaign recipients. Appointment reminders are unaffected." +
                        if (ids.isEmpty()) "\nNo customers with a unique ID." else "\nTap a customer to review or change preferences."
                }, null, false)
                list.adapter = ArrayAdapter(this, android.R.layout.simple_list_item_1, ids.map { id ->
                    name(id) + "\n" + channels.joinToString("\n") { it.label + " • " + status(id, it).label }
                })
                val dialog = AlertDialog.Builder(this).setTitle("Marketing preferences").setView(list)
                    .setNegativeButton("Close", null).show()
                list.setOnItemClickListener { _, _, position, _ ->
                    val id = ids.getOrNull(position - 1) ?: return@setOnItemClickListener
                    val row = customers.getValue(id)
                    fun record(channel: PracticeLedger.MarketingChannel?, choice: PracticeLedger.MarketingChoice) {
                        val sources = PracticeLedger.MarketingSource.values()
                        val target = channel?.label ?: "Email and SMS"
                        AlertDialog.Builder(this).setTitle("Source of customer request")
                            .setItems(sources.map { it.label }.toTypedArray()) { _, index ->
                                val source = sources[index]
                                val detail = if (channel == null) "" else contact(row, channel)
                                val action = if (choice == grant) "Record explicit marketing opt-in" else "Withdraw marketing permission"
                                AlertDialog.Builder(this).setTitle(action)
                                    .setMessage(name(id) + "\n" + target + " • " + source.label +
                                        (if (choice == grant) "\n$detail\nConfirm the customer explicitly requested marketing on this channel." else "") +
                                        "\nPractice history only. No message will be sent.")
                                    .setNegativeButton("Cancel", null).setPositiveButton("Confirm") { _, _ ->
                                        dialog.dismiss()
                                        kotlin.concurrent.thread(name = "preference-save") {
                                            val saved = runCatching {
                                                val current = readRecords("client_records_v1").single { it.optString("id") == id }
                                                if (choice == grant) require(contact(current, requireNotNull(channel)) == detail)
                                                ledger.recordPreference(id, channel, detail, choice, source, state.events.size)
                                            }.isSuccess
                                            runOnUiThread {
                                                if (!isFinishing && !isDestroyed) {
                                                    message(if (saved) "Preference recorded" else "No change saved. Review the latest preferences.")
                                                    showMarketingPreferences()
                                                }
                                            }
                                        }
                                    }.show()
                            }.show()
                    }
                    val options = mutableListOf<Pair<String, () -> Unit>>()
                    for (c in channels) {
                        if (contact(row, c).isNotBlank() && status(id, c) != grant)
                            options.add("Record ${c.label} opt-in" to { record(c, grant) })
                        if (status(id, c) != withdraw)
                            options.add("Withdraw ${c.label}" to { record(c, withdraw) })
                    }
                    if (channels.any { status(id, it) != withdraw })
                        options.add("Withdraw all marketing" to { record(null, withdraw) })
                    options.add("View history" to {
                        val history = state.events.asReversed().filter { it.id == id }.joinToString("\n\n") {
                            it.recorded.atZone(java.time.ZoneId.systemDefault()).toOffsetDateTime().toString() +
                                "\n${it.channel.label} • ${it.choice.label} • ${it.source.label}"
                        }
                        AlertDialog.Builder(this).setTitle(name(id)).setMessage(history.ifEmpty { "No recorded choices." })
                            .setPositiveButton("Close", null).show()
                        Unit
                    })
                    AlertDialog.Builder(this).setTitle(name(id)).setNegativeButton("Cancel", null)
                        .setItems(options.map { it.first }.toTypedArray()) { _, index -> options[index].second() }.show()
                }
            }
        }
    }

    private fun showRebookingFollowUps(overdueOnly: Boolean = false) {
        if (packageName != "com.salonbook.pro.isolated") return
        val day = java.time.LocalDate.now()
        val names = customerDirectory()
        val visits = bookings.filterNot { isAbsent(it) }.mapNotNull { b ->
            runCatching { PracticeLedger.DiaryVisit(b.id, b.client, java.time.LocalDate.parse(b.date)) }.getOrNull()
        }
        val fallback = prefs.getInt("practice_rebook_days", 42)
        val ledger = PracticeLedger(noBackupFilesDir)
        kotlin.concurrent.thread(name = "practice-follow-ups") {
            val result = runCatching { PracticeLedger.followUps(ledger.read(), visits, names, day, fallback) }.getOrNull()
            runOnUiThread {
                if (isDestroyed || isFinishing) return@runOnUiThread
                if (result == null) { message("Cannot read practice follow-ups."); return@runOnUiThread }
                val overdue = result.filter { it.ready(day) && it.due < day }
                val shown = if (overdueOnly) overdue else result
                val list = ListView(this)
                list.addHeaderView(TextView(this).apply {
                    setTextColor(BoustioDesign.deepTeal)
                    setPadding(dp(18), dp(12), dp(18), dp(12))
                    text = "Overdue ${overdue.size} • Due today ${result.count { it.ready(day) && it.due == day }} • Check diary ${result.count { it.possibleBooking }}" +
                        "\nBased on up to four distinct linked, paid appointment dates. One date uses $fallback days. Attendance is unverified." +
                        "\nA matching name today or later pauses previews. Check the diary for other spellings. No bookings or messages are created." +
                        if (shown.isEmpty()) "\nNo matching follow-ups." else ""
                }, null, false)
                list.adapter = ArrayAdapter(this, android.R.layout.simple_list_item_1, shown.map { item ->
                    val status = when {
                        item.possibleBooking -> "Check diary • possible booking"
                        item.due < day -> "Overdue by ${day.toEpochDay() - item.due.toEpochDay()} days"
                        item.due == day -> "Due today"
                        else -> "Upcoming"
                    }
                    names.getValue(item.id) + " • " + item.id.takeLast(6) + "\n" + status +
                        "\nLast ${item.last} • Suggested ${item.due}\n${item.interval} days • " +
                        if (item.estimated) "Recent pattern" else "Default interval"
                })
                val dialog = AlertDialog.Builder(this).setTitle(if (overdueOnly) "Overdue follow-ups" else "Rebooking follow-ups")
                    .setView(list).setNegativeButton("Close", null)
                    .setPositiveButton(if (overdueOnly) "Show all" else "Overdue") { _, _ -> showRebookingFollowUps(!overdueOnly) }
                    .setNeutralButton("Interval", null).show()
                dialog.getButton(AlertDialog.BUTTON_NEUTRAL).setOnClickListener {
                    val field = EditText(this).apply {
                        inputType = android.text.InputType.TYPE_CLASS_NUMBER
                        setText(fallback.toString())
                    }
                    val editor = AlertDialog.Builder(this).setTitle("Default return interval in days")
                        .setMessage("Used for customers with one paid appointment date.").setView(field)
                        .setNegativeButton("Cancel", null).setPositiveButton("Save", null).show()
                    editor.getButton(AlertDialog.BUTTON_POSITIVE).setOnClickListener {
                        val value = field.text.toString().toIntOrNull()
                        if (value == null || value !in 1..365) field.error = "Use 1 to 365 days"
                        else if (prefs.edit().putInt("practice_rebook_days", value).commit()) {
                            editor.dismiss()
                            dialog.dismiss()
                            showRebookingFollowUps(overdueOnly)
                        } else message("Could not save interval")
                    }
                }
                list.setOnItemClickListener { _, _, position, _ ->
                    val item = shown.getOrNull(position - 1) ?: return@setOnItemClickListener
                    if (!item.ready(day)) {
                        message(if (item.possibleBooking) "Review the diary for a possible booking." else "Follow-up is not due yet.")
                        return@setOnItemClickListener
                    }
                    val rows = readRecords("client_records_v1")
                    val choices = runCatching { ledger.preferences() }.getOrNull()
                    if (choices == null) { message("Preferences unavailable. Preview blocked."); return@setOnItemClickListener }
                    val draft = "Hi Alex, would you like to arrange your next appointment? Please contact us to check availability."
                    val channels = PracticeLedger.MarketingChannel.values().filter { channel ->
                        val contacts = rows.map { it.optString("id") to (it.opt(channel.field) as? String).orEmpty() }
                        choices.audience(setOf(item.id), contacts, channel, draft).previewReady
                    }
                    val summary = if (channels.isEmpty()) "No eligible practice channel. Review marketing preferences."
                        else channels.joinToString(" • ") { it.label } + "\n\nFictional sample\n" + draft
                    AlertDialog.Builder(this).setTitle("Practice follow-up • ${item.due}")
                        .setMessage(summary + "\n\nConsent is unverified. Delivery blocked.")
                        .setPositiveButton("Close", null).show()
                }
            }
        }
    }

    private fun showCampaignCalendar(month: java.time.YearMonth = java.time.YearMonth.now()) {
        if (packageName != "com.salonbook.pro.isolated") return
        val ledger = PracticeLedger(noBackupFilesDir)
        val today = java.time.LocalDate.now()
        val plans = runCatching { ledger.campaigns() }.getOrElse {
            message("Campaign records unavailable. No changes made.")
            return
        }.filter { java.time.YearMonth.from(it.day) == month }
        val results = plans.mapNotNull { it.result }
        val list = ListView(this)
        list.addHeaderView(TextView(this).apply {
            setPadding(dp(18), dp(12), dp(18), dp(12))
            setTextColor(BoustioDesign.deepTeal)
            text = buildString {
                append("Planning dates only. Delivery blocked. No recipients saved.")
                append("\n${plans.count { !it.cancelled && it.result == null }} planned • ${plans.count { it.cancelled }} cancelled • ${results.size} with practice results")
                if (results.isNotEmpty()) {
                    append("\nManual totals • ${results.sumOf { it.reached.toLong() }} reached • ${results.sumOf { it.converted.toLong() }} converted")
                    append("\nRevenue £${results.sumOf { it.revenue }} • Spend £${results.sumOf { it.spend }}")
                    append("\nRevenue less spend £${results.sumOf { it.net }}")
                }
                if (plans.isEmpty()) append("\nNo drafts planned for this month.")
            }
        }, null, false)
        list.adapter = ArrayAdapter(this, android.R.layout.simple_list_item_1, plans.map { p ->
            val status = when {
                p.cancelled -> "Cancelled"
                p.result != null -> "Practice results entered"
                p.day < today -> "Review overdue"
                p.day == today -> "Review today"
                else -> "Planned"
            }
            "${p.day} • $status\n${p.segment.title} • ${p.channel.label}\n${p.draft.take(65)}"
        })
        val calendar = AlertDialog.Builder(this).setTitle("Campaigns • $month").setView(list)
            .setNegativeButton("Close", null).setPositiveButton("New draft", null)
            .setNeutralButton("Month") { _, _ ->
                android.app.DatePickerDialog(this, { _, y, m, _ -> showCampaignCalendar(java.time.YearMonth.of(y, m + 1)) },
                    month.year, month.monthValue - 1, 1).apply {
                    setOnCancelListener { showCampaignCalendar(month) }
                    show()
                }
            }.show()
        fun save(old: PracticeLedger.Campaign?, next: PracticeLedger.Campaign) {
            val saved = runCatching { ledger.saveCampaign(old, next) }.isSuccess
            calendar.dismiss()
            if (!saved) message("Could not save. Check the date and latest campaign status.")
            showCampaignCalendar(if (saved) java.time.YearMonth.from(next.day) else month)
        }
        fun edit(old: PracticeLedger.Campaign?, segment: ShopReports.Segment) {
            val form = LinearLayout(this).apply { orientation = LinearLayout.VERTICAL }
            var day = old?.day ?: maxOf(today, month.atDay(1))
            form.addView(Button(this).apply {
                text = day.toString()
                setOnClickListener {
                    android.app.DatePickerDialog(this@MainActivity, { _, y, m, d ->
                        day = java.time.LocalDate.of(y, m + 1, d)
                        text = day.toString()
                    }, day.year, day.monthValue - 1, day.dayOfMonth).show()
                }
            })
            val channels = PracticeLedger.MarketingChannel.values()
            val channel = Spinner(this).apply {
                adapter = ArrayAdapter(this@MainActivity, android.R.layout.simple_spinner_dropdown_item, channels.map { it.label })
                setSelection(old?.channel?.ordinal ?: 0)
                form.addView(this)
            }
            val body = EditText(this).apply {
                isSaveEnabled = false
                filters = arrayOf(android.text.InputFilter.LengthFilter(500))
                setText(old?.draft ?: prefs.getString("practice_offer_v1_" + segment.name, segment.sample))
                form.addView(this)
            }
            val editor = AlertDialog.Builder(this).setTitle(segment.title)
                .setMessage("Choose a review date. Keep customer details out of drafts. No delivery.")
                .setView(ScrollView(this).apply { addView(form) }).setNegativeButton("Cancel", null)
                .setPositiveButton("Save plan", null).show()
            editor.getButton(AlertDialog.BUTTON_POSITIVE).setOnClickListener {
                val draft = body.text.toString().trim()
                if (draft.isBlank()) body.error = "Enter an offer"
                else if (day < java.time.LocalDate.now()) message("Choose today or later")
                else {
                    editor.dismiss()
                    save(old, PracticeLedger.Campaign(old?.id ?: java.util.UUID.randomUUID().toString(),
                        day, segment, channels[channel.selectedItemPosition], draft))
                }
            }
        }
        fun enterResults(p: PracticeLedger.Campaign) {
            val form = LinearLayout(this).apply { orientation = LinearLayout.VERTICAL }
            fun field(title: String, value: String?, decimal: Boolean = false) = EditText(this).apply {
                hint = title
                inputType = android.text.InputType.TYPE_CLASS_NUMBER or (if (decimal) android.text.InputType.TYPE_NUMBER_FLAG_DECIMAL else 0)
                setText(value.orEmpty())
                form.addView(this)
            }
            val reached = field("People reached", p.result?.reached?.toString())
            val converted = field("People converted", p.result?.converted?.toString())
            val revenue = field("Revenue GBP", p.result?.revenue?.toPlainString(), true)
            val spend = field("Campaign spend GBP", p.result?.spend?.toPlainString(), true)
            val editor = AlertDialog.Builder(this).setTitle("Manual practice results")
                .setMessage("Enter totals for this campaign. Saved figures replace previous totals and stay outside financial reports.")
                .setView(ScrollView(this).apply { addView(form) }).setNegativeButton("Cancel", null)
                .setPositiveButton("Save", null).show()
            editor.getButton(AlertDialog.BUTTON_POSITIVE).setOnClickListener {
                val result = runCatching {
                    PracticeLedger.PromotionResult(reached.text.toString().toInt(), converted.text.toString().toInt(),
                        requireNotNull(DiaryReporting.tillAmount(revenue.text.toString())),
                        requireNotNull(DiaryReporting.tillAmount(spend.text.toString())))
                }.getOrNull()
                if (result == null) message("Check all fields. Conversions cannot exceed reach. Revenue requires a conversion.")
                else { editor.dismiss(); save(p, p.copy(result = result)) }
            }
        }
        calendar.getButton(AlertDialog.BUTTON_POSITIVE).setOnClickListener {
            val segments = ShopReports.Segment.values()
            AlertDialog.Builder(this).setTitle("Choose segment").setItems(segments.map { it.title }.toTypedArray()) { _, i ->
                edit(null, segments[i])
            }.show()
        }
        list.setOnItemClickListener { _, _, position, _ ->
            val p = plans.getOrNull(position - 1) ?: return@setOnItemClickListener
            val actions = mutableListOf<Pair<String, () -> Unit>>()
            if (!p.cancelled) {
                actions.add("Practice audience" to { showAudiencePreview(p.segment, p.draft) })
                if (p.day <= today) actions.add("Manual results" to { enterResults(p) })
                if (p.result == null) {
                    actions.add("Edit or reschedule" to { edit(p, p.segment) })
                    actions.add("Cancel plan" to {
                        AlertDialog.Builder(this).setTitle("Cancel this plan?").setMessage(p.draft)
                            .setNegativeButton("Keep", null).setPositiveButton("Cancel plan") { _, _ ->
                                save(p, p.copy(cancelled = true))
                            }.show()
                        Unit
                    })
                }
            }
            val detail = AlertDialog.Builder(this).setTitle("${p.day} • ${p.channel.label}")
                .setMessage(buildString {
                    append(p.segment.title + "\n" + p.segment.preview(p.draft))
                    if (p.cancelled) append("\nCancelled")
                    p.result?.let {
                        append("\n\nManual practice results\nReached ${it.reached} • Converted ${it.converted}")
                        append("\nConversion " + (it.conversion?.let { rate -> "$rate%" } ?: "Unavailable"))
                        append("\nRevenue £${it.revenue} • Spend £${it.spend}\nRevenue less spend £${it.net}")
                    }
                }).setNegativeButton("Close", null)
            if (actions.isNotEmpty()) detail.setPositiveButton("Actions") { _, _ ->
                AlertDialog.Builder(this).setItems(actions.map { it.first }.toTypedArray()) { _, i -> actions[i].second() }.show()
            }
            detail.show()
        }
    }

    private fun showAudiencePreview(segment: ShopReports.Segment, plannedDraft: String? = null) {
        if (packageName != "com.salonbook.pro.isolated") return
        kotlin.concurrent.thread(name = "practice-audience") {
            val report = runCatching {
                val rows = readRecords("client_records_v1")
                val ids = rows.groupBy { it.optString("id") }.filter { (id, group) ->
                    id.isNotBlank() && group.size == 1 && group.single().optString("name").isNotBlank()
                }.keys
                val ledger = PracticeLedger(noBackupFilesDir)
                val threshold = requireNotNull(DiaryReporting.tillAmount(prefs.getString("practice_vip_threshold_v1", "250.00").orEmpty()))
                val members = ShopReports(PracticeShop(noBackupFilesDir).read())
                    .segments(ledger.read(), ids, java.time.LocalDate.now(), threshold)
                    .getValue(segment).map { it.id }.toSet()
                val choices = ledger.preferences()
                val draft = plannedDraft ?: prefs.getString("practice_offer_v1_" + segment.name, null)
                PracticeLedger.MarketingChannel.values().associateWith { channel ->
                    val contacts = rows.map { it.optString("id") to (it.opt(channel.field) as? String).orEmpty() }
                    choices.audience(members, contacts, channel, draft)
                }
            }.getOrNull()
            runOnUiThread {
                if (isFinishing || isDestroyed) return@runOnUiThread
                if (report == null) { message("Audience unavailable. Delivery remains blocked."); return@runOnUiThread }
                val summary = TextView(this).apply {
                    setTextColor(BoustioDesign.deepTeal)
                    setPadding(dp(20), dp(12), dp(20), dp(16))
                    textSize = 16f
                    text = buildString {
                        append("Practice only • Delivery blocked\nConsent is unverified. No recipient list is saved.")
                        for ((channel, counts) in report) {
                            append("\n\n" + channel.label + " • ${counts.included} of ${counts.total} included")
                            append(when {
                                !counts.draftSaved -> "\nSave an offer draft to prepare this preview."
                                counts.previewReady -> "\nDraft and audience ready for practice review."
                                else -> "\nDraft saved. No matching opt-ins."
                            })
                            append("\nWithdrawn • ${counts.withdrawn}")
                            append("\nUnconfirmed or changed • ${counts.unknown}")
                            append("\nMissing or invalid contact • ${counts.invalid}")
                            append("\nShared contact • ${counts.shared}")
                        }
                        append("\n\nCounts are separate for each channel. Refresh after changing preferences or saving an offer.")
                    }
                }
                AlertDialog.Builder(this).setTitle(segment.title + " • Audience")
                    .setView(ScrollView(this).apply { addView(summary) })
                    .setNeutralButton("Refresh") { _, _ -> showAudiencePreview(segment, plannedDraft) }
                    .setNegativeButton("Close", null).setPositiveButton("Draft offer") { _, _ -> showOfferDraft(segment) }.show()
            }
        }
    }

    private fun showOfferDraft(segment: ShopReports.Segment) {
        if (packageName != "com.salonbook.pro.isolated") return
        val key = "practice_offer_v1_" + segment.name
        val body = EditText(this).apply {
            isSaveEnabled = false
            filters = arrayOf(android.text.InputFilter.LengthFilter(500))
            setText(prefs.getString(key, segment.sample))
        }
        val editor = AlertDialog.Builder(this).setTitle(segment.title + " • Offer draft")
            .setMessage("Use {name} for a sample greeting. Keep customer details out of drafts. Consent is unverified. No recipients or delivery.")
            .setView(body).setNegativeButton("Cancel", null).setPositiveButton("Preview", null)
            .setNeutralButton("Reset", null).show()
        editor.getButton(AlertDialog.BUTTON_NEUTRAL).setOnClickListener { body.setText(segment.sample) }
        editor.getButton(AlertDialog.BUTTON_POSITIVE).setOnClickListener {
            val template = body.text.toString().trim()
            if (template.isEmpty()) {
                body.error = "Enter an offer"
                return@setOnClickListener
            }
            AlertDialog.Builder(this).setTitle("Fictional preview • Alex")
                .setMessage(segment.preview(template) + "\n\nPractice only. Saving stores the template on this device. No offer is activated.")
                .setNegativeButton("Edit", null).setPositiveButton("Save draft") { _, _ ->
                    if (prefs.edit().putString(key, template).commit()) {
                        editor.dismiss()
                        message("Practice draft saved")
                    } else message("Draft could not be saved")
                }.show()
        }
    }

    private fun showCustomerSegments() {
        if (packageName != "com.salonbook.pro.isolated") return
        val key = "practice_vip_threshold_v1"
        val threshold = DiaryReporting.tillAmount(prefs.getString(key, "250.00").orEmpty())
        if (threshold == null || threshold.signum() <= 0) { message("VIP threshold unavailable"); return }
        val directory = customerDirectory()
        val day = java.time.LocalDate.now()
        kotlin.concurrent.thread(name = "customer-segments") {
            val groups = runCatching {
                ShopReports(PracticeShop(noBackupFilesDir).read()).segments(
                    PracticeLedger(noBackupFilesDir).read(), directory.keys, day, threshold)
            }.getOrNull()
            runOnUiThread {
                if (isFinishing || isDestroyed) return@runOnUiThread
                if (groups == null) { message("Cannot read linked purchases."); return@runOnUiThread }
                val segments = ShopReports.Segment.values()
                val list = ListView(this)
                list.addHeaderView(TextView(this).apply {
                    setTextColor(BoustioDesign.deepTeal)
                    setPadding(dp(18), dp(12), dp(18), dp(12))
                    text = "VIP threshold £$threshold • Through $day\nGroups can overlap. Based on linked service and Shop purchases after refunds. Marketing consent is unverified. Delivery blocked."
                }, null, false)
                list.adapter = ArrayAdapter(this, android.R.layout.simple_list_item_1, segments.map {
                    it.title + " • " + groups.getValue(it).size + "\n" + it.rule
                })
                list.setOnItemClickListener { _, _, position, _ ->
                    val segment = segments.getOrNull(position - 1) ?: return@setOnItemClickListener
                    val members = groups.getValue(segment)
                    val detail = AlertDialog.Builder(this).setTitle(segment.title)
                        .setNeutralButton("Audience") { _, _ -> showAudiencePreview(segment) }
                        .setNegativeButton("Close", null).setPositiveButton("Draft offer") { _, _ -> showOfferDraft(segment) }
                    if (members.isEmpty()) detail.setMessage("No matching customers.")
                    else detail.setItems(members.map {
                        directory.getValue(it.id) + " • " + it.id.takeLast(6) + "\nLifetime £" + it.lifetime.setScale(2)
                    }.toTypedArray(), null)
                    detail.show()
                }
                val dialog = AlertDialog.Builder(this).setTitle("Practice customer segments").setView(list)
                    .setNegativeButton("Close", null).setPositiveButton("VIP threshold", null).show()
                dialog.getButton(AlertDialog.BUTTON_POSITIVE).setOnClickListener {
                    val field = EditText(this).apply {
                        inputType = android.text.InputType.TYPE_CLASS_NUMBER or android.text.InputType.TYPE_NUMBER_FLAG_DECIMAL
                        setText(threshold.toPlainString())
                    }
                    val editor = AlertDialog.Builder(this).setTitle("VIP lifetime spend in GBP").setView(field)
                        .setNegativeButton("Cancel", null).setPositiveButton("Save", null).show()
                    editor.getButton(AlertDialog.BUTTON_POSITIVE).setOnClickListener {
                        val amount = DiaryReporting.tillAmount(field.text.toString())
                        if (amount == null || amount.signum() <= 0) field.error = "Enter a positive amount with up to two decimal places"
                        else if (!prefs.edit().putString(key, amount.toPlainString()).commit()) message("Threshold could not be saved")
                        else {
                            editor.dismiss()
                            dialog.dismiss()
                            showCustomerSegments()
                        }
                    }
                }
            }
        }
    }

    private fun showPracticeLoyalty() {
        if (packageName != "com.salonbook.pro.isolated") return
        val directory = customerDirectory()
        val ledger = PracticeLedger(noBackupFilesDir)
        kotlin.concurrent.thread(name = "practice-loyalty") {
            val state = runCatching { ledger.loyalty(directory.keys, java.time.LocalDate.now()) }.getOrNull()
            runOnUiThread {
                if (isFinishing || isDestroyed) return@runOnUiThread
                if (state == null) { message("Cannot read loyalty or purchase history."); return@runOnUiThread }
                val reward = state.reward
                val accounts = state.accounts.sortedBy { directory.getValue(it.id).lowercase() }
                val list = ListView(this)
                list.addHeaderView(TextView(this).apply {
                    setTextColor(BoustioDesign.deepTeal)
                    setPadding(dp(18), dp(12), dp(18), dp(12))
                    text = (reward?.let { "${it.label} • ${it.points} points" } ?: "Set a reward to enable practice redemption.") +
                        "\nOne point per whole £1 of linked service and Shop spending after refunds. Negative balances carry forward." +
                        "\nTap a customer for history. Practice only. No discounts, messages or live rewards." +
                        if (accounts.isEmpty()) "\nNo customers available." else ""
                }, null, false)
                fun name(id: String) = directory.getValue(id) + " • " + id.takeLast(6)
                list.adapter = ArrayAdapter(this, android.R.layout.simple_list_item_1, accounts.map {
                    name(it.id) + "\n${it.balance} points • ${it.history.size} redemptions"
                })
                val dialog = AlertDialog.Builder(this).setTitle("Practice loyalty").setView(list)
                    .setNegativeButton("Close", null).setPositiveButton("Set reward", null).show()
                fun update(action: () -> Unit) {
                    dialog.dismiss()
                    kotlin.concurrent.thread(name = "practice-reward-save") {
                        val saved = runCatching { action() }.isSuccess
                        runOnUiThread {
                            if (!isDestroyed && !isFinishing) {
                                if (!saved) message("No change saved. Review the current balance and reward.")
                                showPracticeLoyalty()
                            }
                        }
                    }
                }
                dialog.getButton(AlertDialog.BUTTON_POSITIVE).setOnClickListener {
                    val form = LinearLayout(this).apply { orientation = LinearLayout.VERTICAL }
                    val label = EditText(this).apply {
                        hint = "Reward description"
                        setSingleLine(true)
                        setText(reward?.label.orEmpty())
                        form.addView(this)
                    }
                    val points = EditText(this).apply {
                        hint = "Points required"
                        inputType = android.text.InputType.TYPE_CLASS_NUMBER
                        setText(reward?.points?.toString().orEmpty())
                        form.addView(this)
                    }
                    val editor = AlertDialog.Builder(this).setTitle("Practice reward").setView(form)
                        .setNegativeButton("Cancel", null).setPositiveButton("Save", null).show()
                    editor.getButton(AlertDialog.BUTTON_POSITIVE).setOnClickListener {
                        val value = runCatching { PracticeLedger.Reward(label.text.toString().trim(), points.text.toString().toInt()) }.getOrNull()
                        if (value == null) message("Use a description of 1–120 characters and 1–999999 points.")
                        else {
                            editor.dismiss()
                            update { ledger.configureReward(value, state.revision) }
                        }
                    }
                }
                list.setOnItemClickListener { _, _, index, _ ->
                    val account = accounts.getOrNull(index - 1) ?: return@setOnItemClickListener
                    val details = AlertDialog.Builder(this).setTitle(name(account.id)).setNegativeButton("Close", null)
                        .setMessage(buildString {
                            append("Earned after refunds • ${account.earned}\nBalance • ${account.balance}")
                            if (reward != null && account.balance < reward.points) append("\n${reward.points - account.balance} more points required")
                            append("\n\nRedemption history")
                            if (account.history.isEmpty()) append("\nNo redemptions")
                            account.history.asReversed().forEach { append("\n${it.date} • ${it.reward.label} • −${it.reward.points}") }
                        })
                    if (reward != null && account.balance >= reward.points) details.setPositiveButton("Redeem") { _, _ ->
                        AlertDialog.Builder(this).setTitle("Confirm practice redemption")
                            .setMessage("${name(account.id)}\n${reward.label} • ${reward.points} points\nRemaining balance • ${account.balance - reward.points}")
                            .setNegativeButton("Cancel", null).setPositiveButton("Confirm") { _, _ ->
                                update { ledger.redeem(account.id, state.revision, java.time.LocalDate.now()) }
                            }.show()
                    }
                    details.show()
                }
            }
        }
    }

    private fun showCustomerPurchases() {
        if (packageName != "com.salonbook.pro.isolated") return
        val directory = customerDirectory()
        val today = java.time.LocalDate.now()
        kotlin.concurrent.thread(name = "customer-purchases") {
            val report = runCatching {
                ShopReports(PracticeShop(noBackupFilesDir).read()).purchases(
                    PracticeLedger(noBackupFilesDir).read(), directory.keys, today)
            }.getOrNull()
            runOnUiThread {
                if (isFinishing || isDestroyed) return@runOnUiThread
                if (report == null) { message("Purchase history unavailable. Check practice records."); return@runOnUiThread }
                val (customers, excluded) = report
                fun money(n: java.math.BigDecimal) = "£" + n.setScale(2).toPlainString()
                fun name(id: String) = directory.getValue(id) + " • " + id.takeLast(6)
                val list = ListView(this)
                list.addHeaderView(TextView(this).apply {
                    setTextColor(BoustioDesign.deepTeal)
                    setPadding(dp(18), dp(12), dp(18), dp(12))
                    text = "Lifetime revenue after refunds through $today\nEach appointment counts once on its first payment date.\nUnlinked or unavailable orders excluded • $excluded\n" +
                        if (customers.isEmpty()) "Select a customer when recording a practice sale or service payment."
                        else "Tap a customer to review purchases and refunds."
                }, null, false)
                list.adapter = ArrayAdapter(this, android.R.layout.simple_list_item_1, customers.map {
                    name(it.id) + "\nLifetime " + money(it.lifetime) + " • ${it.orders.size} orders" +
                        "\nServices " + money(it.services) + " • Shop " + money(it.retail)
                })
                list.setOnItemClickListener { _, _, index, _ ->
                    val customer = customers.getOrNull(index - 1) ?: return@setOnItemClickListener
                    val details = ListView(this)
                    details.adapter = ArrayAdapter(this, android.R.layout.simple_list_item_1, customer.orders.map { order ->
                        buildString {
                            append(order.day.toString() + " • " + (if (order.retail) "Shop" else "Service") + " • Net " + money(order.net))
                            append("\n" + order.description + "\nPaid " + money(order.gross))
                            order.refunds.forEach { append("\nRefund ${it.date} • " + money(it.cash + it.card)) }
                        }
                    })
                    AlertDialog.Builder(this).setTitle(name(customer.id)).setView(details).setPositiveButton("Close", null).show()
                }
                AlertDialog.Builder(this).setTitle("Practice purchases").setView(list).setPositiveButton("Close", null).show()
            }
        }
    }

    private fun showCustomerRetention(inactiveOnly: Boolean = false) {
        if (packageName != "com.salonbook.pro.isolated") return
        val directory = customerDirectory()
        val day = java.time.LocalDate.now()
        kotlin.concurrent.thread(name = "customer-retention") {
            val result = runCatching {
                PracticeLedger.retention(PracticeLedger(noBackupFilesDir).read(), directory.keys, day)
            }.getOrNull()
            runOnUiThread {
                if (isFinishing || isDestroyed) return@runOnUiThread
                if (result == null) { message("Customer report unavailable. Check practice receipts."); return@runOnUiThread }
                val list = ListView(this)
                val shown = if (inactiveOnly) result.inactive.sortedBy { it.last } else result.customers
                list.addHeaderView(TextView(this).apply {
                    setTextColor(BoustioDesign.deepTeal)
                    setPadding(dp(18), dp(12), dp(18), dp(12))
                    text = buildString {
                        append("${result.start} to $day • 90 days")
                        append("\nActive ${result.active} • Returning ${result.returning} (${result.percent(result.returning, result.active)})")
                        append("\nRetained from prior 90 days ${result.retained} of ${result.previous} (${result.percent(result.retained, result.previous)})")
                        append("\nInactive for 90+ days • ${result.inactive.size}")
                        append("\nAverage lifetime service value " + (result.average?.let { "£$it" } ?: "Unavailable"))
                        append("\n\nReturning customers have orders on at least two dates, including one in this period. Each appointment counts on its first payment date. Values include later instalments and refunds. Fully refunded orders and Shop sales are excluded.")
                        append("\nUnlinked or unavailable orders excluded • ${result.excluded}")
                        if (shown.isEmpty()) append("\nNo matching customers. Link customers when saving practice receipts.")
                    }
                }, null, false)
                list.adapter = ArrayAdapter(this, android.R.layout.simple_list_item_1, shown.map {
                    directory.getValue(it.id) + " • " + it.id.takeLast(6) +
                        "\nLifetime £${it.value.setScale(2)} • ${it.days} order days\nLast order ${it.last}"
                })
                AlertDialog.Builder(this).setTitle(if (inactiveOnly) "Inactive customers" else "Customer retention")
                    .setView(list).setNegativeButton("Close", null)
                    .setPositiveButton(if (inactiveOnly) "All customers" else "Inactive only") { _, _ ->
                        showCustomerRetention(!inactiveOnly)
                    }.show()
            }
        }
    }

    private fun showFinancialDashboard() {
        if (packageName != "com.salonbook.pro.isolated") return
        val now = java.time.ZonedDateTime.now().withNano(0)
        kotlin.concurrent.thread(name = "financial-dashboard") {
            val data = runCatching {
                ShopReports(PracticeShop(noBackupFilesDir).read()).dashboard(PracticeLedger(noBackupFilesDir), now)
            }.getOrNull()
            runOnUiThread {
                if (isFinishing || isDestroyed) return@runOnUiThread
                if (data == null) { message("Dashboard unavailable. Check practice records and device time."); return@runOnUiThread }
                val plan = data.plan
                val current = data.trend.current
                val form = LinearLayout(this).apply {
                    orientation = LinearLayout.VERTICAL
                    setBackgroundColor(android.graphics.Color.WHITE)
                    setPadding(dp(20), dp(8), dp(20), dp(16))
                }
                fun money(n: java.math.BigDecimal?) = if (n == null) "Unavailable" else
                    (if (n.signum() < 0) "−£" else "£") + n.abs().setScale(2).toPlainString()
                fun line(label: String, heading: Boolean = false) {
                    form.addView(TextView(this).apply {
                        text = label
                        textSize = if (heading) 18f else 15f
                        setTextColor(if (heading) BoustioDesign.deepTeal else BoustioDesign.ink)
                        if (heading) setTypeface(typeface, android.graphics.Typeface.BOLD)
                        setPadding(0, dp(if (heading) 14 else 5), 0, dp(3))
                    })
                }
                fun bar(ratio: Double) {
                    form.addView(ProgressBar(this, null, android.R.attr.progressBarStyleHorizontal).apply {
                        max = 1000
                        progress = (ratio.coerceIn(0.0, 1.0) * max).toInt()
                        progressTintList = android.content.res.ColorStateList.valueOf(BoustioDesign.teal)
                        progressBackgroundTintList = android.content.res.ColorStateList.valueOf(android.graphics.Color.rgb(220, 238, 237))
                        importantForAccessibility = View.IMPORTANT_FOR_ACCESSIBILITY_NO
                    }, LinearLayout.LayoutParams(-1, dp(12)))
                }
                val dialog = AlertDialog.Builder(this).setTitle("Practice finances")
                    .setView(ScrollView(this).apply { addView(form) }).setNegativeButton("Close", null)
                    .setPositiveButton("Refresh") { _, _ -> showFinancialDashboard() }.create()
                fun link(label: String, open: () -> Unit) {
                    form.addView(Button(this).apply {
                        text = label
                        isAllCaps = false
                        setTextColor(android.graphics.Color.WHITE)
                        backgroundTintList = android.content.res.ColorStateList.valueOf(BoustioDesign.deepTeal)
                        setOnClickListener { dialog.dismiss(); open() }
                    })
                }
                line("Net sales • " + money(plan.actual), true)
                line(current.activity.range.label() + " • " + now.toLocalTime())
                line("Services " + money(current.activity.appointments) + " • Shop " + money(current.activity.retail))
                line("Change from last month to date " + money(data.trend.revenueChange))
                if (data.progress == null) line("No monthly target set") else {
                    line("${data.progress}% of " + money(plan.goal))
                    bar(data.progress.toDouble() / 100)
                    line(if (plan.remaining?.signum() == 0) "Target reached" else money(plan.remaining) + " remaining")
                }
                line("Projected sales " + money(plan.revenue) + " • Projected profit " + money(plan.profit))
                link("Forecast and target") { showMonthlyForecast() }
                line("Profit or loss to date", true)
                line("With estimated staff costs " + money(current.afterStaff))
                current.margin?.let { line("Estimated margin $it%") }
                line("With paid payroll instead " + money(current.afterPayroll))
                if (current.afterStaff == null || current.afterPayroll == null)
                    line("Unavailable figures need cost records, staff activity or payroll payments.")
                link("Profit breakdown") { showProfitability() }
                line("Unpaid commitments", true)
                line("Overdue " + money(data.overdue))
                line("Today through ${plan.day.plusDays(14)} • " + money(data.upcoming))
                data.pending.take(3).forEach { line("${it.due} • ${it.description} • " + money(it.amount)) }
                link("Payments and reminders (${data.pending.size})") { showFinancialOverview() }
                line("Net sales by month", true)
                line("Through the same day or month end. Bars show size. Negative totals mean refunds exceeded sales.")
                data.trend.rows.asReversed().forEach { row ->
                    val value = row.activity.netReceipts
                    line(row.activity.range.label() + " • " + money(value))
                    bar(if (data.peak.signum() == 0) 0.0 else value.abs().toDouble() / data.peak.toDouble())
                }
                line("Practice estimates exclude tax and overtime adjustments. Today is still in progress.")
                dialog.show()
            }
        }
    }

    private fun showMonthlyForecast() {
        if (packageName != "com.salonbook.pro.isolated") return
        val ledger = PracticeLedger(noBackupFilesDir)
        val now = java.time.ZonedDateTime.now()
        val month = java.time.YearMonth.from(now)
        kotlin.concurrent.thread(name = "monthly-forecast") {
            val plan = runCatching { ShopReports(PracticeShop(noBackupFilesDir).read()).forecast(ledger, now) }.getOrNull()
            runOnUiThread {
                if (isFinishing || isDestroyed) return@runOnUiThread
                if (plan == null) { message("Forecast unavailable. Check saved records and device time."); return@runOnUiThread }
                fun money(value: java.math.BigDecimal?) = if (value == null) "Unavailable" else
                    (if (value.signum() < 0) "−£" else "£") + value.abs().setScale(2).toPlainString()
                val view = TextView(this).apply {
                    setPadding(dp(20), dp(12), dp(20), dp(16))
                    setTextColor(BoustioDesign.deepTeal)
                    textSize = 16f
                    text = buildString {
                        append("Net sales through ${plan.day} • " + money(plan.actual))
                        append("\nProjected month-end sales " + money(plan.revenue))
                        if (plan.goal == null) append("\nNo target for $month") else {
                            append("\nMonthly target " + money(plan.goal))
                            if (plan.remaining?.signum() == 0) append("\nTarget reached") else {
                                append("\nStill needed " + money(plan.remaining))
                                if (plan.dailyGoal != null) append("\nPer day from tomorrow " + money(plan.dailyGoal))
                            }
                            append("\nProjected sales minus target " + money(plan.revenue - plan.goal))
                        }
                        append("\n\nExpenses due excluding payroll " + money(plan.overhead))
                        append(if (plan.scheduledPayroll) "\nScheduled payroll " else "\nProjected hourly wages ")
                        append(money(plan.labour))
                        append(if (plan.scheduledPayroll) "\nShop costs so far " else "\nShop costs and commission so far ")
                        append(money(plan.variableCosts))
                        append("\nProjected profit " + money(plan.profit))
                        append("\nBreak-even net sales " + money(plan.breakEven))
                        if (plan.fixed == null) append("\nCheck staff activity and hourly rates.")
                        if (plan.variableCosts == null) append("\nCheck product costs, returns and applicable commission rates.")
                        if (plan.breakEven == null) append("\nBreak-even requires complete costs and positive sales and contribution.")
                        append("\n\nPractice estimate. Today's partial sales count as one full day. The forecast assumes the same calendar-day pace and sales mix. Expenses due this month count once, paid or unpaid.")
                        append(if (plan.scheduledPayroll) " Scheduled payroll replaces all attendance and commission estimates."
                            else " Wages follow attendance pace. Commission varies with sales.")
                        append(" Break-even treats monthly wages and overheads as fixed. Check for unrecorded costs. Excludes tax and overtime adjustments.")
                    }
                }
                AlertDialog.Builder(this).setTitle("Forecast • $month").setView(ScrollView(this).apply { addView(view) })
                    .setNegativeButton("Close", null).setPositiveButton("Set target") { _, _ ->
                        val field = EditText(this).apply {
                            inputType = android.text.InputType.TYPE_CLASS_NUMBER or android.text.InputType.TYPE_NUMBER_FLAG_DECIMAL
                            hint = "Net revenue in GBP"
                            setText(plan.goal?.toPlainString().orEmpty())
                            isSaveEnabled = false
                        }
                        val editor = AlertDialog.Builder(this).setTitle("Revenue target • $month")
                            .setMessage("Services and Shop sales after refunds. Clear to remove this month's target.")
                            .setView(field).setNegativeButton("Cancel", null).setPositiveButton("Save", null).show()
                        editor.getButton(AlertDialog.BUTTON_POSITIVE).setOnClickListener {
                            val raw = field.text.toString().trim()
                            val amount = DiaryReporting.tillAmount(raw)
                            if (raw.isNotEmpty() && (amount == null || amount.signum() <= 0))
                                field.error = "Enter a positive amount with up to two decimal places"
                            else if (runCatching { ledger.setBusinessGoal(month, amount) }.isFailure)
                                message("Could not save target")
                            else {
                                editor.dismiss()
                                showMonthlyForecast()
                            }
                        }
                    }.show()
            }
        }
    }

    private fun showProfitability(period: Int = 2) {
        if (packageName != "com.salonbook.pro.isolated") return
        val now = java.time.ZonedDateTime.now().withNano(0)
        kotlin.concurrent.thread(name = "practice-profitability") {
            val trend = runCatching {
                ShopReports(PracticeShop(noBackupFilesDir).read()).profitTrend(PracticeLedger(noBackupFilesDir), now, period)
            }.getOrNull()
            runOnUiThread {
                if (isFinishing || isDestroyed) return@runOnUiThread
                if (trend == null) { message("Profitability unavailable. Check saved records and device time."); return@runOnUiThread }
                val report = trend.current
                val range = report.activity.range
                fun money(n: java.math.BigDecimal?) = if (n == null) "Unavailable" else
                    (if (n.signum() < 0) "−£" else "£") + n.abs().setScale(2).toPlainString()
                val view = TextView(this).apply {
                    setPadding(dp(20), dp(12), dp(20), dp(16))
                    setTextColor(BoustioDesign.deepTeal)
                    textSize = 16f
                    text = buildString {
                        append(range.label() + "\nAs of $now")
                        append("\n\nNet services " + money(report.activity.appointments))
                        append("\nNet Shop sales " + money(report.activity.retail))
                        append("\nTotal after refunds " + money(report.activity.netReceipts))
                        append("\nShop cost of sales " + money(report.productCosts))
                        if (report.missingLines > 0) append("\nMissing costs on ${report.missingLines} Shop lines")
                        append("\nPaid expenses excluding payroll " + money(report.otherExpenses))
                        append("\nBefore staff " + money(report.beforeStaff))
                        append("\n\nUsing staff estimates")
                        append("\nKnown wages " + money(report.staff.wages))
                        append("\nKnown commission " + money(report.staff.commission.estimated))
                        if (!report.hasStaff) append("\nNo staff activity recorded")
                        if (report.staff.missingSeconds > 0) append("\nMissing hourly rates for ${report.staff.missingSeconds} seconds")
                        if (report.staff.commission.missing > 0) append("\nMissing commission rates on ${report.staff.commission.missing} receipts")
                        append("\nEstimated profit " + money(report.afterStaff))
                        report.margin?.let { append("\nEstimated margin $it%") }
                        append("\n\nUsing paid payroll instead")
                        if (report.payroll.signum() == 0) append("\nNo payroll payments recorded")
                        else append("\nPaid payroll " + money(report.payroll) + "\nEstimated profit " + money(report.afterPayroll))
                        append("\n\nChange from " + trend.previous.activity.range.label())
                        append("\nRevenue " + money(trend.revenueChange))
                        append("\nProfit using staff estimates " + money(trend.staffChange))
                        append("\nProfit using paid payroll " + money(trend.payrollChange))
                        append("\n\nSix periods through the matching calendar day or period end. Today is still in progress.")
                        trend.rows.forEach { row ->
                            append("\n\n" + row.activity.range.label())
                            append("\nRevenue " + money(row.activity.netReceipts))
                            append("\nStaff estimate basis " + money(row.afterStaff))
                            append("\nPaid payroll basis " + money(row.afterPayroll))
                        }
                        append("\n\nPractice figures use recorded payments and product costs at sale. Supplier payments are excluded. Staff estimates include open shifts and assigned commission only. Check attendance coverage. No tax or overtime adjustments. Save the six-period CSV privately. Blank values mean unavailable.")
                    }
                }
                AlertDialog.Builder(this).setTitle("Practice profitability")
                    .setView(ScrollView(this).apply { addView(view) })
                    .setNeutralButton("Save CSV") { _, _ ->
                        savePracticeStatement(trend.csv(), "practice-profit-loss-${range.start}-${now.toLocalDate()}.csv")
                    }
                    .setNegativeButton("Close", null).setPositiveButton("Period") { _, _ ->
                        AlertDialog.Builder(this).setItems(arrayOf("Today", "Week to date", "Month to date", "Year to date")) { _, p ->
                            showProfitability(p)
                        }.show()
                    }.show()
            }
        }
    }

    private fun showStaffCosts(period: Int = 2) {
        if (packageName != "com.salonbook.pro.isolated") return
        val now = java.time.ZonedDateTime.now().withNano(0)
        val range = requireNotNull(DiaryReporting.window(now.toLocalDate().toString(), period))
        val staff = readRecords("staff").groupBy { it.optString("id") }
        kotlin.concurrent.thread(name = "staff-costs") {
            val costs = runCatching { PracticeLedger(noBackupFilesDir).staffCosts(range, now) }.getOrNull()
            runOnUiThread {
                if (isDestroyed || isFinishing) return@runOnUiThread
                if (costs == null) { message("Staff costs unavailable. Check records and device time."); return@runOnUiThread }
                fun summary(c: PracticeLedger.StaffCost) = buildString {
                    append("Known wages £${c.wages} • Commission £${c.commission.estimated}")
                    if (c.missingSeconds > 0) append("\nNo hourly rate for ${c.missingSeconds / 3600}h ${c.missingSeconds / 60 % 60}m ${c.missingSeconds % 60}s")
                    if (c.commission.missing > 0) append("\nMissing rates on ${c.commission.missing} receipt(s)")
                    append(if (c.combined == null) "\nIncomplete estimate" else "\nCombined £${c.combined}")
                }
                val rows = costs.values
                val total = PracticeLedger.StaffCost(rows.sumOf { it.wages }, rows.sumOf { it.missingSeconds },
                    PracticeLedger.Commission(rows.sumOf { it.commission.estimated }, rows.sumOf { it.commission.missing }))
                val list = ListView(this)
                list.addHeaderView(TextView(this).apply {
                    setPadding(dp(18), dp(12), dp(18), dp(12))
                    setTextColor(BoustioDesign.deepTeal)
                    text = range.label() + "\nThrough $now • Includes open shifts\n" +
                        (if (rows.isEmpty()) "No hours or commission activity" else summary(total)) +
                        "\nPractice estimates exclude tax and overtime adjustments. Set rates in Staff attendance."
                }, null, false)
                list.adapter = ArrayAdapter(this, android.R.layout.simple_list_item_1, costs.map { (id, cost) ->
                    (staff[id]?.singleOrNull()?.optString("name") ?: "Unavailable staff") + " • " + id.takeLast(6) + "\n" + summary(cost)
                })
                AlertDialog.Builder(this).setTitle("Practice staff costs").setView(list)
                    .setNegativeButton("Close", null).setPositiveButton("Period") { _, _ ->
                        AlertDialog.Builder(this).setItems(arrayOf("Today", "This week", "This month", "This year")) { _, p ->
                            showStaffCosts(p)
                        }.show()
                    }.show()
            }
        }
    }

    private fun showTimesheet(id: String, employee: String, range: DiaryReporting.Window,
                              now: java.time.ZonedDateTime) {
        if (packageName != "com.salonbook.pro.isolated") return
        val field = EditText(this).apply {
            hint = "Hourly rate in GBP"
            inputType = android.text.InputType.TYPE_CLASS_NUMBER or android.text.InputType.TYPE_NUMBER_FLAG_DECIMAL
            isSaveEnabled = false
        }
        val editor = AlertDialog.Builder(this).setTitle(employee)
            .setMessage(range.label() + "\nOne rate applies to all worked time for this preview only. Leave blank to omit wages. Enter 0 for commission only.")
            .setView(field).setNegativeButton("Cancel", null).setPositiveButton("Preview", null)
            .setNeutralButton("Saved rates", null).show()
        fun previewSheet(savedRates: Boolean) {
            val raw = if (savedRates) "" else field.text.toString().trim()
            val hourly = DiaryReporting.tillAmount(raw)
            if (raw.isNotEmpty() && hourly == null) {
                field.error = "Enter a non-negative amount with up to two decimal places"
                return
            }
            editor.dismiss()
            kotlin.concurrent.thread(name = "practice-timesheet") {
                val sheet = runCatching { PracticeLedger(noBackupFilesDir).timesheet(id, range, now, hourly, savedRates) }.getOrNull()
                runOnUiThread {
                    if (isFinishing || isDestroyed) return@runOnUiThread
                    if (sheet == null) { message("Timesheet unavailable. Refresh attendance and try again."); return@runOnUiThread }
                    fun amount(value: java.math.BigDecimal?) = value?.let { "£" + it.toPlainString() } ?: "Unavailable"
                    fun duration(s: Long) = "${s / 3600}h ${s / 60 % 60}m ${s % 60}s"
                    val preview = buildString {
                        append(employee + "\n" + PracticeLedger.staffReference(id) + "\n" + range.label())
                        append("\nAttendance through " + now.withNano(0).toString())
                        if (sheet.hours.state != PracticeLedger.Duty.OFF) append("\nOpen shift included")
                        append("\nWorked " + duration(sheet.hours.worked) + " • Breaks " + duration(sheet.hours.paused))
                        append("\n" + (if (savedRates) "Saved rates" else "Hourly rate " + amount(hourly)) + " • Wages " + amount(sheet.wages))
                        if (savedRates && sheet.wages == null) append("\nSome worked time has no saved rate.")
                        append("\nKnown commission " + amount(sheet.commission.estimated))
                        if (sheet.commission.missing > 0) append("\nMissing rates on ${sheet.commission.missing} receipt(s)")
                        append("\nCombined estimate " + amount(sheet.combined))
                        append("\n\nPractice only. No tax, overtime adjustments or payments. CSV includes daily seconds and these financial totals. Save privately.")
                    }
                    AlertDialog.Builder(this).setTitle("Timesheet estimate").setMessage(preview)
                        .setNegativeButton("Cancel", null).setPositiveButton("Save CSV") { _, _ ->
                            savePracticeStatement(sheet.csv, "practice-timesheet-${range.start}.csv")
                        }.show()
                }
            }
        }
        editor.getButton(AlertDialog.BUTTON_NEUTRAL).setOnClickListener { previewSheet(true) }
        editor.getButton(AlertDialog.BUTTON_POSITIVE).setOnClickListener { previewSheet(false) }
    }

    private fun showAttendance(period: Int = 0) {
        if (packageName != "com.salonbook.pro.isolated") return
        val staff = readRecords("staff").groupBy { it.optString("id") }
            .filter { (id, records) -> id.isNotBlank() && id != PracticeShop.RETAIL && records.size == 1 }
        val ledger = PracticeLedger(noBackupFilesDir)
        val now = java.time.ZonedDateTime.now()
        val range = requireNotNull(DiaryReporting.window(now.toLocalDate().toString(), period))
        val format = java.time.format.DateTimeFormatter.ofPattern("dd MMM HH:mm:ss")
        kotlin.concurrent.thread(name = "attendance-report") {
            val report = runCatching { ledger.hours(range, now.zone, now.toEpochSecond()) }.getOrNull()
            runOnUiThread {
                if (isDestroyed || isFinishing) return@runOnUiThread
                if (report == null) {
                    message("Attendance unavailable. Check the device clock and saved records.")
                    return@runOnUiThread
                }
                fun duration(s: Long) = "${s / 3600}h ${s / 60 % 60}m ${s % 60}s"
                val ids = (staff.keys + report.keys).toList()
                fun name(id: String) = (staff[id]?.single()?.optString("name") ?: "Former or unavailable staff") + " • " + id.takeLast(6)
                val list = ListView(this)
                list.addHeaderView(TextView(this).apply {
                    setTextColor(BoustioDesign.deepTeal)
                    setPadding(dp(18), dp(12), dp(18), dp(12))
                    text = range.label() + "\nAs of " + now.format(format) + " • " + now.zone.id +
                        "\nIncludes open shifts through this time. Breaks are excluded from work." +
                        if (ids.isEmpty()) "\nNo staff available." else "\nTap an employee for attendance or a timesheet."
                }, null, false)
                list.adapter = ArrayAdapter(this, android.R.layout.simple_list_item_1, ids.map { id ->
                    val row = report[id] ?: PracticeLedger.Hours()
                    val since = if (row.revision == 0) "" else " since " +
                        java.time.Instant.ofEpochSecond(row.since).atZone(now.zone).format(format)
                    name(id) + "\n" + row.state.label + since +
                        "\nWorked " + duration(row.worked) + " • Breaks " + duration(row.paused)
                })
                val dialog = AlertDialog.Builder(this).setTitle("Practice attendance").setView(list)
                    .setNegativeButton("Close", null).setNeutralButton("Refresh") { _, _ -> showAttendance(period) }
                    .setPositiveButton("Period") { _, _ ->
                        AlertDialog.Builder(this).setItems(arrayOf("Today", "This week", "This month", "This year")) { _, p ->
                            showAttendance(p)
                        }.show()
                    }.show()
                list.setOnItemClickListener { _, _, position, _ ->
                    val id = ids.getOrNull(position - 1) ?: return@setOnItemClickListener
                    val row = report[id] ?: PracticeLedger.Hours()
                    val actions = when {
                        id !in staff && row.state == PracticeLedger.Duty.OFF -> emptyList()
                        id !in staff -> listOf("Clock out" to PracticeLedger.Duty.OFF)
                        row.state == PracticeLedger.Duty.OFF -> listOf("Clock in" to PracticeLedger.Duty.WORK)
                        else -> listOf(
                            if (row.state == PracticeLedger.Duty.WORK) "Start break" to PracticeLedger.Duty.BREAK
                            else "End break" to PracticeLedger.Duty.WORK,
                            "Clock out" to PracticeLedger.Duty.OFF)
                    }
                    AlertDialog.Builder(this).setTitle(name(id)).setNegativeButton("Cancel", null)
                        .setItems((actions.map { it.first } + "Timesheet & pay estimate" + "Hourly rate history").toTypedArray()) { _, choice ->
                            if (choice > actions.size) {
                                showHourlyHistory(id, name(id), id in staff)
                                return@setItems
                            }
                            if (choice == actions.size) {
                                showTimesheet(id, name(id), range, now)
                                return@setItems
                            }
                            kotlin.concurrent.thread(name = "attendance-save") {
                                val saved = runCatching {
                                    ledger.punch(id, row.revision, actions[choice].second, java.time.Instant.now().epochSecond)
                                }.isSuccess
                                runOnUiThread {
                                    if (!isFinishing && !isDestroyed) {
                                        if (!saved) message("Attendance unchanged. Check the latest status and device time.")
                                        dialog.dismiss()
                                        showAttendance(period)
                                    }
                                }
                            }
                        }.show()
                }
            }
        }
    }

    private fun showEmployeePerformance(period: Int = 2) {
        if (packageName != "com.salonbook.pro.isolated") return
        val ledger = PracticeLedger(noBackupFilesDir)
        val staff = readRecords("staff").filter { it.optString("id").isNotBlank() }
        val directory = staff.groupBy { it.optString("id") }
        val date = today()
        val range = requireNotNull(DiaryReporting.window(date, period))
        val previous = requireNotNull(DiaryReporting.window(range.start.minusDays(1).toString(), period))
        val entries = bookings.map { DiaryReporting.Entry(it.date, it.price, it.staffId) }
        kotlin.concurrent.thread(name = "employee-performance") {
            val data = runCatching {
                val receipts = ledger.read()
                val payments = PracticeLedger.totals(receipts, range).associateBy { it.staffId }
                val commissions = PracticeLedger.commissions(receipts, range)
                val scheduled = DiaryReporting.byStaff(entries, date, period).associate { it.staffId to it.summary }
                val prior = PracticeLedger.totals(receipts, previous).associateBy { it.staffId }
                Triple(payments, commissions, scheduled) to prior
            }.getOrNull()
            val targets = runCatching { ledger.targets(period) }.getOrNull()
            val rates = runCatching { ledger.rates() }.getOrNull()
            runOnUiThread {
                if (isFinishing || isDestroyed) return@runOnUiThread
                if (data == null) { message("Employee report unavailable. Check practice receipts."); return@runOnUiThread }
                val (payments, estimates, scheduled) = data.first
                val prior = data.second
                val zero = java.math.BigDecimal.ZERO
                fun money(n: java.math.BigDecimal) = (if (n.signum() < 0) "−£" else "£") + n.abs().setScale(2).toPlainString()
                val ids = (directory.keys + payments.keys + scheduled.keys + prior.keys).sortedByDescending { payments[it]?.net ?: zero }
                val list = ListView(this)
                val header = TextView(this).apply {
                    setTextColor(BoustioDesign.deepTeal)
                    setPadding(dp(18), dp(12), dp(18), dp(12))
                    textSize = 15f
                    text = buildString {
                        append(range.label())
                        append("\nNet service revenue compared with the full previous period • " + previous.label())
                        append(if (targets == null) "\nTargets unavailable." else "\nTap a current employee to change their recurring target.")
                        append("\nScheduled values use appointment dates. Receipts and refunds use transaction dates.")
                        append("\nCommission uses the rate saved with each appointment receipt. Refunds reverse that estimate. Retail and unassigned receipts are excluded. No payroll payments are made.")
                        append(if (rates == null) "\nRate settings unavailable." else "\nTap a current employee to set a rate for new receipts.")
                        if (ids.isEmpty()) append("\nNo staff or activity in this period.")
                    }
                }
                list.addHeaderView(header, null, false)
                fun name(id: String): String = when {
                    id.isBlank() -> "Unassigned"
                    directory[id]?.size != 1 -> "Unavailable staff • ${id.takeLast(6)}"
                    else -> directory.getValue(id).single().optString("name").ifBlank { "Staff" } + " • " + id.takeLast(6)
                }
                val labels = ids.map { id ->
                    val sales = payments[id]
                    val estimate = estimates[id]
                    val diary = scheduled[id]
                    buildString {
                        append(name(id))
                        append("\nScheduled: ${diary?.count ?: 0} • ${money(diary?.total ?: zero)}")
                        if ((diary?.unknown ?: 0) > 0) append(" • ${diary?.unknown} missing prices")
                        append("\nReceipts: ${sales?.count ?: 0} • Net ${money(sales?.net ?: zero)}")
                        val net = sales?.net ?: zero
                        val last = prior[id]?.net ?: zero
                        append("\nPrevious net ${money(last)} • Change ${money(net - last)}")
                        if (directory[id]?.size == 1 && targets != null) {
                            val target = targets[id]
                            if (target == null) append("\nTarget not set") else {
                                val gap = target - net
                                append("\nTarget ${money(target)} • ")
                                append(when {
                                    gap.signum() > 0 -> "${money(gap)} remaining"
                                    gap.signum() < 0 -> "${money(gap.abs())} above target"
                                    else -> "Target met"
                                })
                            }
                        }
                        if (sales != null) {
                            append("\nCash ${money(sales.cash)} • Card ${money(sales.card)}")
                            append("\nRefunds ${money(sales.cashRefunds + sales.cardRefunds)}")
                        }
                        if (id.isNotBlank()) {
                            if (directory[id]?.size == 1 && rates != null)
                                append("\nNew receipt rate: " + (rates[id]?.let { "${it.toPlainString()}%" } ?: "Not set"))
                            if (estimate != null) {
                                if (estimate.missing == 0) append("\nCommission estimate: ${money(estimate.estimated)}")
                                else append("\nPartial estimate: ${money(estimate.estimated)} • ${estimate.missing} receipt(s) without rates")
                            }
                        }
                    }
                }
                list.adapter = ArrayAdapter(this, android.R.layout.simple_list_item_1, labels)
                val periods = arrayOf("Today", "This week", "This month", "This year")
                val dialog = AlertDialog.Builder(this).setTitle("Practice • ${periods[period]}").setView(list)
                    .setNeutralButton("Statement", null)
                    .setNegativeButton("Close", null).setPositiveButton("Change period") { _, _ ->
                        AlertDialog.Builder(this).setTitle("Employee performance").setItems(periods) { _, choice ->
                            showEmployeePerformance(choice)
                        }.show()
                    }.show()
                dialog.getButton(AlertDialog.BUTTON_NEUTRAL).setOnClickListener {
                    val eligible = ids.filter { directory[it]?.size == 1 && it in estimates && it in payments }
                    if (eligible.isEmpty()) {
                        message("No current employees with receipts or refunds in this period.")
                        return@setOnClickListener
                    }
                    AlertDialog.Builder(this).setTitle("Choose employee").setItems(eligible.map { name(it) }.toTypedArray()) { _, position ->
                        val id = eligible[position]
                        val csv = PracticeLedger.statementCsv(id, range, payments.getValue(id), estimates.getValue(id))
                        AlertDialog.Builder(this).setTitle("Practice statement")
                            .setMessage(range.label() + "\n" + labels[ids.indexOf(id)] +
                                "\n\nCSV includes receipt totals and estimated commission only. Employee reference " +
                                PracticeLedger.staffReference(id) + ". Save privately. No payroll payment is made.")
                            .setNegativeButton("Cancel", null).setPositiveButton("Save CSV") { _, _ ->
                                savePracticeStatement(csv, "practice-commission-${range.start}.csv")
                            }.show()
                    }.show()
                }
                list.setOnItemClickListener { _, _, index, _ ->
                    val id = ids.getOrNull(index - 1) ?: return@setOnItemClickListener
                    if (id.isBlank() || directory[id]?.size != 1) return@setOnItemClickListener
                    val options = mutableListOf<String>()
                    if (targets != null) options.add("Net revenue target")
                    if (rates != null) options.add("Commission rate")
                    if (options.isEmpty()) return@setOnItemClickListener
                    AlertDialog.Builder(this).setTitle(name(id)).setItems(options.toTypedArray()) { _, choice ->
                        if (options[choice] == "Net revenue target") {
                            val field = EditText(this).apply {
                                hint = "Target in GBP"
                                inputType = android.text.InputType.TYPE_CLASS_NUMBER or android.text.InputType.TYPE_NUMBER_FLAG_DECIMAL
                                setText(targets?.get(id)?.toPlainString().orEmpty())
                                isSaveEnabled = false
                            }
                            val frequency = listOf("Daily", "Weekly", "Monthly", "Yearly")[period]
                            val targetDialog = AlertDialog.Builder(this).setTitle("$frequency target • ${name(id)}")
                                .setMessage("Applies every period to service receipts less refunds. Leave blank to remove.")
                                .setView(field).setNegativeButton("Cancel", null).setPositiveButton("Save", null).show()
                            targetDialog.getButton(AlertDialog.BUTTON_POSITIVE).setOnClickListener {
                                val raw = field.text.toString().trim()
                                val value = DiaryReporting.tillAmount(raw)
                                if (raw.isNotEmpty() && (value == null || value.signum() <= 0)) {
                                    field.error = "Enter a positive amount with up to two decimal places"
                                } else if (runCatching { ledger.setTarget(period, id, value) }.isFailure) {
                                    message("Could not save target")
                                } else {
                                    targetDialog.dismiss()
                                    dialog.dismiss()
                                    showEmployeePerformance(period)
                                }
                            }
                            return@setItems
                        }
                        if (rates == null) return@setItems
                        val input = EditText(this).apply {
                            hint = "Percentage (0 to 100)"
                            inputType = android.text.InputType.TYPE_CLASS_NUMBER or android.text.InputType.TYPE_NUMBER_FLAG_DECIMAL
                            setText(rates[id]?.toPlainString().orEmpty())
                            isSaveEnabled = false
                        }
                        val editor = AlertDialog.Builder(this).setTitle(name(id))
                            .setMessage("Practice commission for new receipts only. Leave blank to remove the rate. Enter 0 for a confirmed zero rate.")
                            .setView(input).setNegativeButton("Cancel", null).setPositiveButton("Save", null).show()
                        editor.getButton(AlertDialog.BUTTON_POSITIVE).setOnClickListener {
                            val raw = input.text.toString().trim()
                            val rate = DiaryReporting.tillAmount(raw)
                            if (raw.isNotEmpty() && (rate == null || rate > java.math.BigDecimal("100"))) {
                                input.error = "Use 0 to 100 with up to two decimal places"
                                return@setOnClickListener
                            }
                            runCatching { ledger.setRate(id, rate) }
                                .onFailure { message("Rate could not be saved."); return@setOnClickListener }
                            editor.dismiss()
                            dialog.dismiss()
                            showEmployeePerformance(period)
                        }
                    }.show()
                }
            }
        }
    }

    private fun bookingPolicy() = PracticeLedger.BookingPolicy(
        prefs.getInt("practice_deposit_percent", 0), prefs.getInt("practice_notice_hours", 0),
        prefs.getBoolean("practice_keep_late_deposit", false))

    private fun bookingStart(b: Booking): java.time.Instant? = runCatching {
        val local = java.time.LocalDateTime.parse(b.date + "T" + b.time)
        local.toInstant(java.time.ZoneId.systemDefault().rules.getValidOffsets(local).single())
    }.getOrNull()

    private fun absentStamp(b: Booking) = "${b.date}T${b.time}/${b.duration}"
    private fun isAbsent(b: Booking) = prefs.getString("practice_absent_v1_${b.id}", null) == absentStamp(b)

    private fun showBookingBalances() {
        if (packageName != "com.salonbook.pro.isolated") return
        val rule = bookingPolicy()
        val payments = runCatching { PracticeLedger(noBackupFilesDir).read().groupBy { it.bookingId } }.getOrElse {
            message("Cannot read payments.")
            return
        }
        val active = bookings.groupBy { it.id }.filter { it.key.isNotBlank() && it.value.size == 1 }
            .values.map { it.single() }.sortedBy { it.date + it.time }
        val cancelled = prefs.all.keys.filter { it.startsWith("practice_cancelled_v1_") }
            .map { it.removePrefix("practice_cancelled_v1_") }.sortedByDescending { prefs.getString("practice_cancelled_v1_$it", "") }
        fun net(id: String) = payments[id].orEmpty().sumOf { it.cashLeft + it.cardLeft }.setScale(2)
        fun price(b: Booking) = payments[b.id]?.firstNotNullOfOrNull { it.agreed }
            ?: DiaryReporting.tillAmount(b.price.trim().removePrefix("£").trim())?.takeIf { it.signum() > 0 }
        val due = active.filterNot { isAbsent(it) }.mapNotNull { b ->
            price(b)?.let { (it - net(b.id)).max(java.math.BigDecimal.ZERO) }
        }.sumOf { it }.setScale(2)
        val labels = active.map { b ->
            val paid = net(b.id)
            val amount = price(b)
            val status = when {
                isAbsent(b) -> "No-show • Review retained £$paid"
                amount == null -> "Price unknown • Paid £$paid"
                else -> "Due £${(amount - paid).max(java.math.BigDecimal.ZERO).setScale(2)} • Deposit shortfall £${rule.shortfall(amount, paid)}"
            }
            "${b.date} ${b.time} • ${b.client}\n${b.service} • $status"
        } + cancelled.map { id ->
            val snapshot = runCatching { JSONObject(prefs.getString("practice_notice_v1_$id", null) ?: "{}") }.getOrNull()
            val notice = snapshot?.optString("notice", "Unknown notice") ?: "Unknown notice"
            val saved = runCatching { PracticeLedger.BookingPolicy(0, requireNotNull(snapshot).getInt("hours"), snapshot.getBoolean("retain")) }.getOrNull()
            val refund = saved?.suggestedRefund(payments[id].orEmpty(), notice)
            "Cancelled ${prefs.getString("practice_cancelled_v1_$id", "")} • ${id.takeLast(8)}\n$notice" +
                (if (saved == null) "" else " • ${saved.hours}h rule") +
                "\nNet retained £${net(id)} • Refund review " + (refund?.let { "£$it" } ?: "Manual")
        }
        val list = ListView(this)
        list.addHeaderView(TextView(this).apply {
            setTextColor(BoustioDesign.deepTeal)
            setPadding(dp(18), dp(12), dp(18), dp(12))
            text = "All dates • Known balances £$due\nNo-shows ${active.count { isAbsent(it) }} • Cancellations ${cancelled.size}" +
                "\nCurrent deposit target ${rule.percent}% • Notice ${rule.hours}h" +
                "\nTap an ended appointment to mark or clear a no-show. Review refunds in Payments → History. No automatic charges or refunds."
        }, null, false)
        list.adapter = ArrayAdapter(this, android.R.layout.simple_list_item_1, labels)
        val dialog = AlertDialog.Builder(this).setTitle("Practice balances").setView(list)
            .setNegativeButton("Close", null).setNeutralButton("Payments") { _, _ -> showPracticePayments(2) }
            .setPositiveButton("Policy", null).show()
        fun refresh() { dialog.dismiss(); showBookingBalances() }
        list.setOnItemClickListener { _, _, index, _ ->
            val b = active.getOrNull(index - 1)
            if (b == null) { message("Use Payments → History to review cancellation refunds."); return@setOnItemClickListener }
            val marked = isAbsent(b)
            if (!marked && !rule.canMarkAbsent(bookingStart(b), b.duration, java.time.Instant.now())) {
                message("A confirmed end time in the past is required.")
                return@setOnItemClickListener
            }
            AlertDialog.Builder(this).setTitle(if (marked) "Clear no-show?" else "Mark no-show?")
                .setMessage(labels[index - 1] + "\nPractice tracking only. The appointment and payments stay unchanged.")
                .setNegativeButton("Cancel", null).setPositiveButton("Confirm") { _, _ ->
                    val editor = prefs.edit()
                    val key = "practice_absent_v1_${b.id}"
                    if (marked) editor.remove(key) else editor.putString(key, absentStamp(b))
                    if (editor.commit()) refresh() else message("Status could not be saved.")
                }.show()
        }
        dialog.getButton(AlertDialog.BUTTON_POSITIVE).setOnClickListener {
            val form = LinearLayout(this).apply { orientation = LinearLayout.VERTICAL }
            fun number(title: String, n: Int): EditText {
                form.addView(TextView(this).apply { text = title })
                return EditText(this).apply {
                    inputType = android.text.InputType.TYPE_CLASS_NUMBER
                    setText(n.toString())
                    form.addView(this)
                }
            }
            val percent = number("Deposit target (%) • 0 to 100", rule.percent)
            val hours = number("Cancellation notice (hours) • 0 to 720", rule.hours)
            val retain = CheckBox(this).apply {
                text = "Suggest retaining marked deposits for late cancellations"
                isChecked = rule.retainLateDeposit
                form.addView(this)
            }
            val editor = AlertDialog.Builder(this).setTitle("Practice policy")
                .setMessage("Zero disables a rule. Any payment reduces the target. Cancellation rules apply when a cancellation is recorded. Suggestions only.")
                .setView(ScrollView(this).apply { addView(form) }).setNegativeButton("Cancel", null)
                .setPositiveButton("Save", null).show()
            editor.getButton(AlertDialog.BUTTON_POSITIVE).setOnClickListener {
                val next = runCatching { PracticeLedger.BookingPolicy(percent.text.toString().toInt(),
                    hours.text.toString().toInt(), retain.isChecked) }.getOrNull()
                if (next == null) message("Check the percentage and notice hours.")
                else if (prefs.edit().putInt("practice_deposit_percent", next.percent)
                    .putInt("practice_notice_hours", next.hours).putBoolean("practice_keep_late_deposit", next.retainLateDeposit).commit()) {
                    editor.dismiss()
                    refresh()
                } else message("Policy could not be saved.")
            }
        }
    }

    private fun showPracticePayments(period: Int) {
        if (packageName != "com.salonbook.pro.isolated") return
        val ledger = PracticeLedger(noBackupFilesDir)
        val records = runCatching { ledger.history() to PracticeShop(noBackupFilesDir).read() }.getOrElse {
            message("Cannot read practice payments. Saving is blocked.")
            return
        }
        val range = requireNotNull(DiaryReporting.window(today(), period))
        val receipts = records.first
        val totals = PracticeLedger.totals(receipts + records.second.receipts(), range)
        val retail = records.second.profit(range)
        val names = readRecords("staff").associate { it.optString("id") to it.optString("name") }
        fun staff(id: String) = if (id == PracticeShop.RETAIL) "Boustio Shop" else if (id.isBlank()) "Unassigned"
            else names[id]?.takeIf { it.isNotBlank() } ?: "Unavailable staff"
        fun money(n: java.math.BigDecimal) = "£" + n.setScale(2).toPlainString()
        val cash = totals.fold(java.math.BigDecimal.ZERO) { sum, row -> sum + row.cash }
        val card = totals.fold(java.math.BigDecimal.ZERO) { sum, row -> sum + row.card }
        val cashBack = totals.sumOf { it.cashRefunds }
        val cardBack = totals.sumOf { it.cardRefunds }
        val summary = buildString {
            append("Practice only • Includes shop sales\nPayment and refund dates: ${range.label()}\n")
            append("\nGross ${money(cash + card)}\nCash ${money(cash)} • Card ${money(card)}")
            append("\nRefunds: cash ${money(cashBack)} • card ${money(cardBack)}")
            append("\nNet ${money(cash + card - cashBack - cardBack)}")
            if (totals.any { it.staffId == PracticeShop.RETAIL }) {
                append("\n\nShop net sales: ${money(retail.netSales)}")
                if (retail.missingLines > 0) {
                    append("\nShop gross profit unavailable. Missing unit cost on ${retail.missingLines} sale line(s).")
                } else {
                    append("\nCost of goods sold: ${money(requireNotNull(retail.costOfSales))}")
                    append("\nShop gross profit: ${money(requireNotNull(retail.gross))}")
                    retail.margin?.let { append("\nGross margin: ${it.toPlainString()}%") }
                }
                append("\nUses recorded prices and costs before overheads. No tax adjustments.")
            }
            val channels = ShopReports(records.second).channels(range)
            for (channel in channels) {
                val result = channel.profit
                append("\n\n${channel.name} • ${channel.receipts} receipt(s)")
                append("\nNet sales ${money(result.netSales)} • Refunds ${money(channel.refunds)}")
                append("\nDiscounts ${channel.discounts?.let { money(it) } ?: "Unknown"}")
                append(" • Reversed ${channel.reversed?.let { money(it) } ?: "Unknown"}")
                append("\nNet discounts ${channel.netDiscount?.let { money(it) } ?: "Unknown"}")
                append("\nGross profit ${result.gross?.let { money(it) } ?: "Unknown"}")
                append(" • Margin ${result.margin?.let { it.toPlainString() + "%" } ?: "Unavailable"}")
            }
            if (channels.any { it.netDiscount == null }) {
                append("\nSome regular prices were never recorded. Discount totals are incomplete.")
            }
            val held = records.second.pickups.filter { it.active }
            if (held.isNotEmpty()) {
                append("\n\nOpen collections now • ${held.size} orders • ${held.count { it.stage == PracticeShop.Stage.READY }} ready")
                append("\n${money(held.sumOf { it.total })} reserved • Excluded from revenue")
            }
            if (totals.isEmpty()) append("\nNo practice receipts in this period.")
            totals.forEach { row ->
                append("\n\n${staff(row.staffId)} • ${row.count} receipt(s) • Net ${money(row.net)}")
                append("\nCash ${money(row.cash)} • Card ${money(row.card)}\nRefunds ${money(row.cashRefunds + row.cardRefunds)}")
            }
        }
        val unique = bookings.groupBy { it.id }.filter { it.key.isNotBlank() && it.value.size == 1 }
            .mapValues { it.value.single() }
        val active = receipts.filter { it.voided == null }.groupBy { it.bookingId }
        fun payments(id: String) = active[id].orEmpty()
        fun net(id: String) = payments(id).sumOf { it.cashLeft + it.cardLeft }
        fun price(b: Booking) = payments(b.id).firstNotNullOfOrNull { it.agreed }
            ?: DiaryReporting.tillAmount(b.price.trim().removePrefix("£").trim())?.takeIf { it.signum() > 0 }
        fun cancelled(id: String) = prefs.getString("practice_cancelled_v1_$id", null)
        val available = unique.values.filter { b ->
            cancelled(b.id) == null && !isAbsent(b) && (price(b)?.let { it > net(b.id) } ?: payments(b.id).isEmpty())
        }.sortedByDescending { it.date + it.time }
        val outstanding = available.sumOf { b -> price(b)?.minus(net(b.id)) ?: java.math.BigDecimal.ZERO }
        val cancellationReview = active.keys.filter { cancelled(it) != null }.sumOf { net(it) }
        fun describe(b: Booking) = "${b.date} ${b.time} • ${b.client} • ${b.service}"
        val dialog = AlertDialog.Builder(this).setTitle("Practice payments")
            .setMessage("All dates • Known balances due " + money(outstanding) +
                "\nCancelled payments to review " + money(cancellationReview) +
                "\nRecord a deposit or instalment against a priced appointment. Use History for refunds. Payments count on receipt dates.\n\n" + summary)
            .setNegativeButton("Close", null)
            .setNeutralButton("History", null).setPositiveButton("Record", null).show()
        dialog.getButton(AlertDialog.BUTTON_NEUTRAL).setOnClickListener {
            if (receipts.isEmpty()) {
                message("No appointment receipts. View retail sales in Boustio Shop.")
                return@setOnClickListener
            }
            val history = receipts.reversed()
            val labels = history.map { r ->
                val appointment = cancelled(r.bookingId)?.let {
                    "Cancelled $it • Reference ${r.bookingId.takeLast(8)} • Net retained " + money(net(r.bookingId))
                } ?: unique[r.bookingId]?.let { describe(it) } ?: "Appointment unavailable • ${r.bookingId.takeLast(8)}"
                val status = when {
                    r.voided != null -> "Voided ${r.voided}"
                    (r.cashLeft + r.cardLeft).signum() == 0 -> "Fully refunded"
                    r.refunds.isNotEmpty() -> "Partial refund"
                    else -> "Recorded"
                }
                "${if (r.deposit) "Deposit • " else ""}$status • ${r.date} • ${staff(r.staffId)}\nCash ${money(r.cash)} • Card ${money(r.card)}\n$appointment"
            }
            AlertDialog.Builder(this).setTitle("Appointment receipts")
                .setItems(labels.toTypedArray()) { _, index ->
                    val r = history[index]
                    val details = buildString {
                        append(labels[index])
                        r.refunds.forEach { event ->
                            append("\nRefund ${event.date} • Cash ${money(event.cash)} • Card ${money(event.card)}")
                        }
                        r.rate?.let { append("\nCommission rate at recording: ${it.toPlainString()}%") }
                        if (r.voided == null) append("\nRemaining: cash ${money(r.cashLeft)} • card ${money(r.cardLeft)}")
                    }
                    fun refresh() {
                        dialog.dismiss()
                        showPracticePayments(period)
                    }
                    val actions = AlertDialog.Builder(this).setTitle("Practice receipt history")
                        .setMessage(details).setNegativeButton("Close", null)
                    if (r.voided == null && r.refunds.isEmpty()) {
                        actions.setNeutralButton("Void") { _, _ ->
                            AlertDialog.Builder(this).setTitle("Void this practice receipt?")
                                .setMessage("This corrects the original totals. History and appointments are preserved.")
                                .setNegativeButton("Cancel", null).setPositiveButton("Void") { _, _ ->
                                    runCatching { ledger.remove(r) }.onFailure { message("Could not void this receipt") }
                                    refresh()
                                }.show()
                        }
                    }
                    if (r.voided == null && (r.cashLeft + r.cardLeft).signum() > 0) {
                        actions.setPositiveButton("Refund") { _, _ ->
                            val form = LinearLayout(this).apply {
                                orientation = LinearLayout.VERTICAL
                                setPadding(dp(20), dp(8), dp(20), dp(8))
                            }
                            fun amount(title: String) = EditText(this).apply {
                                hint = title
                                isSaveEnabled = false
                                inputType = android.text.InputType.TYPE_CLASS_NUMBER or android.text.InputType.TYPE_NUMBER_FLAG_DECIMAL
                                form.addView(this)
                            }
                            val a = amount("Cash up to ${money(r.cashLeft)}")
                            val b = amount("Card up to ${money(r.cardLeft)}")
                            val refund = AlertDialog.Builder(this).setTitle("Practice refund")
                                .setMessage("Enter 0 for an unused method. Saved with today's date. No money moves.")
                                .setView(form).setNegativeButton("Cancel", null).setPositiveButton("Save", null).show()
                            refund.getButton(AlertDialog.BUTTON_POSITIVE).setOnClickListener confirm@{
                                val x = DiaryReporting.tillAmount(a.text.toString())
                                val y = DiaryReporting.tillAmount(b.text.toString())
                                if (x == null || x > r.cashLeft) {
                                    a.error = "Enter cash up to ${money(r.cashLeft)}"
                                    return@confirm
                                }
                                if (y == null || y > r.cardLeft || (x + y).signum() == 0) {
                                    b.error = "Enter card up to ${money(r.cardLeft)} with a positive combined refund"
                                    return@confirm
                                }
                                runCatching { ledger.refund(r, PracticeLedger.Refund(java.time.LocalDate.now(), x, y)) }
                                    .onFailure { message("Refund failed. Check receipt history.") }
                                refund.dismiss()
                                refresh()
                            }
                        }
                    }
                    actions.show()
                }.setNegativeButton("Close", null).show()
        }
        dialog.getButton(AlertDialog.BUTTON_POSITIVE).setOnClickListener {
            if (available.isEmpty()) {
                message("No eligible appointments with a remaining balance")
                return@setOnClickListener
            }
            AlertDialog.Builder(this).setTitle("Choose an appointment")
                .setItems(available.map { b -> describe(b) + "\n" +
                    (price(b)?.let { "Outstanding " + money(it - net(b.id)) } ?: "Unknown price • single payment only")
                }.toTypedArray()) { _, index ->
                    val booking = available[index]
                    val prior = payments(booking.id)
                    val agreed = price(booking)
                    val due = agreed?.minus(net(booking.id))
                    val form = LinearLayout(this).apply {
                        orientation = LinearLayout.VERTICAL
                        setPadding(dp(20), dp(8), dp(20), dp(8))
                    }
                    form.addView(TextView(this).apply {
                        text = describe(booking) + "\n" + staff(booking.staffId) +
                            (if (agreed == null) "\nUnknown price • single payment only" else
                                "\nAgreed " + money(agreed) + " • Net paid " + money(net(booking.id)) + " • Due " + money(requireNotNull(due))) +
                            "\nSaved with today's payment date. Enter 0 for an unused method. No money moves."
                    })
                    fun amount(title: String) = EditText(this).apply {
                        hint = title
                        isSaveEnabled = false
                        importantForAutofill = android.view.View.IMPORTANT_FOR_AUTOFILL_NO
                        inputType = android.text.InputType.TYPE_CLASS_NUMBER or android.text.InputType.TYPE_NUMBER_FLAG_DECIMAL
                        form.addView(this)
                    }
                    val cashField = amount("Cash (£)")
                    val cardField = amount("Card (£)")
                    if (agreed != null) form.addView(TextView(this).apply {
                        val policy = bookingPolicy()
                        text = "Deposit target " + money(policy.required(agreed)) +
                            " • Still needed " + money(policy.shortfall(agreed, net(booking.id)))
                    })
                    val deposit = CheckBox(this).apply {
                        text = "Record as deposit"
                        visibility = if (prior.isEmpty() && agreed != null) View.VISIBLE else View.GONE
                        form.addView(this)
                    }
                    val candidates = customerDirectory().entries.sortedBy { it.value.lowercase() }
                    val customer = Spinner(this).apply {
                        isSaveEnabled = false
                        adapter = ArrayAdapter(this@MainActivity, android.R.layout.simple_spinner_dropdown_item,
                            listOf("No customer link") + candidates.map { it.value + " • " + it.key.takeLast(6) })
                    }
                    form.addView(TextView(this).apply { text = "Customer for retention reporting (optional)" })
                    form.addView(customer)
                    if (prior.isNotEmpty()) {
                        customer.visibility = View.GONE
                        form.addView(TextView(this).apply { text = "Uses the original payment's customer link." })
                    }
                    val entry = AlertDialog.Builder(this).setTitle("Practice receipt")
                        .setView(ScrollView(this).apply { addView(form) })
                        .setNegativeButton("Cancel", null).setPositiveButton("Save", null).show()
                    entry.getButton(AlertDialog.BUTTON_POSITIVE).setOnClickListener save@{
                        val a = DiaryReporting.tillAmount(cashField.text.toString())
                        val b = DiaryReporting.tillAmount(cardField.text.toString())
                        if (a == null || b == null || (a + b).signum() <= 0) {
                            (if (a == null) cashField else cardField).error =
                                "Enter both amounts in pounds with a positive combined total"
                            return@save
                        }
                        if (due != null && (a + b > due || (deposit.isChecked && a + b >= due))) {
                            cardField.error = "Payment cannot exceed the balance. Record full payment without the deposit flag."
                            return@save
                        }
                        runCatching {
                            require(cancelled(booking.id) == null)
                            val receipt = PracticeLedger.Receipt(booking.id, booking.staffId,
                                java.time.LocalDate.parse(today()), a, b,
                                customerId = if (prior.isEmpty()) candidates.getOrNull(customer.selectedItemPosition - 1)?.key
                                    else prior.first().customerId)
                            if (agreed == null) ledger.save(receipt)
                            else ledger.instalment(receipt, agreed, prior, deposit.isChecked)
                        }.onFailure {
                            message("Unable to save. Reopen payments and check the balance.")
                            return@save
                        }
                        entry.dismiss()
                        dialog.dismiss()
                        showPracticePayments(period)
                    }
                }.setNegativeButton("Cancel", null).show()
        }
    }

    private fun showCashUps() {
        if (packageName != "com.salonbook.pro.isolated") return
        val history = runCatching { PracticeLedger(noBackupFilesDir).cashUps() }.getOrElse {
            message("Cannot read cash-up history")
            return
        }
        if (history.isEmpty()) {
            message("No saved practice cash-ups yet")
            return
        }
        val latest = history.associateBy { it.day }
        val rows = history.reversed()
        val format = java.time.format.DateTimeFormatter.ofPattern("d MMM yyyy HH:mm:ss", Locale.UK)
        fun gbp(n: java.math.BigDecimal) = (if (n.signum() < 0) "−£" else "£") + n.abs().setScale(2).toPlainString()
        val labels = rows.map { r ->
            val version = if (latest[r.day] === r) "Latest" else "Earlier"
            "${r.savedAt.format(format)} • $version\nCash difference ${gbp(r.result.cashDifference)} • Card difference ${gbp(r.result.cardDifference)}"
        }
        AlertDialog.Builder(this).setTitle("Practice cash-ups")
            .setItems(labels.toTypedArray()) { _, index ->
                val r = rows[index]
                val details = listOf(
                    "Opening float" to r.opening, "Cash receipts" to r.cash, "Card receipts" to r.card,
                    "Cash refunds" to r.cashRefunds, "Card refunds" to r.cardRefunds, "Tips" to r.tips,
                    "Expected drawer" to r.result.expectedCash, "Counted drawer" to r.counted,
                    "Cash difference" to r.result.cashDifference, "Expected terminal" to r.result.expectedCard,
                    "Terminal total" to r.terminal, "Card difference" to r.result.cardDifference,
                    "Net excluding tips" to r.result.netExcludingTips
                ).joinToString("\n") { (label, value) -> "$label: ${gbp(value)}" }
                AlertDialog.Builder(this).setTitle(r.savedAt.format(format)).setMessage(details)
                    .setPositiveButton("Close", null).show()
            }.setNegativeButton("Close", null).show()
    }

    private fun showTillCheck() {
        if (packageName != "com.salonbook.pro.isolated") return
        val form = LinearLayout(this).apply {
            orientation = LinearLayout.VERTICAL
            setPadding(dp(20), dp(12), dp(20), dp(12))
        }
        fun label(value: String) = TextView(this).apply {
            text = value
            setTextColor(dark)
            textSize = 16f
            form.addView(this)
        }
        label("Use sample amounts in pounds. Include tips in receipts before refunds. Enter 0 for none. Only the terminal total can be negative. Only saved cash-ups stay on this device.")
        val output = TextView(this).apply { textSize = 17f; setTextColor(dark) }
        val save = Button(this).apply {
            text = "Save today's practice cash-up"
            isEnabled = false
        }
        val day = java.time.LocalDate.now()
        val fields = mutableListOf<EditText>()
        fun field(title: String, signed: Boolean = false): EditText {
            val caption = label(title)
            return EditText(this).apply {
                id = android.view.View.generateViewId()
                caption.labelFor = id
                isSaveEnabled = false
                importantForAutofill = android.view.View.IMPORTANT_FOR_AUTOFILL_NO
                inputType = android.text.InputType.TYPE_CLASS_NUMBER or
                    android.text.InputType.TYPE_NUMBER_FLAG_DECIMAL or
                    (if (signed) android.text.InputType.TYPE_NUMBER_FLAG_SIGNED else 0)
                addTextChangedListener(object : android.text.TextWatcher {
                    override fun beforeTextChanged(s: CharSequence?, start: Int, count: Int, after: Int) {}
                    override fun onTextChanged(s: CharSequence?, start: Int, before: Int, count: Int) { output.text = ""; save.isEnabled = false }
                    override fun afterTextChanged(s: android.text.Editable?) {}
                })
                fields.add(this)
                form.addView(this)
            }
        }
        val opening = field("Opening cash float")
        val cash = field("Cash receipts")
        val card = field("Card receipts")
        val cashRefunds = field("Cash refunds")
        val cardRefunds = field("Card refunds")
        val tips = field("Tips included in receipts")
        val counted = field("Cash counted in drawer")
        val terminal = field("Terminal total after refunds", signed = true)
        form.addView(Button(this).apply {
            text = "Load today's practice receipts and refunds"
            setOnClickListener {
                val rows = runCatching {
                    PracticeLedger.totals(PracticeLedger(noBackupFilesDir).read() + shopReceipts(),
                        requireNotNull(DiaryReporting.window(today(), 0)))
                }.getOrElse {
                    message("Cannot read practice payments")
                    return@setOnClickListener
                }
                if (rows.isEmpty()) {
                    message("No practice payments or refunds today")
                    return@setOnClickListener
                }
                cash.setText(rows.sumOf { it.cash }.toPlainString())
                card.setText(rows.sumOf { it.card }.toPlainString())
                cashRefunds.setText(rows.sumOf { it.cashRefunds }.toPlainString())
                cardRefunds.setText(rows.sumOf { it.cardRefunds }.toPlainString())
            }
        })
        form.addView(output)
        form.addView(save)
        val dialog = android.app.AlertDialog.Builder(this, android.R.style.Theme_Material_Light_Dialog_Alert)
            .setTitle("Practice till check")
            .setView(ScrollView(this).apply { addView(form) })
            .setPositiveButton("Calculate", null)
            .setNeutralButton("Clear", null)
            .setNegativeButton("Close", null).show()
        listOf(-1, -2, -3).forEach { dialog.getButton(it).setTextColor(BoustioDesign.teal) }
        dialog.getButton(android.content.DialogInterface.BUTTON_NEUTRAL).setOnClickListener {
            fields.forEach { it.text.clear(); it.error = null }
            opening.requestFocus()
        }
        dialog.getButton(android.content.DialogInterface.BUTTON_POSITIVE).setOnClickListener {
            val amounts = fields.associateWith { field ->
                DiaryReporting.tillAmount(field.text.toString(), signed = field === terminal)
                    ?: run {
                        field.error = "Enter pounds with up to two decimal places, using a decimal point"
                        field.requestFocus()
                        return@setOnClickListener
                    }
            }
            fun value(field: EditText) = amounts.getValue(field)
            if (value(tips) > value(cash) + value(card)) {
                tips.error = "Tips cannot exceed total receipts"
                tips.requestFocus()
                return@setOnClickListener
            }
            val check = DiaryReporting.reconcile(value(opening), value(cash), value(card),
                value(cashRefunds), value(cardRefunds), value(tips), value(counted), value(terminal))
            fun money(n: java.math.BigDecimal) = (if (n.signum() < 0) "−£" else "£") + n.abs().toPlainString()
            fun difference(n: java.math.BigDecimal) = when (n.signum()) {
                0 -> "Balanced"
                1 -> "${money(n)} over"
                else -> "${money(n.abs())} short"
            }
            output.text = "Expected drawer: ${money(check.expectedCash)}\nCash: ${difference(check.cashDifference)}" +
                "\nExpected terminal: ${money(check.expectedCard)}\nCard: ${difference(check.cardDifference)}" +
                "\nNet receipts excluding tips: ${money(check.netExcludingTips)}"
            save.isEnabled = true
            save.setOnClickListener storeCheck@{
                val now = java.time.OffsetDateTime.now()
                if (now.toLocalDate() != day) {
                    message("The date has changed. Reopen the till to check today's figures.")
                    return@storeCheck
                }
                val entry = PracticeLedger.CashUp(now, value(opening), value(cash), value(card),
                    value(cashRefunds), value(cardRefunds), value(tips), value(counted), value(terminal))
                val saved = runCatching { PracticeLedger(noBackupFilesDir).saveCashUp(entry) }.getOrElse {
                    message("Could not save cash-up. Check your history.")
                    return@storeCheck
                }
                save.isEnabled = false
                message(if (saved) "Practice cash-up saved" else "These figures are already saved for today")
            }
            output.post { output.requestRectangleOnScreen(android.graphics.Rect(0, 0, output.width, output.height)) }
        }
    }

    private fun showMessagingRehearsal() {
        text("Private messaging rehearsal — fictional conversation. Nothing is sent. Media previews are temporary.")
        sectionLabel("Fictional conversation")
        val history = LinearLayout(this).apply { orientation = LinearLayout.VERTICAL }
        container.addView(history)
        val draft = EditText(this).apply {
            hint = "Write a fictional test message"
            filters = arrayOf(android.text.InputFilter.LengthFilter(1000))
        }
        container.addView(draft)
        val pause = android.widget.CheckBox(this).apply { text = "Pause messaging"; isChecked = true }
        container.addView(pause)
        var count = 0
        fun appendPreview(value: String) {
            if (pause.isChecked) { message("Messaging rehearsal is paused."); return }
            if (count >= 30) { message("Rehearsal limit reached. Clear the conversation."); return }
            history.addView(TextView(this).apply {
                text = value; textSize = 16f; setTextColor(dark)
                setPadding(dp(12), dp(10), dp(12), dp(10))
                background = rounded(mint, dp(12).toFloat())
            })
            count++
        }
        homeAction("Preview text message", "Add a fictional message to the rehearsal") {
            val value = draft.text.toString().trim()
            if (value.isBlank()) message("Enter a test message.")
            else if (!pause.isChecked && count < 30) { appendPreview("Business: " + value); draft.text.clear() }
            else appendPreview(value)
        }
        homeAction("Preview photograph", "Simulated attachment — no photo accessed") { appendPreview("Business: [Example photograph — not uploaded]") }
        homeAction("Preview voice note", "Simulated audio — no microphone accessed") { appendPreview("Business: [Example voice note — not recorded]") }
        fun chooseMedia(code: Int, intent: Intent) {
            if (pause.isChecked || count >= 30) { message("Unpause messaging or clear the conversation first."); return }
            mediaPreviewResult = { uri, kind ->
                if (activePreview == "messages" && history.isAttachedToWindow && !pause.isChecked && count < 30) {
                    try {
                        if (kind == 7187) {
                            val bounds = android.graphics.BitmapFactory.Options().apply { inJustDecodeBounds = true }
                            contentResolver.openInputStream(uri)?.use { android.graphics.BitmapFactory.decodeStream(it, null, bounds) }
                            require(bounds.outWidth in 1..30000 && bounds.outHeight in 1..30000)
                            var sample = 1
                            while (maxOf(bounds.outWidth, bounds.outHeight) / sample > 800) sample *= 2
                            val bitmap = contentResolver.openInputStream(uri)?.use {
                                android.graphics.BitmapFactory.decodeStream(it, null, android.graphics.BitmapFactory.Options().apply { inSampleSize = sample })
                            } ?: error("Invalid photo")
                            history.addView(ImageView(this).apply {
                                setImageBitmap(bitmap); scaleType = ImageView.ScaleType.FIT_CENTER
                                contentDescription = "Local test photo"
                            }, LinearLayout.LayoutParams(-1, dp(180)))
                        } else {
                            history.addView(android.widget.Button(this).apply {
                                text = "Play local voice note"
                                setOnClickListener {
                                    try {
                                        startActivity(Intent(Intent.ACTION_VIEW).setDataAndType(uri, "audio/*").addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION))
                                    } catch (_: Exception) { message("Audio playback app unavailable.") }
                                }
                            })
                        }
                        count++
                    } catch (_: Exception) { message("Unable to preview attachment.") }
                }
            }
            try { startActivityForResult(intent, code) }
            catch (_: Exception) { mediaPreviewResult = null; message("Media app unavailable.") }
        }
        homeAction("Attach local photograph", "Choose a test image") {
            chooseMedia(7187, Intent(Intent.ACTION_OPEN_DOCUMENT).apply { addCategory(Intent.CATEGORY_OPENABLE); type = "image/*" })
        }
        homeAction("Record voice note", "Open device audio recorder") {
            chooseMedia(7188, Intent(android.provider.MediaStore.Audio.Media.RECORD_SOUND_ACTION))
        }
        homeAction("Choose audio note", "Select existing test audio") {
            chooseMedia(7188, Intent(Intent.ACTION_OPEN_DOCUMENT).apply { addCategory(Intent.CATEGORY_OPENABLE); type = "audio/*" })
        }
        homeAction("Clear rehearsal", "Remove all fictional messages") {
            AlertDialog.Builder(this).setTitle("Clear conversation rehearsal?").setNegativeButton("Cancel", null)
                .setPositiveButton("Clear") { _, _ -> mediaPreviewResult = null; history.removeAllViews(); draft.text.clear(); count = 0; pause.isChecked = true }.show()
        }
        text("Actual customer conversations and delivery remain disabled. Recording and playback use device apps; those apps may retain recordings.")
        homeAction("Back to business hub", "Explore other business tools") { showBusinessHub() }
    }

    private fun showBusinessRecommendations() {
        val day = today()
        val services = readRecords("services").filter { it.optString("id").isNotBlank() }
        val staff = readRecords("staff").filter { it.optString("id").isNotBlank() }
        val servicesJson = prefs.getString("services", "[]") ?: "[]"
        val staffJson = prefs.getString("staff", "[]") ?: "[]"
        val bookingsJson = prefs.getString("bookings", "[]") ?: "[]"
        val now = java.time.LocalDateTime.now()
        val slots = staff.take(20).flatMap { person ->
            services.take(30).flatMap { service ->
                AvailabilityEngine.availableSlots(day, person.optString("id"), service.optString("id"), servicesJson, staffJson, bookingsJson)
                    .filter { runCatching { java.time.LocalDateTime.parse(it.date + "T" + it.time).isAfter(now) }.getOrDefault(false) }
            }
        }
        val waiting = runCatching { JSONArray(prefs.getString("local_waiting_list_v1", "[]") ?: "[]") }.getOrNull()
        val todayBookings = bookings.filter { it.date == day }
        val lines = mutableListOf<String>()
        lines.add("Diary gaps: " + slots.map { it.staffId to it.time }.distinct().size + " distinct available start options today (not separate bookable appointments).")
        lines.add("Staff capacity: " + slots.map { it.staffId }.distinct().size + " staff with available start options today; " + todayBookings.size + " appointments scheduled.")
        val matches = if (waiting == null) null else (0 until waiting.length()).count { i ->
            val entry = waiting.optJSONObject(i)
            entry != null && entry.optString("date") == day && slots.any { it.serviceId == entry.optString("serviceId") && it.time >= entry.optString("time") }
        }
        lines.add("Waiting list: " + (matches?.let { "$it entries match today's available starts. Review before booking." } ?: "Unable to read waiting list."))
        lines.add("Retention: review previous appointment history before suggesting a rebooking. Attendance and marketing consent are not verified.")
        lines.add("Revenue opportunity: review suitable diary gaps. No revenue forecast or actual takings are inferred.")
        if (staff.size > 20 || services.size > 30) lines.add("Capacity scan limited to first 20 staff and 30 services.")
        AlertDialog.Builder(this).setTitle("Business recommendations").setMessage(lines.joinToString("\n\n") + "\n\nRead-only local insights. No bookings or messages are created.").setPositiveButton("Close", null).show()
    }

    private fun previewRecurringAppointments() {
        val eligible = bookings.filter { it.serviceId.isNotBlank() && it.staffId.isNotBlank() }
        if (eligible.isEmpty()) { message("Create a TEST appointment with an assigned service and staff member first."); return }
        val form = LinearLayout(this).apply { orientation = LinearLayout.VERTICAL; setPadding(dp(16), dp(8), dp(16), dp(8)) }
        val source = Spinner(this).apply { adapter = ArrayAdapter(this@MainActivity, android.R.layout.simple_spinner_dropdown_item, eligible.map { it.client + " · " + it.date + " · " + it.time }) }
        val frequency = Spinner(this).apply { adapter = ArrayAdapter(this@MainActivity, android.R.layout.simple_spinner_dropdown_item, listOf("Weekly", "Fortnightly", "Monthly")) }
        val count = EditText(this).apply { hint = "Future appointments (1–12)"; setText("4"); inputType = android.text.InputType.TYPE_CLASS_NUMBER }
        form.addView(source); form.addView(frequency); form.addView(count)
        val dialog = AlertDialog.Builder(this).setTitle("Recurring appointment preview").setView(form).setNegativeButton("Cancel", null).setPositiveButton("Check dates", null).create()
        dialog.setOnShowListener {
            dialog.getButton(AlertDialog.BUTTON_POSITIVE).setOnClickListener {
                val total = count.text.toString().toIntOrNull()
                val booking = eligible[source.selectedItemPosition]
                val anchor = runCatching { java.time.LocalDate.parse(booking.date) }.getOrNull()
                if (total == null || total !in 1..12 || anchor == null) { message("Choose 1–12 future appointments and a valid source date.") }
                else {
                    val results = RecurringDates.generate(anchor, frequency.selectedItemPosition, total).map { date ->
                        val future = runCatching { java.time.LocalDateTime.parse(date.toString() + "T" + booking.time).isAfter(java.time.LocalDateTime.now()) }.getOrDefault(false)
                        val check = AvailabilityEngine.checkAvailability(date.toString(), booking.time, booking.staffId, booking.serviceId,
                            prefs.getString("services", "[]") ?: "[]", prefs.getString("staff", "[]") ?: "[]", prefs.getString("bookings", "[]") ?: "[]")
                        date.toString() + " · " + booking.time + " — " + if (!future) "Past or invalid time" else if (check.available) "Available" else check.reason
                    }
                    dialog.dismiss()
                    AlertDialog.Builder(this).setTitle("Rebooking suggestions").setMessage(results.joinToString("\n") + "\n\nPreview only. No appointments are saved or reserved. Recheck before booking.").setPositiveButton("Close", null).show()
                }
            }
        }
        dialog.show()
    }

    private fun waitingSlots(request: JSONObject, vacancy: PracticeLedger.Vacancy? = null): List<AvailabilityEngine.Slot> {
        if (packageName != "com.salonbook.pro.isolated") return emptyList()
        val now = java.time.LocalDateTime.now()
        val day = request.optString("date")
        val earliest = request.optString("time")
        val service = request.optString("serviceId")
        if (vacancy != null && day != vacancy.day) return emptyList()
        return runCatching {
            val minimum = java.time.LocalDateTime.parse(day + "T" + earliest)
            val services = prefs.getString("services", "[]") ?: "[]"
            val staff = prefs.getString("staff", "[]") ?: "[]"
            val diary = prefs.getString("bookings", "[]") ?: "[]"
            readRecords("staff").map { it.optString("id") }.filter { it.isNotBlank() && (vacancy == null || it == vacancy.staff) }
                .flatMap { id -> AvailabilityEngine.availableSlots(day, id, service, services, staff, diary) }
                .filter { slot ->
                    val at = java.time.LocalDateTime.parse(day + "T" + slot.time)
                    at > now && at >= minimum && (vacancy == null || vacancy.fits(day, earliest, slot, now))
                }.sortedBy { it.time }
        }.getOrDefault(emptyList())
    }

    private fun previewOpening(request: JSONObject, slot: AvailabilityEngine.Slot, vacancy: PracticeLedger.Vacancy?) {
        if (packageName != "com.salonbook.pro.isolated") return
        val current = readRecords("local_waiting_list_v1").singleOrNull { it.optString("id") == request.optString("id") }
        if (current == null || current.toString() != request.toString() || slot !in waitingSlots(current, vacancy)) {
            message("Request or availability changed. Check again.")
            return
        }
        val id = current.optString("customerId")
        val contacts = readRecords("client_records_v1")
        val choices = runCatching { PracticeLedger(noBackupFilesDir).preferences() }.getOrNull()
        val sample = "Hi Alex, a possible opening is available on ${slot.date} at ${slot.time}. Please contact us to confirm."
        val channels = PracticeLedger.MarketingChannel.values().filter { channel ->
            val rows = contacts.map { it.optString("id") to (it.opt(channel.field) as? String).orEmpty() }
            id.isNotBlank() && id in customerDirectory() && choices?.audience(setOf(id), rows, channel, sample)?.previewReady == true
        }
        val preview = if (channels.isEmpty()) "Preview blocked. Check the customer link and communication preferences."
            else channels.joinToString(" • ") { it.label } + "\nFictional example\n" + sample
        AlertDialog.Builder(this).setTitle("Practice opening • ${slot.time}")
            .setMessage(preview + "\n\nConsent is unverified. No messages sent or slots reserved.")
            .setPositiveButton("Close", null).show()
    }

    private fun showWaitingList() {
        text("Local waiting list. Suggestions are not reservations. No customer notifications are sent.")
        homeAction("Business recommendations", "Review today’s diary and waiting list") { showBusinessRecommendations() }
        homeAction("Recurring appointments and rebooking", "Check future dates using an existing appointment") { previewRecurringAppointments() }
        val key = "local_waiting_list_v1"
        val raw = prefs.getString(key, null)
        val entries = try { JSONArray(raw ?: "[]") } catch (_: Exception) {
            text("Waiting list could not be read. Existing data is protected."); return
        }
        val services = readRecords("services").filter { it.optString("id").isNotBlank() }
        val staff = readRecords("staff").filter { it.optString("id").isNotBlank() }
        fun save(updated: JSONArray) {
            if (prefs.getString(key, null) != raw) { message("List changed. Reopen and try again."); return }
            if (prefs.edit().putString(key, updated.toString()).commit()) showFeaturePreview("intelligence")
            else message("Unable to save waiting list.")
        }
        homeAction("Add waiting customer", "Choose a service and preferred date and time") {
            if (services.isEmpty()) { message("Add a service first."); return@homeAction }
            val form = LinearLayout(this).apply { orientation = LinearLayout.VERTICAL; setPadding(dp(16), dp(8), dp(16), dp(8)) }
            val name = EditText(this).apply { hint = "Customer name"; filters = arrayOf(android.text.InputFilter.LengthFilter(100)) }
            val service = Spinner(this).apply { adapter = ArrayAdapter(this@MainActivity, android.R.layout.simple_spinner_dropdown_item, services.map { it.optString("name") }) }
            val date = EditText(this).apply { hint = "Preferred date YYYY-MM-DD"; setText(today()) }
            val time = EditText(this).apply { hint = "Earliest time HH:MM"; setText("09:00") }
            val links = if (packageName == "com.salonbook.pro.isolated") shopCustomerPicker() else null
            links?.let { (picker, _) ->
                picker.contentDescription = "Optional waiting customer link"
                name.hint = "Name if no customer selected"
                picker.onItemSelectedListener = object : AdapterView.OnItemSelectedListener {
                    override fun onItemSelected(parent: AdapterView<*>?, view: View?, position: Int, id: Long) {
                        name.visibility = if (position == 0) View.VISIBLE else View.GONE
                    }
                    override fun onNothingSelected(parent: AdapterView<*>?) { name.visibility = View.VISIBLE }
                }
                form.addView(picker)
            }
            form.addView(name); form.addView(service); form.addView(date); form.addView(time)
            val dialog = AlertDialog.Builder(this).setTitle("Waiting customer").setView(ScrollView(this).apply { addView(form) }).setNegativeButton("Cancel", null).setPositiveButton("Save", null).create()
            dialog.setOnShowListener {
                dialog.getButton(AlertDialog.BUTTON_POSITIVE).setOnClickListener {
                    val day = runCatching { java.time.LocalDate.parse(date.text.toString().trim()) }.getOrNull()
                    val start = runCatching { java.time.LocalTime.parse(time.text.toString().trim()) }.getOrNull()
                    val linked = links?.second?.invoke()
                    val display = if (linked == null) name.text.toString().trim() else customerDirectory()[linked].orEmpty()
                    if (display.isBlank() || day == null || day.isBefore(java.time.LocalDate.now()) || start == null || !time.text.toString().matches(Regex("[0-9]{2}:[0-9]{2}"))) {
                        message("Enter a name, current or future date and valid HH:MM time.")
                    } else {
                        val updated = JSONArray(entries.toString()).put(JSONObject().apply {
                            put("id", java.util.UUID.randomUUID().toString()); put("name", display)
                            if (linked != null) put("customerId", linked)
                            put("serviceId", services[service.selectedItemPosition].optString("id"))
                            put("date", day.toString()); put("time", time.text.toString())
                        })
                        dialog.dismiss(); save(updated)
                    }
                }
            }
            dialog.show()
        }
        sectionLabel("Waiting customers")
        if (entries.length() == 0) text("No waiting customers yet.")
        for (i in 0 until entries.length()) {
            val entry = entries.optJSONObject(i) ?: continue
            val day = entry.optString("date")
            val serviceId = entry.optString("serviceId")
            sectionLabel(entry.optString("name"))
            text((services.firstOrNull { it.optString("id") == serviceId }?.optString("name") ?: "Service unavailable") + " · " + day + " from " + entry.optString("time"))
            homeAction("Find available slots", "Check current diary including newly freed slots") {
                val matches = staff.flatMap { person ->
                    AvailabilityEngine.availableSlots(day, person.optString("id"), serviceId,
                        prefs.getString("services", "[]") ?: "[]", prefs.getString("staff", "[]") ?: "[]",
                        prefs.getString("bookings", "[]") ?: "[]").filter { slot ->
                        slot.time >= entry.optString("time") && runCatching {
                            java.time.LocalDateTime.parse(slot.date + "T" + slot.time).isAfter(java.time.LocalDateTime.now())
                        }.getOrDefault(false)
                    }.map { slot -> slot.time + " · " + person.optString("name") }
                }.sorted().take(20)
                AlertDialog.Builder(this).setTitle("Available slot suggestions")
                    .setMessage(if (matches.isEmpty()) "No matching slots." else matches.joinToString("\n") + "\n\nRecheck availability before booking. No slot is reserved.")
                    .setPositiveButton("Close", null).show()
            }
            if (packageName == "com.salonbook.pro.isolated") {
                homeAction("Preview availability notice", "Check current openings and channel preferences") {
                    val slots = waitingSlots(entry).take(30)
                    val staffNames = staff.associate { it.optString("id") to it.optString("name") }
                    if (slots.isEmpty()) message("No matching openings.")
                    else AlertDialog.Builder(this).setTitle("Select a practice opening")
                        .setItems(slots.map { "${it.time} • ${staffNames[it.staffId]} • ${it.durationMinutes} min" }.toTypedArray()) { _, index ->
                            previewOpening(entry, slots[index], null)
                        }.show()
                }
            }
            homeAction("Remove waiting entry", "Remove from this list only") {
                AlertDialog.Builder(this).setTitle("Remove waiting entry?").setNegativeButton("Cancel", null)
                    .setPositiveButton("Remove") { _, _ ->
                        val updated = JSONArray(entries.toString()); updated.remove(i); save(updated)
                    }.show()
            }
        }
        homeAction("Back to business hub", "Explore other business tools") { showBusinessHub() }
    }

    private fun showLoyaltyPlans() {
        text("Local marketing and loyalty plans only. No customers are enrolled, contacted or awarded rewards.")
        val key = "local_loyalty_plan_v1"
        val raw = prefs.getString(key, null)
        val plan = try { JSONObject(raw ?: "{}") } catch (_: Exception) {
            text("Plan could not be read. Existing data is protected."); return
        }
        sectionLabel("Loyalty programme")
        text("Reward: " + plan.optString("reward", "Not configured"))
        text("Visits required: " + plan.optString("visits", "Not configured"))
        sectionLabel("Promotional campaign draft")
        text(plan.optString("campaign", "No campaign drafted"))
        sectionLabel("Marketing consent")
        text("No recipients selected. Consent is unverified. Delivery is blocked.")
        homeAction("Edit loyalty and campaign plan", "Configure a reward and draft a promotion") {
            val form = LinearLayout(this).apply { orientation = LinearLayout.VERTICAL; setPadding(dp(16), dp(8), dp(16), dp(8)) }
            fun field(label: String, value: String, limit: Int): EditText {
                form.addView(TextView(this).apply { text = label })
                return EditText(this).apply {
                    setText(value); filters = arrayOf(android.text.InputFilter.LengthFilter(limit)); form.addView(this)
                }
            }
            val reward = field("Reward description", plan.optString("reward"), 120)
            val visits = field("Visits required (1–100)", plan.optString("visits", "10"), 3)
            visits.inputType = android.text.InputType.TYPE_CLASS_NUMBER
            val campaign = field("Campaign draft", plan.optString("campaign"), 500)
            val dialog = AlertDialog.Builder(this).setTitle("Local loyalty plan").setView(form)
                .setNegativeButton("Cancel", null).setPositiveButton("Save plan", null).create()
            dialog.setOnShowListener {
                dialog.getButton(AlertDialog.BUTTON_POSITIVE).setOnClickListener {
                    val name = reward.text.toString().trim()
                    val target = visits.text.toString().toIntOrNull()
                    if (name.isBlank() || target == null || target !in 1..100) {
                        message("Enter a reward and a visit target between 1 and 100.")
                    } else if (prefs.getString(key, null) != raw) {
                        message("Plan changed. Reopen and try again.")
                    } else {
                        val updated = JSONObject(plan.toString()).apply {
                            put("reward", name); put("visits", target); put("campaign", campaign.text.toString().trim())
                        }
                        if (prefs.edit().putString(key, updated.toString()).commit()) {
                            dialog.dismiss(); showFeaturePreview("marketing")
                        } else message("Unable to save plan.")
                    }
                }
            }
            dialog.show()
        }
        homeAction("Back to business hub", "Explore other business tools") { showBusinessHub() }
    }

    private fun showEmployeeDrafts() {
        text("Local employee access plans only. No accounts, invitations or actual permissions are activated.")
        val key = "local_employee_access_v1"
        val raw = prefs.getString(key, null)
        val plans = try { JSONObject(raw ?: "{}") } catch (_: Exception) {
            text("Access plans could not be read. Existing data is protected."); return
        }
        val staff = readRecords("staff").filter { it.optString("id").isNotBlank() }
        if (staff.isEmpty()) text("Add staff in Staff & Working Hours first.")
        for (person in staff) {
            val id = person.optString("id")
            val role = EmployeeAccessPlan.normalise(plans.optString(id))
            sectionLabel(person.optString("name"))
            text("Planned access: " + role)
            text(EmployeeAccessPlan.description(role))
            homeAction("Edit access plan", "Choose a proposed role") {
                val roles = EmployeeAccessPlan.roles
                var selected = roles.indexOf(role)
                AlertDialog.Builder(this).setTitle("Planned employee access")
                    .setSingleChoiceItems(roles.toTypedArray(), selected) { _, which -> selected = which }
                    .setNegativeButton("Cancel", null)
                    .setPositiveButton("Save plan") { _, _ ->
                        if (prefs.getString(key, null) != raw) { message("Access plans changed. Reopen and try again.") }
                        else {
                            val updated = JSONObject(plans.toString())
                            updated.put(id, roles[selected])
                            if (prefs.edit().putString(key, updated.toString()).commit()) showFeaturePreview("team")
                            else message("Unable to save access plan.")
                        }
                    }.show()
            }
        }
        text("Owner-only: finances, subscriptions, security settings and permission administration. Employee plans do not restrict the current owner app.")
        homeAction("Appointment calendar", "View the owner diary; not an employee session") { showCalendar() }
        homeAction("Manage local staff", "Open staff and working hours") {
            openChild(Intent(this, ManagementActivity::class.java).putExtra("staff", true))
        }
        homeAction("Back to business hub", "Explore other business tools") { showBusinessHub() }
    }

    private var pendingPortfolioPhotoId: String? = null
    private fun portfolioImageFile(id: String): java.io.File? {
        if (!Regex("[a-fA-F0-9-]{36}").matches(id)) return null
        return java.io.File(java.io.File(noBackupFilesDir, "portfolio_images"), "$id.jpg")
    }

    @Suppress("DEPRECATION")
    override fun onActivityResult(requestCode: Int, resultCode: Int, data: Intent?) {
        super.onActivityResult(requestCode, resultCode, data)
        if (requestCode == shopPhotoRequest) {
            val callback = pendingShopPhoto ?: return
            val uri = data?.data
            if (resultCode != RESULT_OK || uri == null || uri.scheme != "content" ||
                packageName != "com.salonbook.pro.isolated") {
                pendingShopPhoto = null
                callback(null)
                return
            }
            kotlin.concurrent.thread(name = "shop-photo") {
                val bytes = runCatching {
                    requireNotNull(contentResolver.openInputStream(uri)).use { ShopPhoto.prepare(it) }
                }.getOrNull()
                runOnUiThread {
                    if (!isFinishing && !isDestroyed && pendingShopPhoto === callback) {
                        pendingShopPhoto = null
                        callback(bytes)
                        if (bytes == null) message("Choose a JPEG, PNG or WebP up to 12 MB and 48 megapixels.")
                    }
                }
            }
            return
        }
        if (requestCode == diaryRequest) {
            val uri = data?.data
            if (packageName == "com.salonbook.pro.isolated" && resultCode == RESULT_OK &&
                uri != null && uri.scheme == "content") reviewDiary(uri)
            return
        }
        if (requestCode == statementRequest) {
            val csv = pendingStatement
            pendingStatement = null
            val uri = data?.data
            if (packageName != "com.salonbook.pro.isolated" || resultCode != RESULT_OK) return
            if (csv == null || uri == null || uri.scheme != "content") {
                message("Statement unavailable. Review and export again.")
                return
            }
            kotlin.concurrent.thread(name = "commission-export") {
                val saved = runCatching {
                    requireNotNull(contentResolver.openOutputStream(uri, "wt")).use { it.write(csv.toByteArray(Charsets.UTF_8)) }
                }.isSuccess
                runOnUiThread {
                    if (!isFinishing && !isDestroyed) message(if (saved) "Practice statement saved" else "Could not save statement")
                }
            }
            return
        }
        val shopReport = ShopReports.Report.values().firstOrNull { it.request == requestCode }
        if (shopReport != null) {
            val uri = data?.data
            if (packageName == "com.salonbook.pro.isolated" && resultCode == RESULT_OK && uri?.scheme == "content") {
                kotlin.concurrent.thread(name = "shop-csv") {
                    val saved = runCatching {
                        val services = if (shopReport == ShopReports.Report.SUMMARY || shopReport == ShopReports.Report.ANNUAL || shopReport == ShopReports.Report.UK_TAX)
                            PracticeLedger(noBackupFilesDir).read() else null
                        val csv = requireNotNull(ShopReports(PracticeShop(noBackupFilesDir).read())
                            .csv(shopReport, appointments = services))
                        requireNotNull(contentResolver.openOutputStream(uri, "wt")).use {
                            it.write(csv.toByteArray(Charsets.UTF_8))
                        }
                    }.isSuccess
                    runOnUiThread {
                        if (!isDestroyed) message(if (saved) "Shop CSV saved" else "Export failed. Check for an incomplete file.")
                    }
                }
            }
            return
        }
        if (requestCode == accountantRequest) {
            finishAccountantExport(resultCode, data?.data)
            return
        }
        if (requestCode == practiceCsvRequest) {
            finishPracticeExport(resultCode, data?.data)
            return
        }
        if (requestCode == 7187 || requestCode == 7188) {
            val callback = mediaPreviewResult
            mediaPreviewResult = null
            if (resultCode == RESULT_OK) data?.data?.let { callback?.invoke(it, requestCode) }
            return
        }
        if (requestCode != 7184) return
        val id = pendingPortfolioPhotoId
        pendingPortfolioPhotoId = null
        if (resultCode != RESULT_OK || id == null) return
        val uri = data?.data ?: return
        val file = portfolioImageFile(id) ?: return
        if (readRecords("local_portfolio_drafts_v1").none { it.optString("id") == id }) return
        try {
            val bounds = android.graphics.BitmapFactory.Options().apply { inJustDecodeBounds = true }
            contentResolver.openInputStream(uri)?.use { android.graphics.BitmapFactory.decodeStream(it, null, bounds) }
            require(bounds.outWidth > 0 && bounds.outHeight > 0 && bounds.outWidth <= 30000 && bounds.outHeight <= 30000)
            var sample = 1
            while (maxOf(bounds.outWidth, bounds.outHeight) / sample > 1600) sample *= 2
            val bitmap = contentResolver.openInputStream(uri)?.use {
                android.graphics.BitmapFactory.decodeStream(it, null, android.graphics.BitmapFactory.Options().apply { inSampleSize = sample })
            } ?: error("Invalid image")
            file.parentFile?.mkdirs()
            val atomic = android.util.AtomicFile(file)
            val output = atomic.startWrite()
            try {
                check(bitmap.compress(android.graphics.Bitmap.CompressFormat.JPEG, 85, output))
                atomic.finishWrite(output)
            } catch (e: Exception) { atomic.failWrite(output); throw e }
            finally { bitmap.recycle() }
            showFeaturePreview("portfolio")
        } catch (_: Exception) { message("Photo could not be saved. Existing photo is unchanged.") }
    }

    private fun showLocalPortfolio() {
        text("Local portfolio drafts — no public publishing or uploads.")
        val key = "local_portfolio_drafts_v1"
        val raw = prefs.getString(key, null)
        val entries = try { JSONArray(raw ?: "[]") } catch (_: Exception) {
            text("Portfolio data could not be read. Existing data is protected.")
            return
        }
        fun persist(updated: JSONArray) {
            if (prefs.getString(key, null) != raw) { message("Portfolio changed. Reopen before editing."); return }
            if (prefs.edit().putString(key, updated.toString()).commit()) showFeaturePreview("portfolio")
            else message("Unable to save portfolio.")
        }
        fun edit(index: Int?) {
            val previous = index?.let { entries.optJSONObject(it) }
            val form = LinearLayout(this).apply { orientation = LinearLayout.VERTICAL; setPadding(dp(20), dp(12), dp(20), dp(12)) }
            val staff = readRecords("staff").filter { it.optString("id").isNotBlank() }
            val ids = listOf("") + staff.map { it.optString("id") }
            val names = listOf("Salon gallery") + staff.map { it.optString("name") }
            val owner = Spinner(this).apply {
                adapter = ArrayAdapter(this@MainActivity, android.R.layout.simple_spinner_dropdown_item, names)
                setSelection(ids.indexOf(previous?.optString("staffId").orEmpty()).coerceAtLeast(0))
            }
            form.addView(owner)
            val title = EditText(this).apply { hint = "Portfolio title"; setText(previous?.optString("title").orEmpty()); filters = arrayOf(android.text.InputFilter.LengthFilter(100)) }
            val description = EditText(this).apply { hint = "Description"; setText(previous?.optString("description").orEmpty()); filters = arrayOf(android.text.InputFilter.LengthFilter(500)) }
            form.addView(title); form.addView(description)
            val dialog = AlertDialog.Builder(this).setTitle("Portfolio draft").setView(form).setPositiveButton("Save", null).setNegativeButton("Cancel", null).create()
            dialog.show()
            dialog.getButton(AlertDialog.BUTTON_POSITIVE).setOnClickListener {
                val name = title.text.toString().trim()
                if (name.isBlank()) { message("Enter a portfolio title."); return@setOnClickListener }
                val updated = JSONArray(entries.toString())
                val item = JSONObject(previous?.toString() ?: "{}")
                item.put("id", previous?.optString("id") ?: UUID.randomUUID().toString())
                item.put("title", name); item.put("description", description.text.toString().trim())
                item.put("staffId", ids[owner.selectedItemPosition.coerceAtLeast(0)])
                if (index == null) updated.put(item) else updated.put(index, item)
                dialog.dismiss(); persist(updated)
            }
        }
        homeAction("Add portfolio draft", "Create a salon or staff portfolio entry") { edit(null) }
        sectionLabel("Saved portfolio drafts")
        text("${entries.length()} local draft(s) — not published")
        if (entries.length() == 0) text("No portfolio drafts yet.")
        for (i in 0 until entries.length()) {
            val item = entries.optJSONObject(i) ?: continue
            val staffId = item.optString("staffId")
            val owner = if (staffId.isBlank()) "Salon gallery" else readRecords("staff").firstOrNull { it.optString("id") == staffId }?.optString("name") ?: "Staff unavailable"
            sectionLabel(owner)
            text(item.optString("title"))
            text(item.optString("description"))
            val imageId = item.optString("id")
            val photo = portfolioImageFile(imageId)
            if (photo != null && photo.exists()) {
                val bitmap = android.graphics.BitmapFactory.decodeFile(photo.path)
                if (bitmap != null) container.addView(ImageView(this).apply {
                    setImageBitmap(bitmap)
                    scaleType = ImageView.ScaleType.FIT_CENTER
                    contentDescription = "Portfolio photo: " + item.optString("title")
                }, LinearLayout.LayoutParams(-1, dp(180)))
                homeAction("Remove photo", "Remove the local image") {
                    AlertDialog.Builder(this).setTitle("Remove photo?").setNegativeButton("Cancel", null).setPositiveButton("Remove") { _, _ ->
                        if (photo.delete()) showFeaturePreview("portfolio") else message("Unable to remove photo.")
                    }.show()
                }
            }
            homeAction("Choose photo", "Select a photo from your device") {
                pendingPortfolioPhotoId = imageId
                try { startActivityForResult(Intent(Intent.ACTION_OPEN_DOCUMENT).apply {
                    addCategory(Intent.CATEGORY_OPENABLE)
                    type = "image/*"
                }, 7184) } catch (_: Exception) { pendingPortfolioPhotoId = null; message("Photo picker unavailable.") }
            }
            homeAction("Edit draft", "Change portfolio details") { edit(i) }
            homeAction("Delete draft", "Remove this local entry") {
                AlertDialog.Builder(this).setTitle("Delete portfolio draft?").setNegativeButton("Cancel", null).setPositiveButton("Delete") { _, _ ->
                    val updated = JSONArray(entries.toString()); updated.remove(i); persist(updated)
                    if (readRecords(key).none { it.optString("id") == imageId }) photo?.delete()
                }.show()
            }
        }
        text("Photos are stored privately on this device. Gallery publishing remains disabled.")
        homeAction("Back to business hub", "Explore other business tools") { showBusinessHub() }
    }

    private fun showBusinessHub() {
        activeTab = "Settings"
        activeScreen = "Hub"
        activePreview = ""
        screen("Business hub")
        text("Manage your local business tools. Online services remain isolated previews.")
        if (packageName == "com.salonbook.pro.isolated") {
            sectionLabel("Diary and payments")
            premiumCard("›", "Waiting list", "Find openings and review practice availability notices") { showFeaturePreview("intelligence") }
            premiumCard("›", "Rebooking follow-ups", "Suggested return dates and practice reminder previews") { showRebookingFollowUps() }
            premiumCard("›", "Appointment payments", "Deposits, outstanding balances and cancellation refunds") { showPracticePayments(2) }
            premiumCard("›", "Balances and policies", "Deposit targets, cancellations and no-shows") { showBookingBalances() }
            sectionLabel("Customers and marketing")
            premiumCard("›", "Customer purchases", "Service and Shop history, returns and lifetime value") { showCustomerPurchases() }
            premiumCard("›", "Customer retention", "Returning customers, inactivity and lifetime service value") { showCustomerRetention() }
            premiumCard("›", "Practice loyalty", "Points, reward settings and redemption history") { showPracticeLoyalty() }
            premiumCard("›", "Customer segments", "VIP customers, purchase patterns and practice offer drafts") { showCustomerSegments() }
            premiumCard("›", "Marketing preferences", "Email and SMS choices, withdrawal and history") { showMarketingPreferences() }
            premiumCard("›", "Campaign calendar", "Plan offers and review practice results") { showCampaignCalendar() }
            sectionLabel("Shop and suppliers")
            premiumCard("›", "Boustio Shop", "Products, stock alerts and practice sales") { showShop() }
            premiumCard("+", "Shop storefront", "Browse products and try a local collection order") { showStorefront() }
            premiumCard("›", "Collection orders", "Prepare, collect or cancel practice orders") { showStorefront(true) }
            premiumCard("›", "Shop reconciliation", "Check stock movements, receipts, gross profit and supplier balances") { showShopReconciliation() }
            premiumCard("›", "Shop reports", "Best sellers, stock review, delivery costs and CSV exports") { showShopReports() }
            premiumCard("›", "Suppliers & orders", "Local purchase orders and partial deliveries") { showPurchasing() }
            premiumCard("›", "Supplier invoices", "Practice payments, due dates and balances") { showSupplierInvoices() }
            sectionLabel("Finance and reports")
            premiumCard("›", "Financial dashboard", "Sales trends, profit, target progress and payments due") { showFinancialDashboard() }
            premiumCard("›", "Monthly forecast", "Revenue target, projected profit and break-even sales") { showMonthlyForecast() }
            premiumCard("›", "Profitability", "Service and Shop income after product, operating and staff costs") { showProfitability() }
            premiumCard("›", "Business performance", "Compare monthly receipts, supplier payments and cash flow") { showBusinessPerformance() }
            premiumCard("›", "Trends & payments", "Six-month cash flow, due dates and UK personal tax years") { showFinancialOverview() }
            premiumCard("›", "Business expenses", "Schedule monthly overheads and record practice payments") { showExpenses() }
            premiumCard("›", "Accountant export", "Custom date range • Preview and save practice reports") { showAccountantExport() }
            sectionLabel("Team")
            premiumCard("›", "Staff attendance", "Clock in, record breaks and review working hours") { showAttendance() }
            premiumCard("›", "Employee performance", "Appointment values, receipts and practice commission rates") { showEmployeePerformance() }
            premiumCard("›", "Staff costs", "Saved hourly rates, wages and commission estimates") { showStaffCosts() }
        }
        sectionLabel("Available on this device")
        premiumCard("›", "Business profile", "Edit local business details") { businessProfile() }
        premiumCard("▤", "Services & Prices", "Manage your local service catalogue") {
            openChild(Intent(this, ManagementActivity::class.java).putExtra("staff", false))
        }
        premiumCard("♟", "Staff & Working Hours", "Manage local staff and availability") {
            openChild(Intent(this, ManagementActivity::class.java).putExtra("staff", true))
        }
        premiumCard("▣", "All Appointments", "Manage your local diary") { showAppointments() }
        premiumCard("›", "Appointment calendar", "View local appointment availability") { showCalendar() }
        BusinessHubPreview.categories.forEach { category ->
            sectionLabel(category.title)
            category.features.forEach { feature ->
                premiumCard("›", feature.title, if (feature.id == "customers") "Open local customer records" else feature.description) {
                    if (feature.id == "customers") showClients() else showFeaturePreview(feature.id)
                }
            }
        }
        homeAction("Back to settings", "Return to business settings") { showBusinessSettings() }
    }

    private fun showFeaturePreview(id: String) {
        val feature = BusinessHubPreview.find(id)
        if (feature == null) { showBusinessHub(); return }
        activeTab = "Settings"
        activeScreen = "Preview"
        activePreview = feature.id
        screen(feature.title)
        if (id == "portfolio") { showLocalPortfolio(); return }
        if (id == "team") { showEmployeeDrafts(); return }
        if (id == "messages") { showMessagingRehearsal(); return }
        if (id == "marketing") { showLoyaltyPlans(); return }
        if (id == "intelligence") { showWaitingList(); return }
        text("ISOLATED PREVIEW — no live actions")
        text(feature.description)
        text("Example only. No customer records, payments, messages or bookings are changed.")
        when (id) {
            "team" -> {
                sectionLabel("Local team overview")
                text("${readRecords("staff").size} staff records on this device")
                text("Owner, manager and employee permissions are preview only. No invitations or access changes.")
                homeAction("Manage local staff", "Open existing staff and working hours") {
                    openChild(Intent(this, ManagementActivity::class.java).putExtra("staff", true))
                }
            }
            "messages" -> {
                sectionLabel("Communication previews")
                text("Chat, appointment reminders and cancellation notices")
                text("Example reminder: Your appointment is tomorrow.")
                text("Example cancellation: Your appointment has been cancelled. Please contact the business to rearrange.")
                text("Delivery disabled — no email, WhatsApp or push messages are sent.")
            }
            "reports" -> {
                sectionLabel("Local diary overview")
                text("${bookings.size} saved appointments")
                text("${bookings.map { it.client }.distinct().size} distinct client names")
                text("Scheduled appointment values only — not verified revenue or employee takings. Full calendar periods include future appointments.")
                val period = Spinner(this)
                period.adapter = ArrayAdapter(this, android.R.layout.simple_spinner_dropdown_item, listOf("Today", "This week", "This month", "This year"))
                container.addView(period)
                val report = TextView(this).apply { textSize = 16f; setTextColor(dark); setPadding(0, dp(12), 0, dp(12)) }
                container.addView(report)
                period.onItemSelectedListener = object : AdapterView.OnItemSelectedListener {
                    override fun onNothingSelected(parent: AdapterView<*>?) {}
                    override fun onItemSelected(parent: AdapterView<*>?, view: View?, position: Int, id: Long) {
                        val entries = bookings.map { DiaryReporting.Entry(it.date, it.price, it.staffId) }
                        val referenceDate = today()
                        val comparison = DiaryReporting.compare(entries, referenceDate, position)
                        val result = comparison.current
                        report.text = "${comparison.currentWindow.label()}\nAppointments: ${result.count}\nScheduled value: £${result.total.setScale(2).toPlainString()}\nMissing or invalid prices: ${result.unknown}\nAppointments without staff assignment: ${result.unassigned}"
                        val average = result.averageScheduledValue?.let { "£${it.toPlainString()}" } ?: "Unavailable"
                        report.append("\nAverage scheduled value: $average\nValid prices: ${result.pricedCount} of ${result.count} appointments")
                        val staffNames = readRecords("staff").associate { it.optString("id") to it.optString("name") }
                        val previous = comparison.previous
                        report.append("\n\nPrevious period · ${comparison.previousWindow.label()}")
                        report.append("\nAppointments: ${previous.count}\nScheduled value: £${previous.total.setScale(2).toPlainString()}")
                        report.append("\nMissing or invalid prices: ${previous.unknown}")
                        val change = comparison.valueChange
                        val difference = when {
                            change == null -> "Unavailable due to missing or invalid prices"
                            change.signum() == 0 -> "No change"
                            else -> (if (change.signum() > 0) "+£" else "−£") + change.abs().setScale(2).toPlainString()
                        }
                        report.append("\nChange in scheduled value: $difference")
                        val rows = DiaryReporting.byStaff(entries, referenceDate, position)
                        val breakdown = rows.joinToString("\n") { row ->
                            val name = if (row.staffId.isBlank()) "Unassigned" else staffNames[row.staffId]?.takeIf { it.isNotBlank() } ?: "Unavailable staff"
                            "$name: ${row.summary.count} appointments · £${row.summary.total.setScale(2).toPlainString()} scheduled · ${row.summary.unknown} unknown prices"
                        }
                        report.append("\n\nEmployee scheduled values\n" + breakdown.ifBlank { "No appointments in this period." })
                        report.append("\n\nActual takings\nCash: not recorded\nCard: not recorded\nRefunds: not recorded\nTips: not recorded\nNo payment ledger is connected. These amounts are unknown, not zero.")

                    }
                }
                if (packageName == "com.salonbook.pro.isolated") {
                    homeAction("Practice payments", "Record sample receipts and review employee totals for the selected period") {
                        showPracticePayments(period.selectedItemPosition.coerceIn(0, 3))
                    }
                    homeAction("Export practice CSV", "Daily totals for the selected period • No personal details") {
                        exportPracticeReport(period.selectedItemPosition.coerceIn(0, 3))
                    }
                    homeAction("Check the till", "Calculate and optionally save a practice cash-up") { showTillCheck() }
                    homeAction("Cash-up history", "Review saved figures and earlier versions on this device") { showCashUps() }
                }
                homeAction("View appointments", "Inspect the existing local diary") { showAppointments() }
            }
        }
        homeAction("Back to business hub", "Explore other business tools") { showBusinessHub() }
    }

    private fun showCalendar() {
        activeScreen = "Calendar"
        activePreview = ""
        activeTab = "Calendar"
        screen("Appointment calendar")
        container.addView(TextView(this).apply {
            text = "Your appointments, beautifully organised."
            textSize = 16f
            setTextColor(muted)
            setPadding(0, 0, 0, dp(18))
        })

        val datePanel = LinearLayout(this).apply {
            orientation = LinearLayout.VERTICAL
            background = rounded(Color.WHITE, dp(22).toFloat())
            elevation = dp(2).toFloat()
            setPadding(dp(16), dp(12), dp(16), dp(12))
        }
        datePanel.addView(TextView(this).apply {
            text = "SELECTED DATE"
            textSize = 12f
            typeface = Typeface.DEFAULT_BOLD
            setTextColor(purple)
        })
        datePanel.addView(dashboardLabel(FriendlyDate.format(selectedDate, "EEEE").uppercase(Locale.UK), 15f, true).apply { setTextColor(purple) })
        datePanel.addView(dashboardLabel(FriendlyDate.format(selectedDate, "dd MMM yyyy"), 30f, true))
        val controls = LinearLayout(this).apply {
            orientation = LinearLayout.HORIZONTAL
            gravity = Gravity.CENTER_VERTICAL
            isBaselineAligned = false
        }
        fun dateAction(label: String, description: String, action: () -> Unit) {
            val selected = label == "Today" && selectedDate == today()
            val tile = android.widget.FrameLayout(this).apply {
                background = rounded(if (selected) BoustioDesign.deepTeal else mint, dp(12).toFloat())
                contentDescription = description
                isClickable = true
                isFocusable = true
                accessibilityDelegate = object : View.AccessibilityDelegate() {
                    override fun onInitializeAccessibilityNodeInfo(host: View, info: android.view.accessibility.AccessibilityNodeInfo) {
                        super.onInitializeAccessibilityNodeInfo(host, info)
                        info.className = "android.widget.Button"
                        info.isSelected = selected
                    }
                }
                setOnClickListener { action() }
            }
            if (description == "Choose another date") {
                tile.addView(ImageView(this).apply {
                    setImageResource(R.drawable.nav_calendar)
                    setColorFilter(purple)
                    importantForAccessibility = View.IMPORTANT_FOR_ACCESSIBILITY_NO
                }, android.widget.FrameLayout.LayoutParams(dp(24), dp(24), Gravity.CENTER))
            } else {
                tile.addView(TextView(this).apply {
                    text = label
                    textSize = if (label == "‹" || label == "›") 26f else 14f
                    setTextColor(if (selected) Color.WHITE else purple)
                    gravity = Gravity.CENTER
                    includeFontPadding = false
                    typeface = Typeface.DEFAULT_BOLD
                    importantForAccessibility = View.IMPORTANT_FOR_ACCESSIBILITY_NO
                }, android.widget.FrameLayout.LayoutParams(-1, -1))
            }
            controls.addView(tile, LinearLayout.LayoutParams(0, dp(52), 1f).apply { marginEnd = dp(4) })
        }
        dateAction("‹", "Previous day") { selectedDate = FriendlyDate.shift(selectedDate, -1); showCalendar() }
        dateAction("Today", "Go to today") { selectedDate = today(); showCalendar() }
        dateAction("▦", "Choose another date") { pickDate(selectedDate) { selectedDate = it; showCalendar() } }
        dateAction("›", "Next day") { selectedDate = FriendlyDate.shift(selectedDate, 1); showCalendar() }
        datePanel.addView(controls, LinearLayout.LayoutParams(-1, -2).apply { topMargin = dp(8) })
        container.addView(datePanel)

        sectionLabel("Your diary")
        val daily = bookings.filter { it.date == selectedDate }.sortedBy { it.time }
        val diary = LinearLayout(this).apply {
            orientation = LinearLayout.VERTICAL
            background = rounded(mint, dp(18).toFloat())
            setPadding(dp(16), dp(14), dp(16), dp(14))
        }
        diary.addView(dashboardLabel(
            if (daily.size == 1) "1 appointment" else "${daily.size} appointments",
            18f, true
        ))
        diary.addView(TextView(this).apply {
            text = "For ${FriendlyDate.format(selectedDate)}"
            textSize = 13f
            setTextColor(muted)
        })
        container.addView(diary)

        homeAction("New appointment", "Book a client for the selected date") {
            bookingDialog(defaultDate = selectedDate)
        }

        sectionLabel("Appointments")
        if (daily.isEmpty()) {
            val empty = LinearLayout(this).apply {
                orientation = LinearLayout.VERTICAL
                background = rounded(Color.WHITE, dp(20).toFloat())
                elevation = dp(2).toFloat()
                setPadding(dp(20), dp(22), dp(20), dp(22))
            }
            empty.addView(dashboardLabel("No appointments on this date", 17f, true))
            empty.addView(TextView(this).apply {
                text = "Choose another date or create a new appointment."
                textSize = 14f
                setTextColor(muted)
            })
            container.addView(empty)
        } else {
            daily.forEach { bookingCard(it) }
        }

        sectionLabel("Quick actions")
        homeAction("All appointments", "Browse and manage your full diary") {
            showAppointments()
        }
    }

    private val diaryRequest = 7314
    private val diaryUndo = "appointment_import_undo_v1"

    private fun diarySource() = SmartImport.DiarySource(requireNotNull(prefs.getString("bookings", "[]")),
        requireNotNull(prefs.getString("client_records_v1", "[]")),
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
                    if (!isFinishing && !isDestroyed) message("Cannot preview. Check file headings, file size and saved records.")
                }
            }
        }
    }

    private fun changeDiary(source: SmartImport.DiarySource, addition: String?) {
        try {
            synchronized(PracticeLedger::class.java) {
                require(packageName == "com.salonbook.pro.isolated" && source == diarySource())
                val oldToken = prefs.getString(diaryUndo, null)
                val updated = addition ?: SmartImport.undoDiary(source, requireNotNull(oldToken),
                    PracticeLedger(noBackupFilesDir).history().map { it.bookingId }.toSet())
                val token = addition?.let { SmartImport.token(source.bookings, it, source.links()) }
                if (!prefs.edit().putString("bookings", updated).putString(diaryUndo, token).commit()) {
                    val restored = prefs.edit().putString("bookings", source.bookings).putString(diaryUndo, oldToken).commit()
                    message(if (restored) "Save failed. Diary restored." else "Storage error. Check device storage.")
                    if (!restored) finish()
                    return
                }
            }
        } catch (_: Exception) {
            message("Diary unchanged. Check for changed records or linked payments.")
            return
        }
        loadBookings()
        showAppointments()
        message(if (addition == null) "Appointment import undone" else "Appointments added")
    }

    private fun showAppointments() {
        activeScreen = "Appointments"
        activePreview = ""
        screen("All Appointments")
        text("Your complete diary, organised by date and time.")
        if (packageName == "com.salonbook.pro.isolated") {
            homeAction("Import appointments", "Match saved customers, staff and services • Check availability") {
                AlertDialog.Builder(this).setTitle("Appointment CSV or XLSX")
                    .setMessage("Use these five headings and exact saved names. Up to 500 rows in a 1 MB UTF-8 CSV or one-sheet XLSX.\n\nCustomer,Staff,Service,Date,Time\nSam,Alex,Cut,2027-01-04,09:30\n\nUse local time. Set staff hours first. No payments are imported.")
                    .setNegativeButton("Cancel", null)
                    .setPositiveButton("Choose file") { _, _ ->
                        try {
                            startActivityForResult(Intent(Intent.ACTION_OPEN_DOCUMENT).apply {
                                addCategory(Intent.CATEGORY_OPENABLE)
                                type = "*/*"
                                putExtra(Intent.EXTRA_LOCAL_ONLY, true)
                            }, diaryRequest)
                        } catch (_: android.content.ActivityNotFoundException) { message("No file picker available") }
                    }.show()
            }
            if (prefs.contains(diaryUndo)) homeAction("Undo appointment import", "Last batch only • Unchanged records without payments") {
                val source = diarySource()
                AlertDialog.Builder(this).setTitle("Remove the last imported appointments?")
                    .setNegativeButton("Cancel", null)
                    .setPositiveButton("Undo") { _, _ -> changeDiary(source, null) }.show()
            }
        }
        sectionLabel("${bookings.size} saved appointments")

        val sorted = bookings.sortedWith(
            compareBy<Booking> {
                it.date
            }.thenBy {
                it.time
            }
        )

        if (sorted.isEmpty()) {
            text("No appointments saved yet.")
        }

        sorted.forEach {
            bookingCard(it)
        }

        button("Create New Booking") {
            bookingDialog()
        }

        homeAction("Appointment calendar", "Return to your selected diary date") {
            showCalendar()
        }

        button("Back") {
            onBackPressed()
        }
    }

    private fun bookingCard(booking: Booking) {
        val card = LinearLayout(this).apply {
            orientation = LinearLayout.VERTICAL
            setPadding(dp(18), dp(18), dp(18), dp(18))
            background = rounded(Color.WHITE, dp(20).toFloat())
            elevation = dp(2).toFloat()
        }

        val staff = readRecords("staff").firstOrNull {
            it.optString("id") == booking.staffId
        }

        val end = if (booking.duration > 0) {
            "–${formatTime(
                toMinutes(booking.time) + booking.duration
            )}"
        } else {
            ""
        }

        val details = buildString {
            append(
                "${booking.time}$end  •  " +
                    "${booking.client}\n" +
                    "${booking.service}\n" +
                    FriendlyDate.format(booking.date)
            )

            if (staff != null) {
                append(
                    "\nStaff: ${staff.optString("name")}"
                )
            }

            if (booking.price.isNotBlank()) {
                append(
                    "\nPrice: £${booking.price}"
                )
            }

            if (booking.notes.isNotBlank()) {
                append(
                    "\nNotes: ${booking.notes}"
                )
            }
        }

        card.addView(dashboardLabel("SAVED APPOINTMENT", 12f, true).apply { setTextColor(purple) })
        card.addView(TextView(this).apply {
            text = details
            textSize = 16f
            setTextColor(dark)
            setPadding(0, 0, 0, 12)
        })

        card.addView(Button(this).apply {
            text = "Manage appointment  ›"
            isAllCaps = false
            setTextColor(purple)
            background = rounded(mint, dp(12).toFloat())

            setOnClickListener {
                bookingOptions(booking)
            }
        })

        container.addView(
            card,
            LinearLayout.LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT,
                ViewGroup.LayoutParams.WRAP_CONTENT
            ).apply {
                bottomMargin = dp(14)
            }
        )
    }

    private fun bookingOptions(booking: Booking) {
        AlertDialog.Builder(this)
            .setTitle(booking.client)
            .setItems(
                arrayOf(
                    "Edit Booking",
                    "Cancel Booking"
                )
            ) { _, which ->

                if (which == 0) {
                    bookingDialog(booking)
                } else {
                    confirmCancel(booking)
                }
            }
            .setNegativeButton("Close", null)
            .show()
    }

    private fun confirmCancel(booking: Booking) {
        AlertDialog.Builder(this)
            .setTitle("Cancel appointment?")
            .setMessage(
                "Remove ${booking.client}'s " +
                    "appointment on ${FriendlyDate.format(booking.date)} " +
                    "at ${booking.time}?"
            )
            .setPositiveButton(
                "Cancel Appointment"
            ) { _, _ ->

                bookings.removeAll {
                    it.id == booking.id
                }

                saveBookings(booking)
                restoreScreen(if (activeScreen == "ClientDetails") "Clients" else activeScreen, activePreview)

                message(
                    "Appointment cancelled"
                )
                if (packageName == "com.salonbook.pro.isolated" && booking.duration > 0 && booking.staffId.isNotBlank()) {
                    val vacancy = PracticeLedger.Vacancy(booking.date, booking.time, booking.duration, booking.staffId)
                    val waiting = readRecords("local_waiting_list_v1")
                    val matches = waiting.mapNotNull { request ->
                        val slot = waitingSlots(request, vacancy).firstOrNull() ?: return@mapNotNull null
                        request to slot
                    }
                    if (matches.isNotEmpty()) {
                        AlertDialog.Builder(this).setTitle("Opening • ${booking.date}").setItems(matches.map { (request, slot) ->
                            request.optString("name") + " • ${slot.time} • ${slot.durationMinutes} min"
                        }.toTypedArray()) { _, index ->
                            val (request, slot) = matches[index]
                            previewOpening(request, slot, vacancy)
                        }.setNegativeButton("Close", null).show()
                    }
                }
            }
            .setNegativeButton(
                "Keep Booking",
                null
            )
            .show()
    }

    private fun bookingDialog(
        existing: Booking? = null,
        defaultDate: String = selectedDate,
        recovered: Bundle? = null
    ) {
        val services = readRecords("services")
        val staff = readRecords("staff")

        if (
            services.isEmpty() ||
            staff.isEmpty()
        ) {
            AlertDialog.Builder(this)
                .setTitle("Setup required")
                .setMessage(
                    "Add at least one service and " +
                        "one staff member before " +
                        "creating smart bookings."
                )
                .setPositiveButton(
                    "OK",
                    null
                )
                .show()

            return
        }

        val form = LinearLayout(this).apply {
            orientation = LinearLayout.VERTICAL
            setPadding(28, 12, 28, 0)
        }

        fun field(
            hintText: String,
            value: String = ""
        ): EditText = EditText(this).apply {
            hint = hintText
            setSingleLine(true)
            setText(value)
            form.addView(this)
        }

        val client = field(
            "Client name",
            recovered?.getString("client") ?: existing?.client ?: ""
        )

        val knownClients = (bookings.map { it.client } + readRecords("client_records_v1").map { it.optString("name") })
            .map { it.trim() }.filter { it.isNotEmpty() }.distinct().sortedWith(String.CASE_INSENSITIVE_ORDER)
        form.addView(Button(this).apply {
            text = "Choose existing client"
            isAllCaps = false
            isEnabled = knownClients.isNotEmpty()
            setOnClickListener {
                AlertDialog.Builder(this@MainActivity).setTitle("Existing clients")
                    .setItems(knownClients.toTypedArray()) { _, index -> client.setText(knownClients[index]) }.show()
            }
        })
        val notes = field(
            "Notes (optional)",
            recovered?.getString("notes") ?: existing?.notes ?: ""
        )

        val serviceNames = services.map {
            "${it.optString("name")} · " +
                "£${it.optString("price")} · " +
                "${it.optInt("duration")} min"
        }

        val serviceSpinner = Spinner(this).apply {
            adapter = ArrayAdapter(
                this@MainActivity,
                android.R.layout
                    .simple_spinner_dropdown_item,
                serviceNames
            )

            val index = services.indexOfFirst {
                it.optString("id") ==
                    (recovered?.getString("serviceId") ?: existing?.serviceId)
            }

            if (index >= 0) {
                setSelection(index)
            } else if (existing != null) {
                val old = services.indexOfFirst {
                    it.optString("name") ==
                        existing.service
                }

                if (old >= 0) {
                    setSelection(old)
                }
            }
        }

        form.addView(TextView(this).apply {
            text = "Service"
            textSize = 16f
        })

        form.addView(serviceSpinner)

        val staffSpinner = Spinner(this).apply {
            adapter = ArrayAdapter(
                this@MainActivity,
                android.R.layout
                    .simple_spinner_dropdown_item,
                staff.map {
                    "${it.optString("name")} · " +
                        it.optString("role")
                }
            )

            val index = staff.indexOfFirst {
                it.optString("id") ==
                    (recovered?.getString("staffId") ?: existing?.staffId)
            }

            if (index >= 0) {
                setSelection(index)
            }
        }

        form.addView(TextView(this).apply {
            text = "Staff member"
            textSize = 16f
        })

        form.addView(staffSpinner)

        var date =
            recovered?.getString("date") ?: existing?.date ?: defaultDate

        var time =
            recovered?.getString("time") ?: existing?.time ?: "09:00"

        var refreshChoices: () -> Unit = {}
        val dateButton = Button(this).apply {
            text = "Date: $date"
            isAllCaps = false
        }

        dateButton.setOnClickListener {
            pickDate(date) {
                date = it
                dateButton.text = "Date: $date"
                refreshChoices()
            }
        }

        form.addView(dateButton)

        val timeButton = Button(this).apply {
            text = "Time: $time"
            isAllCaps = false
        }

        timeButton.setOnClickListener {
            val parts = time.split(":")

            TimePickerDialog(
                this,
                { _, hour, minute ->

                    time = String.format(
                        Locale.UK,
                        "%02d:%02d",
                        hour,
                        minute
                    )

                    timeButton.text =
                        "Time: $time"
                    refreshChoices()
                },
                parts[0].toInt(),
                parts[1].toInt(),
                true
            ).show()
        }

        form.addView(timeButton)

        val summary = TextView(this).apply { textSize = 16f; setTextColor(muted) }
        form.addView(summary)
        form.addView(TextView(this).apply { text = "Available start times"; textSize = 16f })
        val slots = LinearLayout(this).apply { orientation = LinearLayout.VERTICAL }
        form.addView(slots)
        refreshChoices = refresh@{
            val service = services.getOrNull(serviceSpinner.selectedItemPosition) ?: return@refresh
            val member = staff.getOrNull(staffSpinner.selectedItemPosition) ?: return@refresh
            summary.text = "${service.optString("name")} · £${service.optString("price")} · ${service.optInt("duration")} min\n${member.optString("name")} · ${date} · $time"
            slots.removeAllViews()
            val options = (0 until 1440 step 15).map { formatTime(it) }.filter { candidate ->
                AvailabilityEngine.checkAvailability(date, candidate, member.optString("id"), service.optString("id"),
                    prefs.getString("services", "[]") ?: "[]", prefs.getString("staff", "[]") ?: "[]",
                    prefs.getString("bookings", "[]") ?: "[]", existing?.id.orEmpty()).available
            }
            if (options.isEmpty()) slots.addView(TextView(this).apply { text = "No available times" })
            options.chunked(3).forEach { group ->
                val row = LinearLayout(this)
                group.forEach { candidate ->
                    row.addView(Button(this).apply {
                        text = candidate
                        isAllCaps = false
                        setTextColor(if (candidate == time) Color.WHITE else purple)
                        background = rounded(if (candidate == time) purple else mint, 12f)
                        setOnClickListener { time = candidate; timeButton.text = "Time: $time"; refreshChoices() }
                    }, LinearLayout.LayoutParams(0, dp(48), 1f))
                }
                slots.addView(row)
            }
        }
        val listener = object : AdapterView.OnItemSelectedListener {
            override fun onNothingSelected(parent: AdapterView<*>?) {}
            override fun onItemSelected(parent: AdapterView<*>?, view: View?, position: Int, id: Long) { refreshChoices() }
        }
        serviceSpinner.onItemSelectedListener = listener
        staffSpinner.onItemSelectedListener = listener
        refreshChoices()
        val scroll = ScrollView(this).apply {
            addView(form)
        }

        val dialog = AlertDialog.Builder(this)
            .setTitle(
                if (existing == null) {
                    "New Booking"
                } else {
                    "Edit Booking"
                }
            )
            .setView(scroll)
            .setPositiveButton(
                "Save",
                null
            )
            .setNegativeButton(
                "Cancel",
                null
            )
            .create()

        dialog.setOnDismissListener { activeDraftSnapshot = null }
        dialog.setOnShowListener {
            activeDraftSnapshot = {
                Bundle().apply {
                    putString("existingId", existing?.id)
                    putString("client", client.text.toString())
                    putString("notes", notes.text.toString())
                    putString("serviceId", services.getOrNull(serviceSpinner.selectedItemPosition)?.optString("id"))
                    putString("staffId", staff.getOrNull(staffSpinner.selectedItemPosition)?.optString("id"))
                    putString("date", date)
                    putString("time", time)
                }
            }
            dialog.getButton(
                AlertDialog.BUTTON_POSITIVE
            ).setOnClickListener {

                val name =
                    client.text.toString().trim()

                if (name.isBlank()) {
                    message(
                        "Enter a client name"
                    )
                    return@setOnClickListener
                }

                val service = services[
                    serviceSpinner.selectedItemPosition
                ]

                val member = staff[
                    staffSpinner.selectedItemPosition
                ]

                val duration =
                    service.optInt("duration", 0)

                if (duration <= 0) {
                    message(
                        "Service duration must be positive"
                    )
                    return@setOnClickListener
                }

                val start = toMinutes(time)

                if (
                    start + duration > 1440
                ) {
                    message(
                        "Appointment cannot finish " +
                            "after midnight"
                    )
                    return@setOnClickListener
                }

                val staffId =
                    member.optString("id")

                val availability = AvailabilityEngine.checkAvailability(
                    date = date, time = time, staffId = staffId,
                    serviceId = service.optString("id"),
                    servicesJson = prefs.getString("services", "[]") ?: "[]",
                    staffJson = prefs.getString("staff", "[]") ?: "[]",
                    bookingsJson = prefs.getString("bookings", "[]") ?: "[]",
                    excludeBookingId = existing?.id.orEmpty()
                )
                if (!availability.available) {
                    message(availability.reason)
                    return@setOnClickListener
                }

                val booking =
                    existing ?: Booking(
                        UUID.randomUUID()
                            .toString(),
                        "",
                        "",
                        "",
                        "",
                        ""
                    )

                booking.client = name

                booking.service =
                    service.optString("name")

                booking.serviceId =
                    service.optString("id")

                booking.staffId = staffId
                booking.duration = duration

                booking.price =
                    service.optString("price")

                booking.date = date
                booking.time = time

                booking.notes =
                    notes.text.toString().trim()

                if (existing == null) {
                    bookings.add(booking)
                }

                saveBookings()

                selectedDate = date

                dialog.dismiss()
                showCalendar()

                message("Booking saved")
            }
        }

        dialog.setCancelable(false)
        dialog.setCanceledOnTouchOutside(false)
        dialog.setOnKeyListener { _, keyCode, event ->
            if (keyCode == android.view.KeyEvent.KEYCODE_BACK) {
                if (event.action == android.view.KeyEvent.ACTION_UP) {
                    AlertDialog.Builder(this).setTitle("Discard unsaved changes?")
                        .setPositiveButton("Discard") { _, _ -> dialog.dismiss() }
                        .setNegativeButton("Keep editing", null).show()
                }
                true
            } else false
        }
        dialog.show()
        dialog.getButton(AlertDialog.BUTTON_NEGATIVE).setOnClickListener {
            AlertDialog.Builder(this).setTitle("Discard unsaved changes?")
                .setPositiveButton("Discard") { _, _ -> dialog.dismiss() }
                .setNegativeButton("Keep editing", null).show()
        }
    }

    private fun toMinutes(time: String): Int {
        val parts = time.split(":")

        return parts[0].toInt() * 60 +
            parts[1].toInt()
    }

    private fun formatTime(minutes: Int): String =
        String.format(
            Locale.UK,
            "%02d:%02d",
            minutes / 60,
            minutes % 60
        )

    // Supported working hours:
    // Mon-Fri 09:00-17:00
    // Mon,Wed,Fri 09:00-17:00
    // Mon 09:00-17:00
    // 09:00-17:00

    private fun withinWorkingHours(
        hours: String,
        date: String,
        start: Int,
        end: Int
    ): Boolean {

        val pattern = Regex(
            "^(?:(.+?)\\s+)?(\\d{2}:\\d{2})\\s*-\\s*(\\d{2}:\\d{2})$",
            RegexOption.IGNORE_CASE
        )

        val match =
            pattern.matchEntire(
                hours.trim()
            ) ?: return false

        val from = runCatching {
            toMinutes(
                match.groupValues[2]
            )
        }.getOrNull() ?: return false

        val until = runCatching {
            toMinutes(
                match.groupValues[3]
            )
        }.getOrNull() ?: return false

        if (
            from !in 0..1439 ||
            until !in 1..1440 ||
            from >= until
        ) {
            return false
        }

        val days =
            match.groupValues[1].trim()

        if (days.isNotEmpty()) {
            val parsed = runCatching {
                SimpleDateFormat(
                    "yyyy-MM-dd",
                    Locale.UK
                ).apply {
                    isLenient = false
                }.parse(date)
            }.getOrNull() ?: return false

            val calendar =
                Calendar.getInstance().apply {
                    time = parsed
                }

            val current =
                (
                    calendar.get(
                        Calendar.DAY_OF_WEEK
                    ) + 5
                ) % 7

            val names = listOf(
                "mon",
                "tue",
                "wed",
                "thu",
                "fri",
                "sat",
                "sun"
            )

            val allowed =
                mutableSetOf<Int>()

            for (
                part in days
                    .lowercase(Locale.UK)
                    .split(",")
            ) {
                val bounds =
                    part.trim().split("-")

                if (
                    bounds.size !in 1..2
                ) {
                    return false
                }

                val first = names.indexOf(
                    bounds[0]
                        .trim()
                        .take(3)
                )

                if (first < 0) {
                    return false
                }

                if (bounds.size == 1) {
                    allowed.add(first)
                } else {
                    val last =
                        names.indexOf(
                            bounds[1]
                                .trim()
                                .take(3)
                        )

                    if (last < 0) {
                        return false
                    }

                    var day = first

                    for (step in 0..6) {
                        allowed.add(day)

                        if (day == last) {
                            break
                        }

                        day = (day + 1) % 7
                    }
                }
            }

            if (current !in allowed) {
                return false
            }
        }

        return start >= from &&
            end <= until
    }

    private fun pickDate(
        current: String,
        onPicked: (String) -> Unit
    ) {
        val parts = current.split("-")

        DatePickerDialog(
            this,
            { _, year, month, day ->

                onPicked(
                    String.format(
                        Locale.UK,
                        "%04d-%02d-%02d",
                        year,
                        month + 1,
                        day
                    )
                )
            },
            parts[0].toInt(),
            parts[1].toInt() - 1,
            parts[2].toInt()
        ).show()
    }

    private fun showClients() {
        activeScreen = "Clients"
        activePreview = ""
        activeTab = "Clients"
        screen("Your clients")
        container.addView(TextView(this).apply {
            text = "Manage client profiles and appointment history."
            textSize = 16f
            setTextColor(muted)
        })
        sectionLabel("Client management")
        premiumCard("+", "Open client directory", "Add, edit and search saved client profiles") {
            openChild(Intent(this, ClientActivity::class.java))
        }
        sectionLabel("Appointment clients")
        val clientCounts = bookings.groupingBy { it.client.trim() }.eachCount()
        val names = clientCounts.keys.filter { it.isNotEmpty() }
            .sortedWith(String.CASE_INSENSITIVE_ORDER)
        if (names.isEmpty()) {
            premiumCard("♙", "No appointment clients yet",
                "Create a booking or add a client profile") {
                openChild(Intent(this, ClientActivity::class.java))
            }
        } else {
            names.forEach { name ->
                val count = clientCounts.getValue(name)
                premiumCard("♙", name, "$count appointment(s) • view history") {
                    showClientDetails(name)
                }
            }
        }
    }

    private fun showClientDetails(clientName: String) {
        activeScreen = "ClientDetails"
        activePreview = ""
        activeTab = "Clients"
        screen(clientName)
        sectionLabel("Appointment history")
        val history = bookings.filter { it.client.trim() == clientName }
            .sortedWith(compareByDescending<Booking> { it.date }.thenByDescending { it.time })
        if (history.isEmpty()) text("No appointments yet")
        history.forEach { bookingCard(it) }
        homeAction("Search saved client profiles", "Find contact details and notes in the client directory") {
            openChild(Intent(this, ClientActivity::class.java).putExtra("boustio_client_query", clientName))
        }
        homeAction("Back to clients", "Return to client directory") { showClients() }
    }

    private fun saveBookings(cancelledBooking: Booking? = null) {
        val array = JSONArray()

        bookings.forEach { booking ->
            array.put(
                JSONObject().apply {
                    put("id", booking.id)
                    put("client", booking.client)
                    put("service", booking.service)
                    put("date", booking.date)
                    put("time", booking.time)
                    put("notes", booking.notes)
                    put(
                        "serviceId",
                        booking.serviceId
                    )
                    put(
                        "staffId",
                        booking.staffId
                    )
                    put(
                        "duration",
                        booking.duration
                    )
                    put(
                        "price",
                        booking.price
                    )
                }
            )
        }

        val editor = prefs.edit()
        if (packageName == "com.salonbook.pro.isolated" && cancelledBooking != null && cancelledBooking.id.isNotBlank()) {
            val id = cancelledBooking.id
            val now = java.time.Instant.now()
            val rule = bookingPolicy()
            val snapshot = JSONObject().put("at", now.toString()).put("hours", rule.hours)
                .put("retain", rule.retainLateDeposit).put("notice", rule.notice(bookingStart(cancelledBooking), now))
            editor.putString("practice_cancelled_v1_$id", today())
                .putString("practice_notice_v1_$id", snapshot.toString())
                .remove("practice_absent_v1_$id")
        }
        editor.putString(
                "bookings",
                array.toString()
            )
            .apply()
    }

    private fun loadBookings() {
        bookings.clear()

        try {
            val array = JSONArray(
                prefs.getString(
                    "bookings",
                    "[]"
                ) ?: "[]"
            )

            for (
                i in 0 until array.length()
            ) {
                val item =
                    array.getJSONObject(i)

                bookings.add(
                    Booking(
                        item.optString("id"),
                        item.optString("client"),
                        item.optString("service"),
                        item.optString("date"),
                        item.optString("time"),
                        item.optString("notes"),
                        item.optString("serviceId"),
                        item.optString("staffId"),
                        item.optInt(
                            "duration",
                            0
                        ),
                        item.optString("price")
                    )
                )
            }
        } catch (_: Exception) {
            message(
                "Could not load saved bookings"
            )
        }
    }

    private fun message(value: String) {
        Toast.makeText(
            this,
            value,
            Toast.LENGTH_SHORT
        ).show()
    }
}
