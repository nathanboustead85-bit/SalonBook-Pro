package uk.co.boustio.staging;
import org.junit.Test;
import static org.junit.Assert.*;
import java.util.concurrent.atomic.AtomicBoolean;
public class RecoveryIntegrationTest {
    @Test public void connectionLossRetryAndReconnect(){
        var view=new CalendarTransportTest.View();
        var policy=new RecoveryPolicy(new CalendarTransport.Coordinator(view));
        var online=new AtomicBoolean(true);
        var first=policy.lifecycle(true,true,true,false);
        var retry=policy.execute(first,()->"a.b.c",online::get,r->{throw new java.io.IOException();});
        assertEquals(1000,retry.delayMillis());assertNull(view.value);
        online.set(false);policy.lifecycle(false,true,true,false);
        assertNull(policy.execute(retry,()->"a.b.c",online::get,r->{fail();return null;}));
        online.set(true);var restored=policy.lifecycle(true,true,true,false);
        assertNull(policy.execute(restored,()->"a.b.c",online::get,r->CalendarTransportTest.ok()));
        assertEquals(CalendarPayloadTest.wrap(""),view.value);
    }
    @Test public void delayedNetworkEventsAndDuplicateExecutionAreIgnored(){
        var view=new CalendarTransportTest.View();
        var policy=new RecoveryPolicy(new CalendarTransport.Coordinator(view));
        policy.lifecycle(false,true,true,false);
        var connected=policy.networkEvent(10,true,false);
        assertNull(policy.networkEvent(9,false,false));
        assertTrue(policy.current(connected));
        assertNull(policy.networkEvent(10,false,false));
        policy.execute(connected,()->"a.b.c",()->true,r->{
            assertNull(policy.execute(connected,()->"a.b.c",()->true,x->{fail();return null;}));
            return CalendarTransportTest.ok();
        });
        assertEquals(CalendarPayloadTest.wrap(""),view.value);
        policy.networkEvent(11,false,false);assertNull(view.value);
        assertNull(policy.networkEvent(10,true,false));
        assertNotNull(policy.networkEvent(12,true,false));
    }
    @Test public void closureAndSessionReplacementInvalidatePendingWork(){
        var view=new CalendarTransportTest.View();
        var policy=new RecoveryPolicy(new CalendarTransport.Coordinator(view));
        var first=policy.lifecycle(true,true,true,false);
        var next=policy.sessionChanged(true);
        assertFalse(policy.current(first));assertTrue(policy.current(next));
        policy.execute(next,()->"a.b.c",()->true,r->{policy.close();return CalendarTransportTest.ok();});
        assertNull(view.value);assertFalse(policy.current(next));
        assertNull(policy.networkEvent(20,true,true));
        assertNull(policy.sessionChanged(true));
        assertNull(policy.lifecycle(true,true,true,true));
        policy.close();
        var reopened=new RecoveryPolicy(new CalendarTransport.Coordinator(view));
        var fresh=reopened.lifecycle(true,true,true,false);
        reopened.execute(fresh,()->"a.b.c",()->true,r->CalendarTransportTest.ok());
        assertEquals(CalendarPayloadTest.wrap(""),view.value);
    }
    @Test public void unauthorizedDoesNotRetry(){
        var view=new CalendarTransportTest.View();
        var policy=new RecoveryPolicy(new CalendarTransport.Coordinator(view));
        var first=policy.lifecycle(true,true,true,false);
        assertNull(policy.execute(first,()->"a.b.c",()->true,r->new CalendarTransport.Response(401,"application/json",new byte[0])));
        assertNull(view.value);
    }
}
