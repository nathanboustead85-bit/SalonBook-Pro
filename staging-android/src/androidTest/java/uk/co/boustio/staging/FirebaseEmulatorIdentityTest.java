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
 private static void calendar(String token,int expected) throws Exception {
  java.net.HttpURLConnection c=(java.net.HttpURLConnection)new java.net.URL("http://10.0.2.2:8765/calendar").openConnection();
  c.setInstanceFollowRedirects(false);c.setConnectTimeout(5000);c.setReadTimeout(5000);
  if(token!=null)c.setRequestProperty("Authorization","Bearer "+token);
  try {
   assertEquals(expected,c.getResponseCode());
   if(expected==200){
    String body=new String(c.getInputStream().readNBytes(1048577),java.nio.charset.StandardCharsets.UTF_8);
    assertTrue(body.length()<=1048576);assertTrue(CalendarPayload.valid(body));
    org.json.JSONArray rows=new org.json.JSONObject(body).getJSONArray("appointments");
    assertEquals(1,rows.length());assertEquals("android-auth-fixture",rows.getJSONObject(0).getString("id"));
    assertEquals("09:00",rows.getJSONObject(0).getString("start"));
   }
  }finally{c.disconnect();}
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
   calendar(null,401);
   Tasks.await(auth.signInWithEmailAndPassword("android-calendar-owner@example.test",password),30,TimeUnit.SECONDS);
   assertTrue(auth.getCurrentUser().isEmailVerified());
   calendar(Tasks.await(auth.getCurrentUser().getIdToken(false),30,TimeUnit.SECONDS).getToken(),200);
   calendar(Tasks.await(auth.getCurrentUser().getIdToken(true),30,TimeUnit.SECONDS).getToken(),200);
   auth.signOut();
   Tasks.await(auth.signInWithEmailAndPassword("android-calendar-foreign@example.test",password),30,TimeUnit.SECONDS);
   calendar(Tasks.await(auth.getCurrentUser().getIdToken(true),30,TimeUnit.SECONDS).getToken(),403);
   auth.signOut();assertNull(auth.getCurrentUser());
   assertFalse(StagingBoundary.connectivityEnabled());
  }finally{auth.signOut();app.delete();}
 }
}
