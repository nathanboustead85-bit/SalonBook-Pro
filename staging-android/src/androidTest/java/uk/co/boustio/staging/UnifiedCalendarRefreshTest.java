package uk.co.boustio.staging;
import androidx.test.ext.junit.runners.AndroidJUnit4;
import androidx.test.core.app.ActivityScenario;
import androidx.test.core.app.ApplicationProvider;
import com.google.firebase.FirebaseApp;
import com.google.firebase.FirebaseOptions;
import com.google.firebase.auth.FirebaseAuth;
import com.google.android.gms.tasks.Tasks;
import java.util.UUID;
import java.util.concurrent.TimeUnit;
import org.junit.Test;
import org.junit.runner.RunWith;
import org.json.JSONObject;
import static org.junit.Assert.*;
@RunWith(AndroidJUnit4.class)
public class UnifiedCalendarRefreshTest {
 private void awaitDisplay(ActivityScenario<EmulatorCalendarActivity> scenario,String expected)throws Exception{
  long deadline=System.nanoTime()+TimeUnit.SECONDS.toNanos(45);
  while(System.nanoTime()<deadline){
   java.util.concurrent.atomic.AtomicReference<String> value=new java.util.concurrent.atomic.AtomicReference<>();
   scenario.onActivity(a->value.set(a.displayed()));
   if(value.get().contains(expected))return;
   Thread.sleep(200);
  }
  fail("Expected calendar display: "+expected);
 }
 @Test public void bookingAppearsWithoutManualRefresh()throws Exception{
  var args=androidx.test.platform.app.InstrumentationRegistry.getArguments();
  boolean seed="true".equals(args.getString("persistSessionSeed"));
  boolean restore="true".equals(args.getString("persistSessionRestore"));
  FirebaseApp app=FirebaseApp.initializeApp(ApplicationProvider.getApplicationContext(),new FirebaseOptions.Builder().setProjectId("demo-boustio").setApplicationId("1:123456789:android:abcdef123456").setApiKey("fake-api-key").build(),(seed||restore)?"unified-persistent-session":"unified-"+UUID.randomUUID());
  FirebaseAuth auth=FirebaseAuth.getInstance(app);auth.useEmulator("10.0.2.2",9099);
  try{
   if(restore){
    assertNotNull("Persisted Firebase user missing",auth.getCurrentUser());
    assertEquals("unified-android@example.test",auth.getCurrentUser().getEmail());
    Tasks.await(auth.getCurrentUser().getIdToken(true),30,TimeUnit.SECONDS);
   }else{
    Tasks.await(auth.signInWithEmailAndPassword("unified-android@example.test","SyntheticTest123!"),30,TimeUnit.SECONDS);
   }
   String uid=auth.getCurrentUser().getUid(),token=Tasks.await(auth.getCurrentUser().getIdToken(false),30,TimeUnit.SECONDS).getToken();
   android.content.Intent intent=new android.content.Intent(ApplicationProvider.getApplicationContext(),EmulatorCalendarActivity.class);
   intent.putExtra("testApp",app.getName());intent.putExtra("unifiedCalendarTest",true);
   try(ActivityScenario<EmulatorCalendarActivity> scenario=ActivityScenario.launch(intent)){
    if(seed||restore||"true".equals(args.getString("forceStopRecovery"))){
     awaitDisplay(scenario," | 16:00 | confirmed | 1");
     scenario.onActivity(a->{
      String display=a.displayed();
      assertEquals(6,display.trim().split("\\n").length);
      for(String expected:new String[]{"09:00 | confirmed | 1","10:00 | confirmed | 1","11:00 | cancelled | 2","13:00 | cancelled | 2","15:00 | confirmed | 3","16:00 | confirmed | 1"})
       assertEquals(expected,1,display.lines().filter(line->line.endsWith(expected)).count());
      assertFalse(display.contains(" | 14:00 |"));
      assertFalse(display.contains(" | 12:00 |"));
     });
     if("true".equals(args.getString("withdrawAccess"))){
      java.net.HttpURLConnection revoke=(java.net.HttpURLConnection)new java.net.URL("http://10.0.2.2:8766/test/withdraw-access").openConnection();
      try{revoke.setInstanceFollowRedirects(false);revoke.setConnectTimeout(5000);revoke.setReadTimeout(10000);revoke.setRequestMethod("POST");revoke.setRequestProperty("Authorization","Bearer "+token);assertEquals(200,revoke.getResponseCode());}finally{revoke.disconnect();}
      awaitDisplay(scenario,"Access withdrawn — sign in again");
      assertNull(auth.getCurrentUser());
      scenario.onActivity(a->{assertEquals("Access withdrawn — sign in again",a.displayed());assertFalse(a.visibleAppointment("09:00"));assertFalse(a.visibleAppointment("10:00"));a.refresh();});
      Thread.sleep(6000);
      assertNull(auth.getCurrentUser());
      scenario.onActivity(a->{assertFalse(a.displayed().contains(" | confirmed | "));assertFalse(a.displayed().contains(" | cancelled | "));});
      android.util.Log.i("BoustioSync","WITHDRAWN_ACCESS_CALENDAR_CLEARED");
     }
     android.util.Log.i("BoustioSync",seed?"PERSISTENT_SESSION_SEEDED":restore?"PERSISTENT_SESSION_RESTORED":"FORCE_STOP_CALENDAR_RECOVERED");
     return;
    }
    awaitDisplay(scenario,"No appointments");
    String id=UUID.randomUUID().toString();
    String date=new java.text.SimpleDateFormat("yyyy-MM-dd",java.util.Locale.US){{setTimeZone(java.util.TimeZone.getTimeZone("UTC"));}}.format(new java.util.Date(System.currentTimeMillis()+3*86400000L));
    JSONObject draft=new JSONObject().put("action","create").put("businessId",uid).put("actorId",uid).put("appointmentId",id).put("requestId",id).put("expectedRevision",0).put("serviceId","cut").put("staffId","staff").put("date",date).put("startTime","09:00");
    java.net.HttpURLConnection c=(java.net.HttpURLConnection)new java.net.URL("http://10.0.2.2:8766/api/emulator/bookings").openConnection();
    try{c.setInstanceFollowRedirects(false);c.setConnectTimeout(5000);c.setReadTimeout(30000);c.setRequestMethod("POST");c.setDoOutput(true);c.setRequestProperty("Authorization","Bearer "+token);c.setRequestProperty("Content-Type","application/json");try(java.io.OutputStream out=c.getOutputStream()){out.write(draft.toString().getBytes(java.nio.charset.StandardCharsets.UTF_8));}assertEquals(200,c.getResponseCode());}finally{c.disconnect();}
    awaitDisplay(scenario,id+" | "+date+" | 09:00 | confirmed | 1");
    if("true".equals(androidx.test.platform.app.InstrumentationRegistry.getArguments().getString("browserSync"))){
     android.util.Log.i("BoustioSync","ANDROID_READY_FOR_BROWSER");
     long recoveryDeadline=System.nanoTime()+TimeUnit.SECONDS.toNanos(45);
     boolean recovered=false, unavailable=false;
     while(System.nanoTime()<recoveryDeadline){
      var state=new java.util.concurrent.atomic.AtomicReference<String>();
      scenario.onActivity(a->{
       String display=a.displayed();
       if(display.contains(date+" | 10:00 | confirmed | 1"))assertTrue("Complete calendar must retain original appointment",display.contains(id+" | "+date+" | 09:00 | confirmed | 1"));
       if(display.startsWith("Calendar unavailable")){
        assertFalse("Unavailable calendar must not expose first appointment",a.visibleAppointment("09:00"));
        assertFalse("Unavailable calendar must not expose second appointment",a.visibleAppointment("10:00"));
       }
       state.set(display);
      });
      if(state.get().startsWith("Calendar unavailable"))unavailable=true;
      if(state.get().contains(date+" | 10:00 | confirmed | 1")){recovered=true;break;}
      Thread.sleep(50);
     }
     assertTrue("Expected observable recovery status during injected conflicts",unavailable);
     assertTrue("Expected complete recovered calendar",recovered);
     android.util.Log.i("BoustioSync","CALENDAR_RECOVERY_DISPLAY_VERIFIED");
     long visibleDeadline=System.nanoTime()+TimeUnit.SECONDS.toNanos(10);
     boolean visible=false;
     while(System.nanoTime()<visibleDeadline){
      var result=new java.util.concurrent.atomic.AtomicBoolean();
      scenario.onActivity(a->result.set(a.visibleAppointment("09:00")&&a.visibleAppointment("10:00")));
      if(result.get()){visible=true;break;}
      Thread.sleep(200);
     }
     assertTrue("Both confirmed appointment cards must be visible on screen",visible);
     var automation=androidx.test.platform.app.InstrumentationRegistry.getInstrumentation().getUiAutomation();
     try{
      var ack=new java.io.File(androidx.test.platform.app.InstrumentationRegistry.getInstrumentation().getTargetContext().getCacheDir(),"offline-booking-confirmed");
      assertFalse("Stale offline acknowledgement",ack.exists());
      for(int cycle=1;cycle<=3;cycle++){
       try(var fd=automation.executeShellCommand("svc wifi disable");var input=new android.os.ParcelFileDescriptor.AutoCloseInputStream(fd)){input.readAllBytes();}
       try(var fd=automation.executeShellCommand("svc data disable");var input=new android.os.ParcelFileDescriptor.AutoCloseInputStream(fd)){input.readAllBytes();}
       awaitDisplay(scenario,"Network disconnected");
       scenario.onActivity(a->{assertFalse(a.visibleAppointment("09:00"));assertFalse(a.visibleAppointment("10:00"));});
       if(cycle==1){
        long offlineStart=System.nanoTime();
        android.util.Log.i("BoustioSync","ANDROID_OFFLINE_FOR_BOOKING");
        long deadline=System.nanoTime()+TimeUnit.SECONDS.toNanos(180);
        while(!ack.exists()&&System.nanoTime()<deadline)Thread.sleep(200);
        assertTrue("Browser booking must be confirmed before reconnect",ack.exists());
        assertTrue(ack.delete());
        assertTrue("Minimum 120-second outage",System.nanoTime()-offlineStart>=TimeUnit.SECONDS.toNanos(120));
        scenario.onActivity(a->{assertEquals("Network disconnected",a.displayed());assertFalse(a.visibleAppointment("11:00"));assertFalse(a.visibleAppointment("12:00"));assertFalse(a.visibleAppointment("13:00"));});
       }
       try(var fd=automation.executeShellCommand("svc wifi enable");var input=new android.os.ParcelFileDescriptor.AutoCloseInputStream(fd)){input.readAllBytes();}
       awaitDisplay(scenario,date+" | 14:00 | confirmed | 2");
       scenario.onActivity(a->{
        String display=a.displayed();
        assertEquals("Exactly five recovered appointments",5,display.trim().split("\\n").length);
        assertTrue(display.contains(id+" | "+date+" | 09:00 | confirmed | 1"));
        for(String time:new String[]{"09:00","10:00","13:00"})assertEquals("Exactly one confirmed appointment at "+time,1,display.lines().filter(line->line.contains(date+" | "+time+" | confirmed | 1")).count());
        assertEquals(1,display.lines().filter(line->line.contains(date+" | 11:00 | cancelled | 2")).count());
        assertEquals(1,display.lines().filter(line->line.contains(date+" | 14:00 | confirmed | 2")).count());
        assertFalse(display.contains(date+" | 12:00 |"));
        assertFalse(a.visibleAppointment("11:00"));
        assertTrue(a.visibleAppointment("09:00")&&a.visibleAppointment("10:00"));
       });
       if(cycle==1)android.util.Log.i("BoustioSync","OFFLINE_BOOKING_RECOVERED");
       android.util.Log.i("BoustioSync","NETWORK_RECOVERY_VERIFIED "+cycle);
      }
     }finally{
      try(var fd=automation.executeShellCommand("svc wifi enable");var input=new android.os.ParcelFileDescriptor.AutoCloseInputStream(fd)){input.readAllBytes();}
      try(var fd=automation.executeShellCommand("svc data enable");var input=new android.os.ParcelFileDescriptor.AutoCloseInputStream(fd)){input.readAllBytes();}
     }
     if("true".equals(androidx.test.platform.app.InstrumentationRegistry.getArguments().getString("captureEvidence"))){
      var instrumentation=androidx.test.platform.app.InstrumentationRegistry.getInstrumentation();
      instrumentation.waitForIdleSync();
      var bitmap=instrumentation.getUiAutomation().takeScreenshot();
      assertNotNull(bitmap);
      var file=new java.io.File(instrumentation.getTargetContext().getCacheDir(),"signature-calendar.png");
      try(var output=new java.io.FileOutputStream(file)){assertTrue(bitmap.compress(android.graphics.Bitmap.CompressFormat.PNG,100,output));}finally{bitmap.recycle();}
     }
     android.util.Log.i("BoustioSync","BROWSER_BOOKING_VISIBLE");
     if("true".equals(androidx.test.platform.app.InstrumentationRegistry.getArguments().getString("captureEvidence"))){
      var file=new java.io.File(androidx.test.platform.app.InstrumentationRegistry.getInstrumentation().getTargetContext().getCacheDir(),"signature-calendar.png");
      long deadline=System.nanoTime()+TimeUnit.SECONDS.toNanos(30);
      while(file.exists()&&System.nanoTime()<deadline)Thread.sleep(200);
      assertFalse("Screenshot collector did not acknowledge export",file.exists());
     }
    }
   }
  }finally{if(!seed){auth.signOut();app.delete();}}
 }
}
