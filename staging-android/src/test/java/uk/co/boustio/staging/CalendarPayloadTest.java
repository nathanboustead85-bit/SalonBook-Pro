package uk.co.boustio.staging;
import org.junit.Test;
import static org.junit.Assert.*;
public class CalendarPayloadTest {
    static final String ROW="{\"id\":\"a\",\"date\":\"2027-01-04\",\"start\":\"09:00\",\"end\":\"09:30\",\"service\":\"Haircut\",\"staff\":\"Professional\",\"status\":\"confirmed\",\"revision\":0}";
    static String wrap(String rows){return "{\"synthetic\":true,\"acceptingBookings\":false,\"appointments\":["+rows+"]}";}
    @Test public void validLifecycle(){assertTrue(CalendarPayload.valid(wrap("")));assertTrue(CalendarPayload.valid(wrap(ROW)));assertTrue(CalendarPayload.valid(wrap(ROW.replace("confirmed","cancelled"))));}
    @Test public void rawControlsCannotHideTrailingCalendarData(){
        String valid=wrap(ROW);
        for(int c=0;c<32;c++){
            if(c=='\t'||c=='\n'||c=='\r')continue;
            assertFalse("raw control "+c,CalendarPayload.valid(valid+(char)c));
        }
        assertFalse(CalendarPayload.valid(valid+(char)0+wrap("")));
        assertTrue(CalendarPayload.valid("\t"+valid+" \r\n"));
    }
    @Test public void invalidPayloads(){for(String s:new String[]{"{}",wrap(ROW)+ " trailing",wrap(ROW).replace("false","true"),wrap(ROW+","+ROW),wrap(ROW.replace("2027-01-04","2027-02-30")),wrap(ROW.replace("09:30","08:30")),wrap(ROW.replace("confirmed","unknown")),wrap(ROW.replace("\"revision\":0","\"revision\":-1")),wrap(ROW.replace("\"revision\":0","\"revision\":0,\"privateNote\":\"secret\""))})assertFalse(s,CalendarPayload.valid(s));}
    @Test public void calendarDeliveryTextMatchesBackendContract() throws Exception {
        for (String[] change : new String[][] {
                {"id","x".repeat(161)}, {"id"," "}, {"service","\u2003"},
                {"staff","\t"}, {"service","Cut\nColour"}, {"staff","A\u0085B"}}) {
            String changed = new org.json.JSONObject(ROW).put("id","other").put(change[0],change[1]).toString();
            assertFalse(CalendarPayload.valid(wrap(ROW + "," + changed)));
        }
        assertTrue(CalendarPayload.valid(wrap(ROW.replace("Haircut","Cut & Colour · Zoë"))));
    }
}
