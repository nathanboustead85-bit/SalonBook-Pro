package uk.co.boustio.staging;
import org.junit.Test;
import static org.junit.Assert.*;
import java.net.URI;
public class StagingHttpsExchangeTest {
 @Test public void validCandidateRemainsDisabled(){
  CalendarTransport.Request r=new CalendarTransport.Request(URI.create(StagingBoundary.CANDIDATE_ORIGIN+"/api/business-setup?calendar=1"),"Bearer a.b.c",5000,1048576,false);
  assertTrue(StagingRequestGuard.valid(r));
  assertThrows(IllegalStateException.class,()->new StagingHttpsExchange().execute(r));
 }
 @Test public void rejectsForeignAndRedirectingRequests(){
  for(String url:new String[]{"http://127.0.0.1/api/business-setup?calendar=1","https://example.test/api/business-setup?calendar=1",StagingBoundary.CANDIDATE_ORIGIN+"/other"}){
   assertThrows(IllegalArgumentException.class,()->new StagingHttpsExchange().execute(new CalendarTransport.Request(URI.create(url),"Bearer a.b.c",5000,1048576,false)));
  }
  assertThrows(IllegalArgumentException.class,()->new StagingHttpsExchange().execute(new CalendarTransport.Request(URI.create(StagingBoundary.CANDIDATE_ORIGIN+"/api/business-setup?calendar=1"),"Bearer a.b.c",5000,1048576,true)));
 }
}
