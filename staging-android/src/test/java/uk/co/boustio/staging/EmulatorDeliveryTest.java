package uk.co.boustio.staging;
import org.junit.Test;
import static org.junit.Assert.*;
public class EmulatorDeliveryTest {
 @Test public void validateDelivery() throws Exception {
  String path=System.getenv("BOUSTIO_DELIVERY_FIXTURE");
  org.junit.Assume.assumeNotNull(path);
  String json=java.nio.file.Files.readString(java.nio.file.Path.of(path));
  assertTrue(CalendarPayload.valid(json));
  assertTrue(json.contains("\"id\":\"fixture\""));
  assertFalse(CalendarPayload.valid(json.replace("\"acceptingBookings\":false","\"acceptingBookings\":true")));
 }
}
