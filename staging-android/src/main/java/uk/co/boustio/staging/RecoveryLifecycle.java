package uk.co.boustio.staging;
/** Platform-neutral lifecycle bridge. No Android network registration or sockets.
 * Calls must be serialized on the owning UI event dispatcher.
 */
final class RecoveryLifecycle {
    interface Scheduler { void cancel(); void schedule(long delayMillis,Runnable task); }
    private final RecoveryPolicy policy;
    private final Scheduler scheduler;
    private final java.util.function.Supplier<String> token;
    private final java.util.function.BooleanSupplier onlineNow;
    private final CalendarTransport.Exchange exchange;
    private boolean online, foreground, authenticated, closed;
    private long sequence=-1;
    RecoveryLifecycle(RecoveryPolicy policy,Scheduler scheduler,java.util.function.Supplier<String> token,java.util.function.BooleanSupplier onlineNow,CalendarTransport.Exchange exchange){
        this.policy=policy;this.scheduler=scheduler;this.token=token;this.onlineNow=onlineNow;this.exchange=exchange;
    }
    void network(long event,boolean available,boolean switched){
        if(closed||event<0||event<=sequence)return;
        sequence=event;
        if(online==available&&!switched)return;
        online=available;replace(policy.networkEvent(event,available,switched));
    }
    void foreground(boolean value){
        if(closed||foreground==value)return;
        foreground=value;replace(policy.lifecycle(online,foreground,authenticated,false));
    }
    void session(boolean value){
        if(closed)return;
        authenticated=value;replace(policy.sessionChanged(value));
    }
    void close(){
        if(closed)return;
        closed=true;scheduler.cancel();policy.close();
    }
    private void replace(RecoveryPolicy.Decision decision){
        scheduler.cancel();schedule(decision);
    }
    private void schedule(RecoveryPolicy.Decision decision){
        if(closed||!policy.current(decision))return;
        scheduler.schedule(decision.delayMillis(),()->{
            if(closed||!policy.current(decision))return;
            schedule(policy.execute(decision,token,onlineNow,exchange));
        });
    }
}
