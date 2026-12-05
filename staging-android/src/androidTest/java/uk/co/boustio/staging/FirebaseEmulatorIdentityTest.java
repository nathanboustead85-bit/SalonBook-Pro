package uk.co.boustio.staging;
import androidx.test.ext.junit.runners.AndroidJUnit4;
import androidx.test.platform.app.InstrumentationRegistry;
import com.google.firebase.FirebaseApp;
import com.google.firebase.FirebaseOptions;
import com.google.firebase.auth.FirebaseAuth;
import com.google.android.gms.tasks.Tasks;
import java.util.UUID;
import java.util.concurrent.TimeUnit;
import org.junit.Test;
import org.junit.runner.RunWith;
import static org.junit.Assert.*;
@RunWith(AndroidJUnit4.class)
public class FirebaseEmulatorIdentityTest {
 private static void calendar(String token,int expected,int phase) throws Exception {
  java.net.HttpURLConnection c=(java.net.HttpURLConnection)new java.net.URL("http://10.0.2.2:8765/calendar").openConnection();
  c.setInstanceFollowRedirects(false);c.setConnectTimeout(5000);c.setReadTimeout(60000);
  if(token!=null)c.setRequestProperty("Authorization","Bearer "+token);
  try {
   assertEquals(expected,c.getResponseCode());
   if(expected==200){
    String body=new String(c.getInputStream().readNBytes(1048577),java.nio.charset.StandardCharsets.UTF_8);
    assertTrue(body.length()<=1048576);assertTrue(CalendarPayload.valid(body));
    org.json.JSONArray rows=new org.json.JSONObject(body).getJSONArray("appointments");
    assertEquals(phase==0?1:2,rows.length());
    org.json.JSONObject original=null,booking=null;
    for(int i=0;i<rows.length();i++){org.json.JSONObject row=rows.getJSONObject(i);if(row.getString("id").equals("android-auth-fixture"))original=row;else if(row.getString("id").equals("browser-fixture"))booking=row;}
    assertNotNull(original);assertEquals("09:00",original.getString("start"));assertEquals("confirmed",original.getString("status"));assertEquals(1,original.getInt("revision"));
    if(phase>0){assertNotNull(booking);assertEquals(phase,booking.getInt("revision"));assertEquals(phase==1?"10:00":"11:00",booking.getString("start"));assertEquals(phase==3?"cancelled":"confirmed",booking.getString("status"));}
   }
  }finally{c.disconnect();}
 }
 private static void awaitDisplay(androidx.test.core.app.ActivityScenario<EmulatorCalendarActivity> scenario,String expected) throws Exception {
  long deadline=System.nanoTime()+TimeUnit.SECONDS.toNanos(70);
  while(System.nanoTime()<deadline){
   java.util.concurrent.atomic.AtomicReference<String> value=new java.util.concurrent.atomic.AtomicReference<>();
   scenario.onActivity(a->value.set(a.displayed()));
   if(value.get().contains(expected))return;
   Thread.sleep(100);
  }
  fail("Expected calendar display: "+expected);
 }
 private static void shell(String command) throws Exception {
  try(android.os.ParcelFileDescriptor fd=InstrumentationRegistry.getInstrumentation().getUiAutomation().executeShellCommand(command);
      java.io.InputStream in=new android.os.ParcelFileDescriptor.AutoCloseInputStream(fd)){while(in.read()!=-1){}}
 }
 private static void awaitNetwork(boolean connected) throws Exception {
  android.net.ConnectivityManager cm=androidx.test.core.app.ApplicationProvider.getApplicationContext().getSystemService(android.net.ConnectivityManager.class);
  long deadline=System.nanoTime()+TimeUnit.SECONDS.toNanos(30);
  while(System.nanoTime()<deadline){if((cm.getActiveNetwork()!=null)==connected)return;Thread.sleep(200);}
  fail("Android default network did not change");
 }
 @Test public void syntheticIdentityLifecycle() throws Exception {
  FirebaseApp app=FirebaseApp.initializeApp(androidx.test.core.app.ApplicationProvider.getApplicationContext(),
   new FirebaseOptions.Builder().setProjectId("demo-boustio").setApplicationId("1:123456789:android:abcdef123456").setApiKey("fake-api-key").build(),"isolated-"+UUID.randomUUID());
  FirebaseAuth auth=FirebaseAuth.getInstance(app);
  auth.useEmulator("10.0.2.2",9099);
  try {
   String email=UUID.randomUUID()+"@example.test",password="SyntheticTest123!";
   String uid=Tasks.await(auth.createUserWithEmailAndPassword(email,password),30,TimeUnit.SECONDS).getUser().getUid();
   auth.signOut();assertNull(auth.getCurrentUser());
   assertEquals(uid,Tasks.await(auth.signInWithEmailAndPassword(email,password),30,TimeUnit.SECONDS).getUser().getUid());
   assertNotNull(Tasks.await(auth.getCurrentUser().getIdToken(true),30,TimeUnit.SECONDS).getToken());
   auth.signOut();assertNull(auth.getCurrentUser());
   calendar(null,401,0);
   Tasks.await(auth.signInWithEmailAndPassword("android-calendar-owner@example.test",password),30,TimeUnit.SECONDS);
   assertTrue(auth.getCurrentUser().isEmailVerified());
   calendar(Tasks.await(auth.getCurrentUser().getIdToken(false),30,TimeUnit.SECONDS).getToken(),200,0);
   calendar(Tasks.await(auth.getCurrentUser().getIdToken(true),30,TimeUnit.SECONDS).getToken(),200,1);
   calendar(Tasks.await(auth.getCurrentUser().getIdToken(false),30,TimeUnit.SECONDS).getToken(),200,2);
   calendar(Tasks.await(auth.getCurrentUser().getIdToken(false),30,TimeUnit.SECONDS).getToken(),200,3);
   android.content.Intent intent=new android.content.Intent(androidx.test.core.app.ApplicationProvider.getApplicationContext(),EmulatorCalendarActivity.class);
   intent.putExtra("testApp",app.getName());
   try(androidx.test.core.app.ActivityScenario<EmulatorCalendarActivity> scenario=androidx.test.core.app.ActivityScenario.launch(intent)){
    awaitDisplay(scenario,"Calendar unavailable");
    awaitDisplay(scenario,"browser-fixture");
    awaitDisplay(scenario,"11:00 | cancelled | 3");
    awaitDisplay(scenario,"android-auth-fixture");
    scenario.moveToState(androidx.lifecycle.Lifecycle.State.CREATED);
    scenario.onActivity(a->assertEquals("",a.displayed()));
    scenario.moveToState(androidx.lifecycle.Lifecycle.State.RESUMED);
    awaitDisplay(scenario,"11:00 | cancelled | 3");
    try{
     shell("svc wifi disable");shell("svc data disable");awaitNetwork(false);
     awaitDisplay(scenario,"Network disconnected");
    }finally{shell("svc data enable");shell("svc wifi enable");}
    awaitNetwork(true);
    awaitDisplay(scenario,"11:00 | cancelled | 3");
   }
   auth.signOut();
   Tasks.await(auth.signInWithEmailAndPassword("android-calendar-foreign@example.test",password),30,TimeUnit.SECONDS);
   calendar(Tasks.await(auth.getCurrentUser().getIdToken(true),30,TimeUnit.SECONDS).getToken(),403,0);
   auth.signOut();assertNull(auth.getCurrentUser());
   assertFalse(StagingBoundary.connectivityEnabled());
  }finally{auth.signOut();app.delete();}
 }
}
