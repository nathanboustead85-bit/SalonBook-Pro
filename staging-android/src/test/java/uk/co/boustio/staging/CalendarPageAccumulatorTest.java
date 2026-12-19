package uk.co.boustio.staging;
import org.junit.Test;
import static org.junit.Assert.*;
import org.json.*;
public class CalendarPageAccumulatorTest {
 private JSONObject row(String id,String date,String start)throws Exception{
  return new JSONObject().put("id",id).put("date",date).put("start",start).put("end","12:00").put("service","Cut").put("staff","Staff").put("status","confirmed").put("revision",1);
 }
 private String page(JSONObject row,Object cursor)throws Exception{
  return new JSONObject().put("synthetic",true).put("acceptingBookings",false).put("appointments",new JSONArray().put(row)).put("nextCursor",cursor).toString();
 }
 private JSONObject cursor(String id)throws Exception{return new JSONObject().put("id",id).put("date","2027-01-01");}
 private CalendarPageAccumulator fresh(){return new CalendarPageAccumulator("2027-01-01","2027-01-31",1);}
 @Test public void assemblesAndSortsOnlyAfterCompletion()throws Exception{
  var a=fresh();
  assertEquals("a",a.append(page(row("a","2027-01-01","10:00"),cursor("a"))).getString("id"));
  assertThrows(IllegalStateException.class,a::finish);
  assertNull(a.append(page(row("b","2027-01-01","09:00"),JSONObject.NULL)));
  JSONArray rows=new JSONObject(a.finish()).getJSONArray("appointments");
  assertEquals(2,rows.length());assertEquals("b",rows.getJSONObject(0).getString("id"));
 }
 @Test public void duplicateAcrossPagesFailsClosed()throws Exception{
  var a=fresh();a.append(page(row("a","2027-01-01","09:00"),cursor("a")));
  assertThrows(JSONException.class,()->a.append(page(row("a","2027-01-01","09:00"),JSONObject.NULL)));
  assertThrows(IllegalStateException.class,a::finish);
 }
 @Test public void rejectsForeignDateAndUnrelatedCursor()throws Exception{
  var a=fresh();assertThrows(JSONException.class,()->a.append(page(row("a","2027-02-01","09:00"),JSONObject.NULL)));
  var b=fresh();assertThrows(JSONException.class,()->b.append(page(row("a","2027-01-01","09:00"),cursor("b"))));
 }
 @Test public void interruptedLastPageNeverCompletesAnEarlierCalendar()throws Exception{
  String first=page(row("a","2027-01-01","09:00"),cursor("a"));
  String last=page(row("b","2027-01-01","10:00"),JSONObject.NULL);
  for(String suffix:new String[]{"\0"+first,"\f","\u001f",first}){
   var sequence=fresh();
   sequence.append(first);
   assertThrows(JSONException.class,()->sequence.append(last+suffix));
   assertThrows(IllegalStateException.class,sequence::finish);
   assertThrows(IllegalStateException.class,()->sequence.append(last));
  }
  var retry=fresh();
  retry.append(first);
  assertNull(retry.append(last+" \n\t\r"));
  assertEquals(2,new JSONObject(retry.finish()).getJSONArray("appointments").length());
 }
}
