package uk.co.boustio.staging;
import org.junit.Test;
import static org.junit.Assert.*;
public class EmulatorDeliveryTest {
 @Test public void validateDelivery() throws Exception {
  String path=System.getenv("BOUSTIO_DELIVERY_FIXTURE");
  org.junit.Assume.assumeNotNull(path);
  String json=new String(java.nio.file.Files.readAllBytes(java.nio.file.Paths.get(path)), java.nio.charset.StandardCharsets.UTF_8);
  assertTrue(CalendarPayload.valid(json));
  assertTrue(json.contains("\"id\":\"fixture\""));
  assertFalse(CalendarPayload.valid(json.replace("\"acceptingBookings\":false","\"acceptingBookings\":true")));
 }
 @Test public void websiteBookingReachesCalendarTransport() throws Exception {
  String path=System.getenv("BOUSTIO_BOOKING_DELIVERY_FIXTURE");
  org.junit.Assume.assumeNotNull(path);
  org.json.JSONObject fixture=new org.json.JSONObject(new String(java.nio.file.Files.readAllBytes(java.nio.file.Paths.get(path)),java.nio.charset.StandardCharsets.UTF_8));
  String id=fixture.getString("confirmedId");
  byte[] payload=fixture.getJSONObject("calendar").toString().getBytes(java.nio.charset.StandardCharsets.UTF_8);
  CalendarTransportTest.View view=new CalendarTransportTest.View();
  CalendarTransport.Coordinator coordinator=new CalendarTransport.Coordinator(view);
  java.util.concurrent.atomic.AtomicBoolean online=new java.util.concurrent.atomic.AtomicBoolean(true);
  CalendarTransport.Exchange exchange=r->new CalendarTransport.Response(200,"application/json",payload);
  coordinator.refresh(()->"a.b.c",online::get,exchange);
  assertNotNull(view.value);
  assertConfirmedVisit(view.value,id);
  online.set(false);coordinator.refresh(()->"a.b.c",online::get,exchange);assertNull(view.value);
  online.set(true);coordinator.refresh(()->"a.b.c",online::get,exchange);assertNotNull(view.value);assertConfirmedVisit(view.value,id);
  coordinator.invalidate();assertNull(view.value);
 }
 private static void assertConfirmedVisit(String json,String id) throws Exception {
  org.json.JSONArray rows=new org.json.JSONObject(json).getJSONArray("appointments");
  assertEquals(2,rows.length());
  int matches=0;
  for(int i=0;i<rows.length();i++){
   org.json.JSONObject row=rows.getJSONObject(i);
   if(id.equals(row.getString("id"))){
    matches++;
    assertEquals("2027-01-01",row.getString("date"));
    assertEquals("11:00",row.getString("start"));
    assertEquals("11:30",row.getString("end"));
    assertEquals("Haircut",row.getString("service"));
    assertEquals("Test staff",row.getString("staff"));
    assertEquals("confirmed",row.getString("status"));
    assertEquals(1,row.getInt("revision"));
   }
  }
  assertEquals(1,matches);
 }
}
