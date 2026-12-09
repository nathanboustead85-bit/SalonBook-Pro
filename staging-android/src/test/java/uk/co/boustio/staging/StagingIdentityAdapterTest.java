package uk.co.boustio.staging;
import org.junit.Test;
import static org.junit.Assert.*;
public class StagingIdentityAdapterTest {
 @Test public void disabledBoundaryNeverCallsProvider() throws Exception {
  StagingSession session=new StagingSession();
  int[] calls={0,0};
  StagingIdentityAdapter adapter=new StagingIdentityAdapter(new StagingIdentityAdapter.Provider(){
   public StagingIdentityAdapter.Identity refresh(){calls[0]++;return new StagingIdentityAdapter.Identity("boustio-staging","synthetic",true,"a.b.c",100);}
   public void signOut(){calls[1]++;}
  },session);
  assertThrows(IllegalStateException.class,()->adapter.refresh(1));
  assertEquals(0,calls[0]);assertNull(session.current(1));
  adapter.signOut();assertEquals(1,calls[1]);assertNull(session.current(1));
 }
 @Test public void diagnosticsNeverExposeCredentialsOrIdentity() {
  String token="secret.token.fixture",uid="private-user";
  var identity=new StagingIdentityAdapter.Identity("boustio-staging",uid,true,token,100);
  var request=new CalendarTransport.Request(java.net.URI.create("https://example.invalid"),"Bearer "+token,5000,1048576,false);
  var response=new CalendarTransport.Response(200,"application/json",uid.getBytes(java.nio.charset.StandardCharsets.UTF_8));
  assertEquals("StagingIdentity[redacted]",identity.toString());
  assertEquals("CalendarRequest[redacted]",request.toString());
  assertEquals("CalendarResponse[status=200]",response.toString());
  assertEquals(token,identity.token());
  assertEquals("Bearer "+token,request.authorization());
 }
}
