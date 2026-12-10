package uk.co.boustio.staging;
import org.junit.Test;
import static org.junit.Assert.*;
public class RecoveryLifecycleTest {
    static final class Queue implements RecoveryLifecycle.Scheduler {
        Runnable pending;long delay;
        public void cancel(){pending=null;}
        public void schedule(long delay,Runnable task){this.delay=delay;pending=task;}
        void run(){Runnable r=pending;pending=null;r.run();}
    }
    @Test public void lifecycleCancelsScheduledWorkAndRecovers(){
        var view=new CalendarTransportTest.View();var queue=new Queue();
        var count=new java.util.concurrent.atomic.AtomicInteger();
        var bridge=new RecoveryLifecycle(new RecoveryPolicy(new CalendarTransport.Coordinator(view)),queue,()->"a.b.c",()->true,r->{
            if(count.incrementAndGet()==1)throw new java.io.IOException();
            return CalendarTransportTest.ok();
        });
        bridge.foreground(true);bridge.session(true);bridge.network(1,true,false);
        assertEquals(0,queue.delay);queue.run();assertEquals(1000,queue.delay);
        Runnable stale=queue.pending;
        bridge.foreground(false);assertNull(queue.pending);stale.run();assertEquals(1,count.get());
        bridge.foreground(true);queue.run();assertNotNull(view.value);
        bridge.network(2,false,false);assertNull(view.value);
        bridge.network(1,true,false);assertNull(queue.pending);
        bridge.network(3,true,false);Runnable pending=queue.pending;
        bridge.close();pending.run();assertNull(view.value);assertEquals(2,count.get());
        bridge.session(true);assertNull(queue.pending);
    }

    @Test public void networkSwitchAndSignOutInvalidateQueuedRefresh(){
        var view=new CalendarTransportTest.View();var queue=new Queue();
        var count=new java.util.concurrent.atomic.AtomicInteger();
        var bridge=new RecoveryLifecycle(new RecoveryPolicy(new CalendarTransport.Coordinator(view)),queue,()->"a.b.c",()->true,r->{
            count.incrementAndGet();return CalendarTransportTest.ok();
        });
        bridge.foreground(true);bridge.session(true);bridge.network(1,true,false);
        Runnable beforeSwitch=queue.pending;
        bridge.network(2,true,true);
        Runnable afterSwitch=queue.pending;
        beforeSwitch.run();assertEquals(0,count.get());assertSame(afterSwitch,queue.pending);
        queue.run();assertEquals(1,count.get());assertNotNull(view.value);
        bridge.network(3,false,false);assertNull(view.value);
        bridge.network(4,true,false);Runnable beforeSignOut=queue.pending;
        bridge.session(false);assertNull(queue.pending);assertNull(view.value);
        beforeSignOut.run();assertEquals(1,count.get());
        bridge.session(true);queue.run();assertEquals(2,count.get());assertNotNull(view.value);
        bridge.close();assertNull(view.value);
    }

    @Test public void calendarConflictRetriesAreBounded(){
        assertTrue(CalendarRetryPolicy.retryableStatus(409));
        assertTrue(CalendarRetryPolicy.retryableStatus(429));
        for(int status=500;status<=599;status++)assertTrue(CalendarRetryPolicy.retryableStatus(status));
        for(int status:new int[]{200,400,401,403,404,600})assertFalse(CalendarRetryPolicy.retryableStatus(status));
        assertEquals(1000,CalendarRetryPolicy.delay(0));
        assertEquals(2000,CalendarRetryPolicy.delay(1));
        assertEquals(4000,CalendarRetryPolicy.delay(2));
        assertEquals(-1,CalendarRetryPolicy.delay(3));
        assertEquals(-1,CalendarRetryPolicy.delay(4));
        assertEquals(-1,CalendarRetryPolicy.delay(-1));
    }
}
