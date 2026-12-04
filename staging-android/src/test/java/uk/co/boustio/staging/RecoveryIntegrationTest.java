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
    @Test public void unauthorizedDoesNotRetry(){
        var view=new CalendarTransportTest.View();
        var policy=new RecoveryPolicy(new CalendarTransport.Coordinator(view));
        var first=policy.lifecycle(true,true,true,false);
        assertNull(policy.execute(first,()->"a.b.c",()->true,r->new CalendarTransport.Response(401,"application/json",new byte[0])));
        assertNull(view.value);
    }
}
