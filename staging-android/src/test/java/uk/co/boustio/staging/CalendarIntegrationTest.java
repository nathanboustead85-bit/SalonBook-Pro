package uk.co.boustio.staging;
import org.junit.Test;
import static org.junit.Assert.*;
import org.json.*;
import java.nio.file.Files;
import java.nio.charset.StandardCharsets;
public class CalendarIntegrationTest {
    @Test public void backendGeneratedLifecycle() throws Exception {
        String fixture=System.getenv("BOUSTIO_CALENDAR_FIXTURE");
        if(fixture==null){assertFalse("CI requires generated fixture","true".equals(System.getenv("CI")));return;}
        JSONArray results=new JSONArray(new String(Files.readAllBytes(java.nio.file.Paths.get(fixture)),StandardCharsets.UTF_8));
        assertEquals(8,results.length());
        CalendarTransportTest.View view=new CalendarTransportTest.View();
        for(int i=0;i<results.length();i++){
            JSONObject r=results.getJSONObject(i);
            CalendarTransport.refresh(()->"a.b.c",()->true,q->new CalendarTransport.Response(r.getInt("status"),"application/json",r.optJSONObject("body")==null?new byte[0]:r.getJSONObject("body").toString().getBytes(StandardCharsets.UTF_8)),view);
            if(i==2||i>=6){assertNull(view.value);continue;}
            assertNotNull(view.value);
            JSONArray rows=new JSONObject(view.value).getJSONArray("appointments");
            if(i==0){assertEquals(0,rows.length());continue;}
            assertEquals(1,rows.length());
            assertEquals(i>=4?"10:00":"09:00",rows.getJSONObject(0).getString("start"));
            assertEquals(i==5?"cancelled":"confirmed",rows.getJSONObject(0).getString("status"));
        }
    }
}
