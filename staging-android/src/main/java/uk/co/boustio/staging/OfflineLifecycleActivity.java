package uk.co.boustio.staging;
import android.app.Activity;
import android.os.Bundle;
import android.os.Handler;
import android.os.Looper;
import android.widget.TextView;
/** Synthetic local rehearsal only. No external session or network. */
public final class OfflineLifecycleActivity extends Activity {
    private RecoveryLifecycle bridge;
    private TextView label;
    private int exchanges;
    private boolean failNext;
    private Runnable lastScheduled;
    private final Handler handler=new Handler(Looper.getMainLooper());
    @Override public void onCreate(Bundle state){
        super.onCreate(state);
        var panel=new android.widget.LinearLayout(this);
        panel.setOrientation(android.widget.LinearLayout.VERTICAL);
        final float density=getResources().getDisplayMetrics().density;
        final int padding=(int)(16*density+0.5f);
        panel.setPadding(padding,padding,padding,padding);
        panel.setOnApplyWindowInsetsListener((view,insets)->{
            int top,bottom,left,right;
            if(android.os.Build.VERSION.SDK_INT>=30){
                var bars=insets.getInsets(android.view.WindowInsets.Type.systemBars() | android.view.WindowInsets.Type.displayCutout());
                top=bars.top;bottom=bars.bottom;left=bars.left;right=bars.right;
            }else{
                top=insets.getSystemWindowInsetTop();bottom=insets.getSystemWindowInsetBottom();
                left=insets.getSystemWindowInsetLeft();right=insets.getSystemWindowInsetRight();
            }
            view.setPadding(padding+left,padding+top,padding+right,padding+bottom);
            return insets;
        });
        var heading=new TextView(this);heading.setText("Boustio | Offline TEST");heading.setTextSize(24);panel.addView(heading);
        var explanation=new TextView(this);explanation.setText("Synthetic calendar only. No live connection or customer data.");panel.addView(explanation);
        label=new TextView(this);label.setTextSize(18);panel.addView(label);
        var retry=new android.widget.Button(this);retry.setText("Simulate recovery");retry.setOnClickListener(v->rehearseRetry());panel.addView(retry);
        var recreate=new android.widget.Button(this);recreate.setText("Recreate screen");recreate.setOnClickListener(v->recreate());panel.addView(recreate);
        setContentView(panel);panel.requestApplyInsets();
        var coordinator=new CalendarTransport.Coordinator(new CalendarTransport.Renderer(){
            public void clear(){label.setText("Offline rehearsal: cleared");}
            public void render(String json){label.setText("Offline rehearsal: synthetic calendar");}
        });
        bridge=new RecoveryLifecycle(new RecoveryPolicy(coordinator),new RecoveryLifecycle.Scheduler(){
            public void cancel(){handler.removeCallbacksAndMessages(null);}
            public void schedule(long delay,Runnable task){lastScheduled=task;handler.postDelayed(task,delay);}
        },()->"local.test.fixture",()->true,r->{exchanges++;if(failNext){failNext=false;throw new java.io.IOException();}return new CalendarTransport.Response(200,"application/json",
            "{\"synthetic\":true,\"acceptingBookings\":false,\"appointments\":[]}".getBytes(java.nio.charset.StandardCharsets.UTF_8));});
        bridge.session(true);bridge.network(1,true,false);
    }
    @Override protected void onStart(){super.onStart();bridge.foreground(true);}
    @Override protected void onStop(){bridge.foreground(false);super.onStop();}
    @Override protected void onDestroy(){bridge.close();super.onDestroy();}
    void rehearseRetry(){failNext=true;bridge.session(true);}
    Runnable scheduledTask(){return lastScheduled;}
    int exchangeCount(){return exchanges;}
    String status(){return label.getText().toString();}
}
