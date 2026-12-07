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
        if(getPackageName().equals("uk.co.boustio.signaturedemo")){
            panel.setBackgroundColor(0xfff4f9f8);
            heading.setText("boustio");
            heading.setTextColor(0xff087f80);
            heading.setTypeface(null,android.graphics.Typeface.BOLD);
            explanation.setText("Signature Design 1.0 • Offline preview");
            explanation.setTextColor(0xff173c40);
            var calendar=new TextView(this);
            calendar.setText("Your calendar");
            calendar.setTextSize(22);
            calendar.setTextColor(0xff173c40);
            calendar.setTypeface(null,android.graphics.Typeface.BOLD);
            panel.addView(calendar,2);
            var sample=new TextView(this);
            sample.setText("SAMPLE APPOINTMENT • NOT A REAL BOOKING\n\n09:00 – 09:30\nHaircut · Demo professional\nConfirmed · £20.00");
            sample.setTextColor(0xff173c40);
            sample.setTextSize(16);
            sample.setPadding(padding,padding,padding,padding);
            var card=new android.graphics.drawable.GradientDrawable();
            card.setColor(0xffffffff);
            card.setCornerRadius(16*density);
            card.setStroke((int)density,0xffcce5e2);
            sample.setBackground(card);
            panel.addView(sample,3);
            label.setTextColor(0xff087f80);
            retry.setAllCaps(false);
            recreate.setAllCaps(false);
        }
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
