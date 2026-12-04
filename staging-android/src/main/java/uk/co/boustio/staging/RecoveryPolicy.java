package uk.co.boustio.staging;
/** Offline lifecycle policy. Caller serializes events and schedules returned delays. */
final class RecoveryPolicy {
    private boolean online, foreground, authenticated;
    private int failures;
    private long epoch;
    private long lastNetworkEvent=-1;
    private long claimedEpoch=-1;
    private boolean closed;
    private final CalendarTransport.Coordinator calendar;
    RecoveryPolicy(CalendarTransport.Coordinator calendar){this.calendar=calendar;}
    record Decision(long epoch, long delayMillis) {}
    synchronized Decision lifecycle(boolean online, boolean foreground, boolean authenticated, boolean networkChanged){
        if(closed)return null;
        boolean changed=this.online!=online || this.foreground!=foreground || this.authenticated!=authenticated || networkChanged;
        this.online=online;this.foreground=foreground;this.authenticated=authenticated;
        if(!changed)return null;
        epoch++;failures=0;calendar.invalidate();
        return eligible()?new Decision(epoch,0):null;
    }
    synchronized void close(){
        if(closed)return;
        closed=true;epoch++;failures=0;calendar.invalidate();
    }
    synchronized Decision sessionChanged(boolean authenticated){
        if(closed)return null;
        this.authenticated=authenticated;epoch++;failures=0;calendar.invalidate();
        return eligible()?new Decision(epoch,0):null;
    }
    // Sequence is assigned at event observation, before asynchronous delivery.
    synchronized Decision networkEvent(long sequence, boolean available, boolean switched){
        if(sequence<0 || sequence<=lastNetworkEvent)return null;
        lastNetworkEvent=sequence;
        return lifecycle(available,foreground,authenticated,switched);
    }
    synchronized Decision completed(long requestEpoch,boolean retryableFailure){
        if(requestEpoch!=epoch || !eligible())return null;
        epoch++;
        if(!retryableFailure){failures=0;return null;}
        if(failures>=3)return null;
        return new Decision(epoch,1000L << failures++);
    }
    synchronized boolean current(Decision d){return d!=null && d.epoch()==epoch && eligible();}
    // Caller supplies a simulated exchange and schedules only returned decisions.
    Decision execute(Decision decision, java.util.function.Supplier<String> token, java.util.function.BooleanSupplier onlineNow, CalendarTransport.Exchange exchange){
        final long reservation;
        synchronized(this){if(!current(decision)||claimedEpoch==decision.epoch())return null;claimedEpoch=decision.epoch();reservation=calendar.reserve();}
        final boolean[] retry={false};
        calendar.refreshReserved(reservation,token,onlineNow,request->{
            try{
                var response=exchange.execute(request);
                retry[0]=response==null || response.status()==429 || response.status()>=500;
                return response;
            }catch(java.io.IOException e){retry[0]=true;throw e;}
        });
        return completed(decision.epoch(),retry[0]);
    }
    private boolean eligible(){return !closed && online && foreground && authenticated;}
}
