package uk.co.boustio.staging;
import org.junit.Test;
import static org.junit.Assert.*;
import java.net.*;
import java.io.*;
import java.util.concurrent.atomic.AtomicBoolean;
public class LoopbackGatewayTest {
 @Test public void authenticatedRefreshAndRecovery() throws Exception {
  String port=System.getenv("BOUSTIO_LOOPBACK_PORT");
  org.junit.Assume.assumeNotNull(port);
  int p=Integer.parseInt(port);
  assertTrue(p>1024 && p<=65535);
  var view=new CalendarTransportTest.View();
  var policy=new RecoveryPolicy(new CalendarTransport.Coordinator(view));
  var online=new AtomicBoolean(true);
  CalendarTransport.Exchange exchange=r->{
   assertTrue(StagingRequestGuard.valid(r));
   HttpURLConnection c=(HttpURLConnection)new URL("http://127.0.0.1:"+p+"/api/business-setup?calendar=1").openConnection(java.net.Proxy.NO_PROXY);
   try {
    c.setInstanceFollowRedirects(false);c.setConnectTimeout(r.timeoutMillis());c.setReadTimeout(r.timeoutMillis());
    c.setRequestProperty("Authorization",r.authorization());
    int status=c.getResponseCode();
    if(status!=200)return new CalendarTransport.Response(status,c.getContentType(),new byte[0]);
    try(InputStream in=c.getInputStream();ByteArrayOutputStream out=new ByteArrayOutputStream()){
     byte[] b=new byte[4096];int n;
     while((n=in.read(b))!=-1){if(out.size()+n>r.maxBytes())throw new IOException("Oversized response");out.write(b,0,n);}
     return new CalendarTransport.Response(status,c.getContentType(),out.toByteArray());
    }
   } finally {c.disconnect();}
  };
  var first=policy.lifecycle(true,true,true,false);
  assertNull(policy.execute(first,()->"emulator.user.fixture",online::get,exchange));
  assertNotNull(view.value);assertTrue(view.value.contains("\"id\":\"fixture\""));
  online.set(false);policy.networkEvent(1,false,false);assertNull(view.value);
  online.set(true);var restored=policy.networkEvent(2,true,false);
  assertNull(policy.execute(restored,()->"emulator.user.fixture",online::get,exchange));assertNotNull(view.value);
  assertSnapshot(view.value,2,"10:00","confirmed",0);
  var rescheduled=policy.sessionChanged(true);
  assertNull(policy.execute(rescheduled,()->"emulator.user.fixture",online::get,exchange));
  assertSnapshot(view.value,2,"11:00","confirmed",1);
  var cancelled=policy.sessionChanged(true);
  assertNull(policy.execute(cancelled,()->"emulator.user.fixture",online::get,exchange));
  assertSnapshot(view.value,2,"11:00","cancelled",2);
  online.set(false);policy.networkEvent(3,false,false);assertNull(view.value);
  online.set(true);var reconnected=policy.networkEvent(4,true,false);
  assertNull(policy.execute(reconnected,()->"emulator.user.fixture",online::get,exchange));
  assertSnapshot(view.value,2,"11:00","cancelled",2);
  var foreign=policy.sessionChanged(true);
  assertNull(policy.execute(foreign,()->"foreign.user.fixture",online::get,exchange));assertNull(view.value);
  policy.close();
 }
 private static void assertSnapshot(String json,int count,String start,String status,int revision) throws Exception {
  assertNotNull(json);assertTrue(CalendarPayload.valid(json));
  org.json.JSONArray rows=new org.json.JSONObject(json).getJSONArray("appointments");
  assertEquals(count,rows.length());
  int matches=0,original=0;
  for(int i=0;i<rows.length();i++){
   org.json.JSONObject row=rows.getJSONObject(i);
   if(row.getString("id").equals("new-fixture")){
    matches++;assertEquals(start,row.getString("start"));assertEquals(status,row.getString("status"));assertEquals(revision+("1".equals(System.getenv("BOUSTIO_TRANSACTION_REVISIONS"))?1:0),row.getInt("revision"));
   }else if(row.getString("id").equals("fixture")){
    original++;assertEquals("09:00",row.getString("start"));assertEquals("confirmed",row.getString("status"));assertEquals("1".equals(System.getenv("BOUSTIO_TRANSACTION_REVISIONS"))?1:0,row.getInt("revision"));
   }
  }
  assertEquals(1,matches);assertEquals(1,original);
 }
}
