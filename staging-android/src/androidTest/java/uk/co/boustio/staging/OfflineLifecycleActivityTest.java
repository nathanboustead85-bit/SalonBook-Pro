package uk.co.boustio.staging;
import androidx.test.core.app.ActivityScenario;
import androidx.test.ext.junit.runners.AndroidJUnit4;
import androidx.lifecycle.Lifecycle;
import androidx.test.platform.app.InstrumentationRegistry;
import org.junit.Test;
import org.junit.runner.RunWith;
import static org.junit.Assert.*;
@RunWith(AndroidJUnit4.class)
public class OfflineLifecycleActivityTest {
    private void idle(){InstrumentationRegistry.getInstrumentation().waitForIdleSync();}
    @Test public void backgroundResumeAndRecreate(){
        try(var scenario=ActivityScenario.launch(OfflineLifecycleActivity.class)){
            idle();scenario.onActivity(a->assertEquals("Offline rehearsal: synthetic calendar",a.status()));
            scenario.moveToState(Lifecycle.State.CREATED);
            scenario.onActivity(a->assertEquals("Offline rehearsal: cleared",a.status()));
            scenario.moveToState(Lifecycle.State.RESUMED);
            idle();scenario.onActivity(a->assertEquals("Offline rehearsal: synthetic calendar",a.status()));
            scenario.recreate();idle();
            scenario.onActivity(a->assertEquals("Offline rehearsal: synthetic calendar",a.status()));
        }
    }
}
