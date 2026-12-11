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
   if(!online){if(!rows.getText().toString().equals("Network disconnected")){generation++;inFlight=false;showStatus("Network disconnected");}}
   else if(auth.getCurrentUser()!=null&&!inFlight&&(rows.getText().toString().equals("Network disconnected")||android.os.SystemClock.elapsedRealtime()-lastRefresh>=AUTO_REFRESH_MS))refresh();
   retryHandler.removeCallbacks(this);retryHandler.postDelayed(this,500);
  }
 };
 private final android.net.ConnectivityManager.NetworkCallback networkCallback=new android.net.ConnectivityManager.NetworkCallback(){
  @Override public void onAvailable(android.net.Network n){runOnUiThread(()->{if(active)refresh();});}
  @Override public void onLost(android.net.Network n){runOnUiThread(()->{if(active){generation++;inFlight=false;retryHandler.removeCallbacksAndMessages(null);showStatus("Network disconnected");retryHandler.postDelayed(networkCheck,250);}});}
 };
 private TextView rows; private LinearLayout cards; private int generation; private boolean active; private FirebaseAuth auth;
 @Override public void onCreate(Bundle state){
  super.onCreate(state);
  if(getActionBar()!=null)getActionBar().hide();
  getWindow().getDecorView().setSystemUiVisibility(android.view.View.SYSTEM_UI_FLAG_LIGHT_STATUS_BAR);
  getWindow().setStatusBarColor(0xfff4f9f8);
  connectivity=getSystemService(android.net.ConnectivityManager.class);
  auth=FirebaseAuth.getInstance(com.google.firebase.FirebaseApp.getInstance(getIntent().getStringExtra("testApp")));
  LinearLayout panel=new LinearLayout(this);panel.setOrientation(1);panel.setPadding(dp(16),dp(24),dp(16),dp(16));
  panel.setOnApplyWindowInsetsListener((v,insets)->{v.setPadding(dp(16)+insets.getSystemWindowInsetLeft(),dp(16)+insets.getSystemWindowInsetTop(),dp(16)+insets.getSystemWindowInsetRight(),dp(16)+insets.getSystemWindowInsetBottom());return insets;});panel.setBackgroundColor(0xfff4f9f8);
  TextView title=new TextView(this);title.setText("boustio");title.setTextSize(24);title.setTextColor(0xff087f80);title.setTypeface(null,android.graphics.Typeface.BOLD);panel.addView(title);
  TextView subtitle=new TextView(this);subtitle.setText("Your calendar · Emulator TEST");subtitle.setTextColor(0xff173c40);subtitle.setTextSize(16);panel.addView(subtitle);
  Button refresh=new Button(this);refresh.setText("Refresh calendar");styleButton(refresh,true);panel.addView(refresh);refresh.setOnClickListener(v->refresh());
  Button logout=new Button(this);logout.setText("Sign out");styleButton(logout,false);panel.addView(logout);logout.setOnClickListener(v->{generation++;inFlight=false;retryHandler.removeCallbacksAndMessages(null);auth.signOut();showStatus("Signed out");});
  rows=new TextView(this);rows.setTextSize(18);rows.setTextColor(0xff173c40);rows.setPadding(16,24,16,24);panel.addView(rows);rows.setVisibility(android.view.View.GONE);cards=new LinearLayout(this);cards.setOrientation(1);panel.addView(cards);ScrollView scroll=new ScrollView(this);scroll.setFillViewport(true);scroll.addView(panel);setContentView(scroll);panel.requestApplyInsets();
 }
 @Override protected void onStart(){super.onStart();active=true;connectivity.registerDefaultNetworkCallback(networkCallback);retryHandler.postDelayed(networkCheck,500);if(connectivity.getActiveNetwork()==null)showStatus("Network disconnected");}
 @Override protected void onStop(){active=false;connectivity.unregisterNetworkCallback(networkCallback);generation++;inFlight=false;retryHandler.removeCallbacksAndMessages(null);showStatus("");super.onStop();}
 @Override protected void onDestroy(){worker.shutdownNow();super.onDestroy();}
 void refresh(){if(!active||inFlight)return;retries=0;retryHandler.removeCallbacksAndMessages(null);retryHandler.postDelayed(networkCheck,500);attempt();}
 private void attempt(){
  int request=++generation;lastRefresh=android.os.SystemClock.elapsedRealtime();
  if(rows.getText().length()==0)showStatus("Loading calendar");
  if(connectivity.getActiveNetwork()==null){showStatus("Network disconnected");return;}
  if(auth.getCurrentUser()==null){showStatus("Signed out");return;}
  String uid=auth.getCurrentUser().getUid();
  inFlight=true;
  worker.execute(()->{
   String result; String validatedBody=null; boolean retryable=false; boolean rejected=false;
   try{
    String token=Tasks.await(auth.getCurrentUser().getIdToken(false),30,TimeUnit.SECONDS).getToken();
    boolean unified=getIntent().getBooleanExtra("unifiedCalendarTest",false);
    String body;
    if(unified){
     java.time.LocalDate today=java.time.LocalDate.now(java.time.ZoneOffset.UTC);
     String from=today.toString(),to=today.plusDays(31).toString();
     int size=1; // Force pagination in the isolated integration test.
     CalendarPageAccumulator pages=new CalendarPageAccumulator(from,to,size);
     String base="http://10.0.2.2:8766/api/emulator/calendar?businessId="+URLEncoder.encode(uid,"UTF-8")+"&from="+from+"&to="+to+"&pageSize="+size+"&consistent=1";
     JSONObject cursor=null;
     String snapshot=null;
     int count=0;
     do{
      if(++count>5001||auth.getCurrentUser()==null||!uid.equals(auth.getCurrentUser().getUid())||connectivity.getActiveNetwork()==null)throw new IOException("Interrupted");
      String url=base+(cursor==null?"":"&afterDate="+URLEncoder.encode(cursor.getString("date"),"UTF-8")+"&afterId="+URLEncoder.encode(cursor.getString("id"),"UTF-8")+"&snapshot="+snapshot);
      JSONObject page=new JSONObject(readCalendarPage(url,token));
      Object fingerprint=page.remove("snapshot");
      if(!(fingerprint instanceof String hash)||!hash.matches("[a-f0-9]{64}"))throw new IOException("Invalid snapshot");
      if(snapshot!=null&&!snapshot.equals(hash))throw new RetryableCalendarException();
      snapshot=hash;
      cursor=pages.append(page.toString());
     }while(cursor!=null);
     body=pages.finish();
    }else{
     body=readCalendarPage("http://10.0.2.2:8765/calendar",token);
     if(!CalendarPayload.valid(body))throw new IOException("Invalid");
    }
     JSONArray a=new JSONObject(body).getJSONArray("appointments");StringBuilder b=new StringBuilder();
     for(int i=0;i<a.length();i++){JSONObject r=a.getJSONObject(i);b.append(r.getString("id")).append(" | ").append(r.getString("date")).append(" | ").append(r.getString("start")).append(" | ").append(r.getString("status")).append(" | ").append(r.getInt("revision")).append("\n");}
     result=b.length()==0?"No appointments":b.toString();validatedBody=body;
   }catch(Exception e){Throwable cause=e;while(cause.getCause()!=null&&cause.getCause()!=cause)cause=cause.getCause();rejected=e instanceof RejectedSessionException||cause instanceof com.google.firebase.auth.FirebaseAuthInvalidUserException; if(e instanceof java.net.SocketException||e instanceof java.net.SocketTimeoutException||e instanceof RetryableCalendarException)retryable=true;result="Calendar unavailable — refresh to retry";}
   String display=result;String payload=validatedBody;boolean retry=retryable;boolean denied=rejected;runOnUiThread(()->{if(request==generation)inFlight=false;if(active&&request==generation&&auth.getCurrentUser()!=null&&uid.equals(auth.getCurrentUser().getUid())){if(denied){generation++;inFlight=false;retryHandler.removeCallbacksAndMessages(null);auth.signOut();showStatus("Access withdrawn — sign in again");return;}if(payload==null)showStatus(display);else renderCards(display,payload);if(retry&&CalendarRetryPolicy.delay(retries)>=0){long delay=CalendarRetryPolicy.delay(retries++);inFlight=true;retryHandler.postDelayed(()->{if(active&&request==generation){inFlight=false;attempt();}},delay);}}});
  });
 }
 private static final class RejectedSessionException extends IOException {}
 private static final class RetryableCalendarException extends IOException {}
 private String readCalendarPage(String url,String token)throws Exception{
  HttpURLConnection c=(HttpURLConnection)new URL(url).openConnection();
  c.setInstanceFollowRedirects(false);c.setConnectTimeout(5000);c.setReadTimeout(60000);c.setRequestProperty("Authorization","Bearer "+token);
  try{
   int status=c.getResponseCode();
   if(CalendarRetryPolicy.retryableStatus(status))throw new RetryableCalendarException();
   if(status==401||status==403)throw new RejectedSessionException();
   if(status!=200)throw new IOException("Rejected");
   byte[] bytes=c.getInputStream().readNBytes(1048577);
   if(bytes.length>1048576)throw new IOException("Oversize");
   return java.nio.charset.StandardCharsets.UTF_8.newDecoder().decode(java.nio.ByteBuffer.wrap(bytes)).toString();
  }finally{c.disconnect();}
 }
 private int dp(int n){return Math.round(n*getResources().getDisplayMetrics().density);}
 private android.graphics.drawable.GradientDrawable background(int color,int stroke){var d=new android.graphics.drawable.GradientDrawable();d.setColor(color);d.setCornerRadius(dp(14));d.setStroke(dp(1),stroke);return d;}
 private void styleButton(Button b,boolean primary){b.setAllCaps(false);b.setTextColor(primary?0xffffffff:0xff087f80);b.setBackground(background(primary?0xff087f80:0xffffffff,0xff087f80));var lp=new LinearLayout.LayoutParams(-1,dp(48));lp.topMargin=dp(8);b.setLayoutParams(lp);}
 private void showStatus(String value){rows.setText(value);if(cards!=null){cards.removeAllViews();if(!value.isEmpty())addCard(value,"",false);}}
 private void addCard(String heading,String detail,boolean confirmed){LinearLayout card=new LinearLayout(this);card.setOrientation(1);card.setPadding(dp(14),dp(12),dp(14),dp(12));card.setBackground(background(0xffffffff,0xffcce5e2));var lp=new LinearLayout.LayoutParams(-1,-2);lp.topMargin=dp(12);cards.addView(card,lp);TextView h=new TextView(this);h.setText(heading);h.setTextColor(0xff173c40);h.setTextSize(18);h.setTypeface(null,android.graphics.Typeface.BOLD);card.addView(h);if(!detail.isEmpty()){TextView t=new TextView(this);t.setText(detail);t.setTextColor(confirmed?0xff087f80:0xff173c40);t.setTextSize(15);card.addView(t);}}
 private void renderCards(String raw,String payload){try{JSONArray a=new JSONObject(payload).getJSONArray("appointments");rows.setText(raw);cards.removeAllViews();if(a.length()==0){addCard("No appointments","",false);return;}for(int i=0;i<a.length();i++){JSONObject r=a.getJSONObject(i);String status=r.getString("status");String date=r.getString("date");var input=new java.text.SimpleDateFormat("yyyy-MM-dd",java.util.Locale.UK);var output=new java.text.SimpleDateFormat("EEE, d MMM",java.util.Locale.UK);String day=output.format(input.parse(date));addCard(day+"  •  "+r.getString("start")+" – "+r.getString("end"),r.getString("service")+" · "+r.getString("staff")+"\n"+("confirmed".equals(status)?"Confirmed":"Cancelled"),"confirmed".equals(status));}}catch(Exception e){showStatus("Calendar unavailable — refresh to retry");}}
 boolean visibleAppointment(String time){
  for(int i=0;i<cards.getChildCount();i++){
   LinearLayout card=(LinearLayout)cards.getChildAt(i);
   if(card.getChildCount()<2)continue;
   TextView heading=(TextView)card.getChildAt(0),detail=(TextView)card.getChildAt(1);
   android.graphics.Rect bounds=new android.graphics.Rect();
   if(heading.isShown()&&heading.getGlobalVisibleRect(bounds)&&bounds.height()>0&&heading.getText().toString().contains(time+" – ")&&detail.isShown()&&detail.getGlobalVisibleRect(bounds)&&bounds.height()>0&&detail.getText().toString().endsWith("Confirmed"))return true;
  }
  return false;
 }
 String displayed(){return rows.getText().toString();}
}
