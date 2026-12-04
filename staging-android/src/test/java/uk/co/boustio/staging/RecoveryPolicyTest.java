package uk.co.boustio.staging;
import org.junit.Test;
import static org.junit.Assert.*;
public class RecoveryPolicyTest {
    private final CalendarTransportTest.View view=new CalendarTransportTest.View();
    private final RecoveryPolicy policy=new RecoveryPolicy(new CalendarTransport.Coordinator(view));
    @Test public void reconnectAndNetworkSwitchInvalidateOldWork(){
        var first=policy.lifecycle(true,true,true,false);assertEquals(0,first.delayMillis());
        assertNull(policy.lifecycle(false,true,true,false));assertFalse(policy.current(first));assertNull(view.value);
        var next=policy.lifecycle(true,true,true,false);assertTrue(policy.current(next));
        var switched=policy.lifecycle(true,true,true,true);assertFalse(policy.current(next));assertTrue(policy.current(switched));
        assertNull(policy.lifecycle(true,true,true,false));
    }
    @Test public void retryBudgetAndStaleCompletion(){
        var d=policy.lifecycle(true,true,true,false);
        for(long delay:new long[]{1000,2000,4000}){
            var old=d;d=policy.completed(d.epoch(),true);assertEquals(delay,d.delayMillis());assertNull(policy.completed(old.epoch(),true));
        }
        assertNull(policy.completed(d.epoch(),true));assertFalse(policy.current(d));
    }
    @Test public void backgroundAndLogoutCancelPendingRetries(){
        var d=policy.lifecycle(true,true,true,false);var retry=policy.completed(d.epoch(),true);
        assertNull(policy.lifecycle(true,false,true,false));assertFalse(policy.current(retry));
        var resumed=policy.lifecycle(true,true,true,false);assertEquals(0,resumed.delayMillis());
        assertNull(policy.lifecycle(true,true,false,false));assertFalse(policy.current(resumed));
    }
}
