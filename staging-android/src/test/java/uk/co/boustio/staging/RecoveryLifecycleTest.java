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
}
