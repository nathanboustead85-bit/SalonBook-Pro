package uk.co.boustio.staging;
import android.app.Instrumentation;
import android.app.Activity;
import android.content.Intent;
import android.os.Bundle;
/** Dependency-free instrumentation; executes real Activity lifecycle on device. */
public final class PlatformLifecycleRunner extends Instrumentation {
    @Override public void onCreate(Bundle args){super.onCreate(args);start();}
    private void check(Activity a,String expected){
        waitForIdleSync();
        runOnMainSync(()->{
            String actual=((OfflineLifecycleActivity)a).status();
            if(!expected.equals(actual))throw new AssertionError(actual);
        });
    }
    @Override public void onStart(){
        Bundle result=new Bundle();
        Activity a=null;
        try{
            Intent intent=new Intent(getTargetContext(),OfflineLifecycleActivity.class);
            intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
            a=startActivitySync(intent);
            check(a,"Offline rehearsal: synthetic calendar");
            final Activity first=a;
            runOnMainSync(()->{callActivityOnPause(first);callActivityOnStop(first);});
            check(a,"Offline rehearsal: cleared");
            runOnMainSync(()->{callActivityOnRestart(first);callActivityOnStart(first);callActivityOnResume(first);});
            check(a,"Offline rehearsal: synthetic calendar");
            runOnMainSync(first::finish);waitForIdleSync();
            a=startActivitySync(intent);
            check(a,"Offline rehearsal: synthetic calendar");
            final OfflineLifecycleActivity second=(OfflineLifecycleActivity)a;
            runOnMainSync(second::rehearseRetry);waitForIdleSync();
            final Runnable[] stale=new Runnable[1];
            final int[] count=new int[1];
            runOnMainSync(()->{stale[0]=second.scheduledTask();count[0]=second.exchangeCount();second.recreate();});
            long deadline=android.os.SystemClock.uptimeMillis()+10000;
            while(!second.isDestroyed() && android.os.SystemClock.uptimeMillis()<deadline){android.os.SystemClock.sleep(50);waitForIdleSync();}
            if(!second.isDestroyed())throw new AssertionError("Activity recreation did not destroy original");
            runOnMainSync(()->{
                stale[0].run();
                if(second.exchangeCount()!=count[0] || !second.status().equals("Offline rehearsal: cleared"))throw new AssertionError("Destroyed activity accepted stale retry");
            });
            result.putString("stream","Platform lifecycle checks passed: background, resume, close and reopen.\n");
            finish(Activity.RESULT_OK,result);
        }catch(Throwable error){
            result.putString("stream",android.util.Log.getStackTraceString(error));
            finish(Activity.RESULT_CANCELED,result);
        }
    }
}
