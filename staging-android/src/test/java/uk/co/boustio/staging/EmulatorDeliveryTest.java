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
  if(path==null){assertFalse("CI requires booking delivery fixture","true".equals(System.getenv("CI")));return;}
  org.json.JSONObject fixture=new org.json.JSONObject(new String(java.nio.file.Files.readAllBytes(java.nio.file.Paths.get(path)),java.nio.charset.StandardCharsets.UTF_8));
  String id=fixture.getString("confirmedId");
  byte[] payload=fixture.getJSONObject("calendar").toString().getBytes(java.nio.charset.StandardCharsets.UTF_8);
  CalendarTransportTest.View view=new CalendarTransportTest.View();
  CalendarTransport.Coordinator coordinator=new CalendarTransport.Coordinator(view);
  java.util.concurrent.atomic.AtomicBoolean online=new java.util.concurrent.atomic.AtomicBoolean(true);
  CalendarTransport.Exchange exchange=r->new CalendarTransport.Response(200,"application/json",payload);
  coordinator.refresh(()->"a.b.c",online::get,exchange);
  assertNotNull(view.value);
  org.json.JSONArray rows=new org.json.JSONObject(view.value).getJSONArray("appointments");
  assertEquals(2,rows.length());
  int matches=0;
  for(int i=0;i<rows.length();i++){
   org.json.JSONObject row=rows.getJSONObject(i);
   if(id.equals(row.getString("id"))){matches++;assertEquals("11:00",row.getString("start"));assertEquals("Haircut",row.getString("service"));assertEquals("confirmed",row.getString("status"));}
  }
  assertEquals(1,matches);
  online.set(false);coordinator.refresh(()->"a.b.c",online::get,exchange);assertNull(view.value);
  online.set(true);coordinator.refresh(()->"a.b.c",online::get,exchange);assertNotNull(view.value);assertTrue(view.value.contains(id));
  coordinator.invalidate();assertNull(view.value);
 }
}
