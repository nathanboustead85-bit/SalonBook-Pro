package com.salonbook.pro

import android.app.Activity
import android.os.Bundle
import android.os.Handler
import android.os.Looper
import android.widget.*
import org.json.JSONObject
import java.net.URL
import java.net.HttpURLConnection
import java.util.concurrent.Executors

// Emulator-only transport. No production URL, persistence, or Firebase default app.
internal class EmulatorEmployeeTransport {
    private fun request(url: String, token: String? = null, body: JSONObject? = null): JSONObject {
        val connection = URL(url).openConnection() as HttpURLConnection
        try {
            connection.instanceFollowRedirects=false
            connection.useCaches=false
            connection.connectTimeout=5000
            connection.readTimeout=5000
            connection.setRequestProperty("X-Boustio-Synthetic","emulator-test")
            if(token!=null) connection.setRequestProperty("Authorization","Bearer "+token)
            if(body!=null){
                connection.requestMethod="POST"
                connection.doOutput=true
                connection.setRequestProperty("Content-Type","application/json")
                connection.outputStream.use{it.write(body.toString().toByteArray(Charsets.UTF_8))}
            }
            check(connection.responseCode==200)
            val output=java.io.ByteArrayOutputStream()
            connection.inputStream.use{stream->
                val buffer=ByteArray(4096)
                while(true){val n=stream.read(buffer);if(n<0)break;check(output.size()+n<=1048576);output.write(buffer,0,n)}
            }
            return JSONObject(output.toString("UTF-8"))
        }finally{connection.disconnect()}
    }
    fun signIn(email:String,password:String):String =
        request("http://10.0.2.2:9099/identitytoolkit.googleapis.com/v1/accounts:signInWithPassword?key=demo-key",body=JSONObject().put("email",email).put("password",password).put("returnSecureToken",true)).getString("idToken")
    fun onboarded(token:String):JSONObject = request("http://10.0.2.2:18766/api/business-setup?calendar=1",token).also{
        check(it.get("synthetic")==true && it.get("acceptingBookings")==false)
        it.getJSONArray("appointments")
    }
    fun searchCustomers(query:String,token:String):List<String> {
        require(query.trim().length>=2 && query.length<=80)
        val encoded=java.net.URLEncoder.encode(query,"UTF-8")
        val result=request("http://10.0.2.2:18766/api/business-customers?slug=kody-blends&pageSize=20&search="+encoded,token)
        check(result.getString("slug")=="kody-blends" && result.get("previewOnly")==true && result.get("acceptingBookings")==false)
        val rows=result.getJSONArray("customers")
        check(rows.length()<=20)
        val ids=mutableSetOf<String>()
        val labels=(0 until rows.length()).map{rows.getJSONObject(it)}.map{
            check(ids.add(it.getString("id")))
            it.getString("label")
        }
        return labels+if(result.isNull("nextCursor"))emptyList() else listOf("More matches — refine your search")
    }
    fun read(route:String,date:String,token:String):JSONObject {
        require(route in setOf("calendar","customers"))
        require(java.time.LocalDate.parse(date).toString()==date)
        val suffix=if(route=="calendar") "business-calendar?slug=kody-blends&date="+date else "business-customers?slug=kody-blends"
        return request("http://10.0.2.2:18766/api/"+suffix,token).also{
            check(it.getString("slug")=="kody-blends")
            check(it.get("previewOnly")==true && it.get("acceptingBookings")==false)
            if(route=="calendar")check(it.getString("date")==date)
            it.getJSONArray(if(route=="calendar")"appointments" else "customers")
        }
    }
}

class EmulatorEmployeeActivity : Activity() {
    private val worker=Executors.newSingleThreadExecutor()
    private val handler=Handler(Looper.getMainLooper())
    private val transport=EmulatorEmployeeTransport()
    private var token:String?=null
    private var epoch=0
    private var searchRevision=0L
    private var foreground=false
    private var busy=false
    private var onboarded=false
    private lateinit var calendar:TextView
    private lateinit var customers:TextView
    private lateinit var status:TextView
    private lateinit var date:EditText
    private lateinit var search:EditText
    private lateinit var searchResults:TextView
    private fun clear(){calendar.text="";customers.text="";searchResults.text=""}
    private val tick=object:Runnable{
        override fun run(){refresh();handler.postDelayed(this,3000)}
    }
    override fun onCreate(savedInstanceState:Bundle?){
        super.onCreate(savedInstanceState)
        val root=LinearLayout(this).apply{orientation=LinearLayout.VERTICAL}
        fun label(s:String)=TextView(this).apply{text=s;root.addView(this)}
        fun field(h:String)=EditText(this).apply{hint=h;isSaveEnabled=false;root.addView(this)}
        fun button(s:String,action:()->Unit)=Button(this).apply{text=s;setOnClickListener{action()};root.addView(this)}
        label("Boustio — isolated emulator only")
        val email=field("Synthetic employee email")
        val password=field("Synthetic password").apply{inputType=129}
        date=field("Calendar date YYYY-MM-DD").apply{setText(java.time.LocalDate.now().toString())}
        status=label("Signed out")
        calendar=label("");customers=label("")
        search=field("Search customer name").apply{filters=arrayOf(android.text.InputFilter.LengthFilter(80))}
        searchResults=label("")
        search.addTextChangedListener(object:android.text.TextWatcher{
            override fun beforeTextChanged(s:CharSequence?,start:Int,count:Int,after:Int){}
            override fun onTextChanged(s:CharSequence?,start:Int,before:Int,count:Int){searchRevision++;searchResults.text=""}
            override fun afterTextChanged(s:android.text.Editable?){}
        })
        button("Search customers"){refresh()}
        button("Sign in"){
            val e=email.text.toString();val p=password.text.toString();password.text.clear()
            epoch++;val expected=epoch;token=null;clear();status.text="Signing in"
            worker.execute{
                val result=runCatching{transport.signIn(e,p)}.getOrNull()
                handler.post{if(foreground&&epoch==expected){token=result;status.text=if(result==null)"Sign-in rejected" else "Emulator session";refresh()}}
            }
        }
        button("New business calendar"){epoch++;onboarded=true;clear();refresh()}
        button("Refresh"){refresh()}
        button("Sign out"){epoch++;token=null;onboarded=false;clear();status.text="Signed out"}
        setContentView(ScrollView(this).apply{addView(root)})
    }
    private fun refresh(){
        if(!foreground||busy)return
        clear()
        val session=token?:return
        val expected=epoch
        val day=date.text.toString()
        val ownerMode=onboarded
        val query=search.text.toString()
        val expectedSearchRevision=searchRevision
        busy=true
        worker.execute{
            if(ownerMode){
                val rows=runCatching{
                    val data=transport.onboarded(session).getJSONArray("appointments")
                    val ids=mutableSetOf<String>()
                    (0 until data.length()).map{data.getJSONObject(it)}.map{
                        check(ids.add(it.getString("id")))
                        listOf("date","start","end","service","staff","status").joinToString(" · "){key->it.getString(key)}
                    }.joinToString("\n")
                }.getOrNull()
                handler.post{
                    busy=false
                    if(foreground&&epoch==expected&&token==session){
                        calendar.text=rows?:""
                        status.text=if(rows==null)"Access unavailable" else "New business calendar verified"
                    }
                }
                return@execute
            }
            val a=runCatching{transport.read("calendar",day,session).getJSONArray("appointments").length()}.getOrNull()
            val b=runCatching{transport.read("customers",day,session).getJSONArray("customers").length()}.getOrNull()
            val matches=if(query.trim().length>=2)runCatching{transport.searchCustomers(query,session)}.getOrNull() else null
            handler.post{
                busy=false
                if(foreground&&epoch==expected&&token==session&&date.text.toString()==day){
                    calendar.text=if(a==null)"" else "Calendar appointments: "+a
                    customers.text=if(b==null)"" else "Customer records: "+b
                    if(searchRevision==expectedSearchRevision&&search.text.toString()==query)searchResults.text=if(matches==null)"" else if(matches.isEmpty())"No matching customers" else matches.joinToString("\n")
                    status.text=if(a==null&&b==null&&matches==null)"Access unavailable" else "Emulator read verified"
                }
            }
        }
    }
    override fun onResume(){super.onResume();foreground=true;handler.post(tick)}
    override fun onPause(){foreground=false;epoch++;token=null;clear();handler.removeCallbacks(tick);super.onPause()}
    override fun onDestroy(){worker.shutdownNow();super.onDestroy()}
}
