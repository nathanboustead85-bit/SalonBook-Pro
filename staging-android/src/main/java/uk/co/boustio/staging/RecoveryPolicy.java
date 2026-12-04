package uk.co.boustio.staging;
/** Offline lifecycle policy. Caller serializes events and schedules returned delays. */
final class RecoveryPolicy {
    private boolean online, foreground, authenticated;
    private int failures;
    private long epoch;
    private final CalendarTransport.Coordinator calendar;
    RecoveryPolicy(CalendarTransport.Coordinator calendar){this.calendar=calendar;}
    record Decision(long epoch, long delayMillis) {}
    synchronized Decision lifecycle(boolean online, boolean foreground, boolean authenticated, boolean networkChanged){
        boolean changed=this.online!=online || this.foreground!=foreground || this.authenticated!=authenticated || networkChanged;
        this.online=online;this.foreground=foreground;this.authenticated=authenticated;
        if(!changed)return null;
        epoch++;failures=0;calendar.invalidate();
        return eligible()?new Decision(epoch,0):null;
    }
    synchronized Decision completed(long requestEpoch,boolean retryableFailure){
        if(requestEpoch!=epoch || !eligible())return null;
        epoch++;
        if(!retryableFailure){failures=0;return null;}
        if(failures>=3)return null;
        return new Decision(epoch,1000L << failures++);
    }
    synchronized boolean current(Decision d){return d!=null && d.epoch()==epoch && eligible();}
    private boolean eligible(){return online && foreground && authenticated;}
}
