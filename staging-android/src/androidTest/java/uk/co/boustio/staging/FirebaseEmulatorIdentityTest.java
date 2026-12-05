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
   assertFalse(StagingBoundary.connectivityEnabled());
  }finally{auth.signOut();app.delete();}
 }
}
