package uk.co.boustio.staging;
import java.net.URI;
import org.junit.Test;
import static org.junit.Assert.*;
public class StagingRequestGuardTest {
    private CalendarTransport.Request request(String url,String auth,boolean redirects){
        return new CalendarTransport.Request(URI.create(url),auth,5000,1048576,redirects);
    }
    @Test public void exactRequestOnly(){
        String url=StagingBoundary.CANDIDATE_ORIGIN+"/api/business-setup?calendar=1";
        assertTrue(StagingRequestGuard.valid(request(url,"Bearer a.b.c",false)));
        for(String invalid:new String[]{url+"&extra=1",url+"#fragment",url.replace("https:","http:"),url.replace("web.app","web.app.evil.test"),url.replace("calendar=1","calendar=0")})
            assertFalse(StagingRequestGuard.valid(request(invalid,"Bearer a.b.c",false)));
        assertFalse(StagingRequestGuard.valid(request(url,"Bearer a.b.",false)));
        assertFalse(StagingRequestGuard.valid(request(url,"Bearer a.b.c",true)));
        assertFalse(StagingRequestGuard.valid(new CalendarTransport.Request(URI.create(url),"Bearer a.b.c",0,1048576,false)));
        assertFalse(StagingRequestGuard.valid(new CalendarTransport.Request(URI.create(url),"Bearer a.b.c",5000,1048577,false)));
        try{StagingRequestGuard.disabledExchange(request(url,"Bearer a.b.c",false));fail("Connectivity must remain disabled");}
        catch(IllegalStateException expected){}
    }
}
