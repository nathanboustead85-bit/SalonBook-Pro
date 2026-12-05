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
  var foreign=policy.sessionChanged(true);
  assertNull(policy.execute(foreign,()->"foreign.user.fixture",online::get,exchange));assertNull(view.value);
  policy.close();
 }
}
