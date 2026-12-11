'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs');
const src=fs.readFileSync('app/src/main/java/com/salonbook/pro/MainActivity.kt','utf8');
const gates=require('../security/phase51-consolidated-gates.json');
const clients=fs.readFileSync('app/src/main/java/com/salonbook/pro/ClientActivity.kt','utf8');
test('premium client directory and empty state are implemented',()=>{
 for(const phrase of ['CLIENT DIRECTORY','No clients yet','card("+ Add client"','bottomNavigation()','visible.forEach { name ->','background = surface('])assert.ok(clients.includes(phrase),phrase);
 assert.ok(clients.includes('surface(color: Int = Color.WHITE)'));
 assert.ok(src.includes('ClientActivity::class.java'));
 assert.ok(src.includes('bookingDialog()'));
 assert.ok(src.includes('showClients()'));
});
test('client list and history use local bookings without changing them',()=>{
 for(const phrase of ['val bookingNames = readBookingNames()', 'optString("client")?.trim()?.takeIf { it.isNotBlank() }','distinctBy { it.lowercase(Locale.UK) }','sortedWith(String.CASE_INSENSITIVE_ORDER)','appointmentHistory(name)','entries.forEach { booking ->','getSharedPreferences("salonbook_data", MODE_PRIVATE)'])assert.ok(clients.includes(phrase),phrase);
 const history = clients.match(/private fun appointmentHistory\(name: String\)[\s\S]*?\n    \}/)[0];
 assert.ok(history.includes('prefs.getString("bookings"'));
 assert.ok(history.includes('booking.optString("client").trim().equals(name, true)'));
});
test('no invented contact information or unsafe migration',()=>{
 const history = clients.match(/private fun appointmentHistory\(name: String\)[\s\S]*?\n    \}/)[0];
 const names = clients.match(/private fun readBookingNames\(\)[\s\S]*?\n    \}/)[0];
 assert.ok(names.includes('prefs.getString("bookings"'));
 assert.doesNotMatch(names + history,/contactPhone|contactEmail|phoneNumber|emailAddress|SharedPreferences\(|prefs\.edit\(/);
 assert.doesNotMatch(clients,/putString\("bookings"|prefs\.edit\(\)\.clear\(/);
 for(const phrase of ['getSharedPreferences("salonbook_data", MODE_PRIVATE)','saveBookings()','loadBookings()'])assert.ok(src.includes(phrase),phrase);
 for(const gate of Object.values(gates.gates))assert.equal(gate.status,'OPEN');
 for(const key of ['messaging','liveBookings','payments','deployment'])assert.equal(gates[key],false);
 assert.equal(gates.originalAndroidAppointments,'DO_NOT_TOUCH');
});
