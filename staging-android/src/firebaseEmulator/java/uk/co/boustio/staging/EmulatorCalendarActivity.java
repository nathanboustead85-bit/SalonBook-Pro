package uk.co.boustio.staging;
import android.app.Activity;
import android.os.Bundle;
import android.widget.*;
import com.google.firebase.auth.FirebaseAuth;
import com.google.android.gms.tasks.Tasks;
import java.net.*;
import java.io.*;
import java.util.concurrent.*;
import org.json.*;
public final class EmulatorCalendarActivity extends Activity {
 private final ExecutorService worker=Executors.newSingleThreadExecutor();
 private final android.os.Handler retryHandler=new android.os.Handler(android.os.Looper.getMainLooper());
 private int retries;
 private boolean inFlight;
 private long lastRefresh;
 private static final long AUTO_REFRESH_MS=5000;
 private android.net.ConnectivityManager connectivity;
 private final Runnable networkCheck=new Runnable(){
  public void run(){
   if(!active)return;
   boolean online=connectivity.getActiveNetwork()!=null;
   if(!online){if(!rows.getText().toString().equals("Network disconnected")){generation++;inFlight=false;rows.setText("Network disconnected");}}
   else if(auth.getCurrentUser()!=null&&!inFlight&&(rows.getText().toString().equals("Network disconnected")||android.os.SystemClock.elapsedRealtime()-lastRefresh>=AUTO_REFRESH_MS))refresh();
   retryHandler.removeCallbacks(this);retryHandler.postDelayed(this,500);
  }
 };
 private final android.net.ConnectivityManager.NetworkCallback networkCallback=new android.net.ConnectivityManager.NetworkCallback(){
  @Override public void onAvailable(android.net.Network n){runOnUiThread(()->{if(active)refresh();});}
  @Override public void onLost(android.net.Network n){runOnUiThread(()->{if(active){generation++;inFlight=false;retryHandler.removeCallbacksAndMessages(null);rows.setText("Network disconnected");retryHandler.postDelayed(networkCheck,250);}});}
 };
 private TextView rows; private int generation; private boolean active; private FirebaseAuth auth;
 @Override public void onCreate(Bundle state){
  super.onCreate(state);
  connectivity=getSystemService(android.net.ConnectivityManager.class);
  auth=FirebaseAuth.getInstance(com.google.firebase.FirebaseApp.getInstance(getIntent().getStringExtra("testApp")));
  LinearLayout panel=new LinearLayout(this);panel.setOrientation(1);panel.setPadding(32,64,32,32);panel.setBackgroundColor(0xfff4f9f8);
  TextView title=new TextView(this);title.setText("Boustio | Emulator TEST");title.setTextSize(24);title.setTextColor(0xff087f80);title.setTypeface(null,android.graphics.Typeface.BOLD);panel.addView(title);
  Button refresh=new Button(this);refresh.setText("Refresh calendar");panel.addView(refresh);refresh.setOnClickListener(v->refresh());
  Button logout=new Button(this);logout.setText("Sign out");panel.addView(logout);logout.setOnClickListener(v->{generation++;inFlight=false;retryHandler.removeCallbacksAndMessages(null);auth.signOut();rows.setText("Signed out");});
  rows=new TextView(this);rows.setTextSize(18);rows.setTextColor(0xff173c40);rows.setPadding(16,24,16,24);panel.addView(rows);setContentView(panel);
 }
 @Override protected void onStart(){super.onStart();active=true;connectivity.registerDefaultNetworkCallback(networkCallback);retryHandler.postDelayed(networkCheck,500);if(connectivity.getActiveNetwork()==null)rows.setText("Network disconnected");}
 @Override protected void onStop(){active=false;connectivity.unregisterNetworkCallback(networkCallback);generation++;retryHandler.removeCallbacksAndMessages(null);rows.setText("");super.onStop();}
 @Override protected void onDestroy(){worker.shutdownNow();super.onDestroy();}
 void refresh(){if(!active||inFlight)return;retries=0;retryHandler.removeCallbacksAndMessages(null);retryHandler.postDelayed(networkCheck,500);attempt();}
 private void attempt(){
  int request=++generation;lastRefresh=android.os.SystemClock.elapsedRealtime();
  if(rows.getText().length()==0)rows.setText("Loading calendar");
  if(connectivity.getActiveNetwork()==null){rows.setText("Network disconnected");return;}
  if(auth.getCurrentUser()==null){rows.setText("Signed out");return;}
  String uid=auth.getCurrentUser().getUid();
  inFlight=true;
  worker.execute(()->{
   String result; boolean retryable=false;
   try{
    String token=Tasks.await(auth.getCurrentUser().getIdToken(false),30,TimeUnit.SECONDS).getToken();
    HttpURLConnection c=(HttpURLConnection)new URL(getIntent().getBooleanExtra("unifiedCalendarTest",false)?"http://10.0.2.2:8766/api/emulator/calendar?businessId="+URLEncoder.encode(uid,"UTF-8"):"http://10.0.2.2:8765/calendar").openConnection();
    c.setInstanceFollowRedirects(false);c.setConnectTimeout(5000);c.setReadTimeout(60000);c.setRequestProperty("Authorization","Bearer "+token);
    try{
     int status=c.getResponseCode();if(status!=200){retryable=status==429||status>=500;throw new IOException("Rejected");}
     byte[] bytes=c.getInputStream().readNBytes(1048577);if(bytes.length>1048576)throw new IOException("Oversize");
     String body=new String(bytes,java.nio.charset.StandardCharsets.UTF_8);if(!CalendarPayload.valid(body))throw new IOException("Invalid");
     JSONArray a=new JSONObject(body).getJSONArray("appointments");StringBuilder b=new StringBuilder();
     for(int i=0;i<a.length();i++){JSONObject r=a.getJSONObject(i);b.append(r.getString("id")).append(" | ").append(r.getString("date")).append(" | ").append(r.getString("start")).append(" | ").append(r.getString("status")).append(" | ").append(r.getInt("revision")).append("\n");}
     result=b.length()==0?"No appointments":b.toString();
    }finally{c.disconnect();}
   }catch(Exception e){if(e instanceof java.net.SocketException||e instanceof java.net.SocketTimeoutException)retryable=true;result="Calendar unavailable — refresh to retry";}
   String display=result;boolean retry=retryable;runOnUiThread(()->{if(request==generation)inFlight=false;if(active&&request==generation&&auth.getCurrentUser()!=null&&uid.equals(auth.getCurrentUser().getUid())){rows.setText(display);if(retry&&retries<3){long delay=1000L<<retries++;retryHandler.postDelayed(()->{if(active&&request==generation)attempt();},delay);}}});
  });
 }
 String displayed(){return rows.getText().toString();}
}
