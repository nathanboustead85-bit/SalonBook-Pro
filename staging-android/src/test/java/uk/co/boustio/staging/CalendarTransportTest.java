package uk.co.boustio.staging;
import org.junit.Test;
import static org.junit.Assert.*;
import java.nio.charset.StandardCharsets;
import java.util.concurrent.atomic.AtomicReference;
import java.util.concurrent.atomic.AtomicBoolean;
public class CalendarTransportTest {
    static class View implements CalendarTransport.Renderer {
        String value="old"; public void clear(){value=null;} public void render(String json){value=json;}
    }
    static CalendarTransport.Response ok(){return new CalendarTransport.Response(200,"application/json", CalendarPayloadTest.wrap("").getBytes(StandardCharsets.UTF_8));}
    @Test public void interruptedJsonCannotDisplayTheFirstCalendar(){
        View view=new View();
        String visit=CalendarPayloadTest.wrap(CalendarPayloadTest.ROW);
        byte[] interrupted=(visit+(char)0+CalendarPayloadTest.wrap("")).getBytes(StandardCharsets.UTF_8);
        CalendarTransport.refresh(()->"a.b.c",()->true,
            r->new CalendarTransport.Response(200,"application/json",interrupted),view);
        assertNull(view.value);
        CalendarTransport.refresh(()->"a.b.c",()->true,r->ok(),view);
        assertEquals(CalendarPayloadTest.wrap(""),view.value);
    }
    @Test public void exactHttpsRequestAndRecovery(){
        View v=new View(); AtomicBoolean online=new AtomicBoolean(true);
        CalendarTransport.Exchange exchange=r->{assertEquals("https://boustio-staging.web.app/api/business-setup?calendar=1",r.uri().toString());assertEquals("Bearer a.b.c",r.authorization());assertFalse(r.followRedirects());assertEquals(5000,r.timeoutMillis());return ok();};
        CalendarTransport.refresh(()->"a.b.c",online::get,exchange,v);assertEquals(CalendarPayloadTest.wrap(""),v.value);
        online.set(false);CalendarTransport.refresh(()->"a.b.c",online::get,r->{fail();return null;},v);assertNull(v.value);
        online.set(true);CalendarTransport.refresh(()->"a.b.c",online::get,exchange,v);assertEquals(CalendarPayloadTest.wrap(""),v.value);
    }
    @Test public void rejectsRedirectAndSessionChange(){
        View v=new View(); AtomicReference<String> token=new AtomicReference<>("a.b.c");
        CalendarTransport.refresh(token::get,()->true,r->new CalendarTransport.Response(302,"application/json",new byte[0]),v);assertNull(v.value);
        CalendarTransport.refresh(token::get,()->true,r->{token.set("d.e.f");return ok();},v);assertNull(v.value);
    }
    @Test public void rejectsOversizeAndFailures(){
        View v=new View();
        CalendarTransport.refresh(()->"a.b.c",()->true,r->new CalendarTransport.Response(200,"application/json",new byte[1048577]),v);assertNull(v.value);
        CalendarTransport.refresh(()->"a.b.c",()->true,r->{throw new java.io.IOException();},v);assertNull(v.value);
        CalendarTransport.refresh(()->"a.b.c",()->true,r->new CalendarTransport.Response(401,"application/json",new byte[0]),v);assertNull(v.value);
    }
    @Test public void overlappingRefreshCannotOverwriteNewerResult(){
        View v=new View(); CalendarTransport.Coordinator c=new CalendarTransport.Coordinator(v);
        c.refresh(()->"a.b.c",()->true,r->{c.refresh(()->"a.b.c",()->true,x->new CalendarTransport.Response(401,"application/json",new byte[0]));return ok();});
        assertNull(v.value);
        c.refresh(()->"a.b.c",()->true,r->{c.refresh(()->"a.b.c",()->true,x->ok());throw new java.io.IOException();});
        assertEquals(CalendarPayloadTest.wrap(""),v.value);
    }
    @Test public void sameTokenLogoutAndReconnectInvalidateInFlightResponse(){
        View v=new View(); CalendarTransport.Coordinator c=new CalendarTransport.Coordinator(v);
        c.refresh(()->"a.b.c",()->true,r->{c.invalidate();return ok();});assertNull(v.value);
        c.refresh(()->"a.b.c",()->true,r->ok());assertEquals(CalendarPayloadTest.wrap(""),v.value);
        c.invalidate();assertNull(v.value);
    }
    @Test public void accessDenialClearsTheVisitWithoutFallbackUntilAnExplicitRefresh(){
        String visit=CalendarPayloadTest.wrap(CalendarPayloadTest.ROW);
        byte[] body=visit.getBytes(StandardCharsets.UTF_8);
        CalendarTransport.Response success=new CalendarTransport.Response(200,"application/json",body);
        for(int status:new int[]{401,403,429,503}){
            View view=new View();
            CalendarTransport.Coordinator calendar=new CalendarTransport.Coordinator(view);
            calendar.refresh(()->"a.b.c",()->true,r->success);
            assertEquals(visit,view.value);

            java.util.concurrent.atomic.AtomicInteger requests=new java.util.concurrent.atomic.AtomicInteger();
            calendar.refresh(()->"a.b.c",()->true,r->{
                requests.incrementAndGet();
                assertNull(view.value);
                // Even a parseable payload on a failed response must stay hidden.
                return new CalendarTransport.Response(status,"application/json",body);
            });
            assertEquals(1,requests.get());
            assertNull(view.value);

            calendar.refresh(()->"a.b.c",()->true,r->success);
            assertEquals(visit,view.value);
        }
    }
    @Test public void deniedRefreshCannotBeUndoneByAnOlderSuccessfulVisit(){
        View view=new View();
        CalendarTransport.Coordinator calendar=new CalendarTransport.Coordinator(view);
        byte[] body=CalendarPayloadTest.wrap(CalendarPayloadTest.ROW).getBytes(StandardCharsets.UTF_8);
        calendar.refresh(()->"a.b.c",()->true,older->{
            calendar.refresh(()->"a.b.c",()->true,current->
                new CalendarTransport.Response(403,"application/json",body));
            return new CalendarTransport.Response(200,"application/json",body);
        });
        assertNull(view.value);
    }
    @Test(expected=IllegalStateException.class) public void activationRemainsDisabled(){CalendarTransport.connect();}
}
