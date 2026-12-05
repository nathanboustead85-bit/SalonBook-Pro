package uk.co.boustio.staging;
import org.junit.Test;
import static org.junit.Assert.*;
public class IdentityRefreshGuardTest {
 @Test public void renewedRefreshInvalidatesOldTicket(){
  IdentityRefreshGuard g=new IdentityRefreshGuard();
  long old=g.begin("owner"),fresh=g.begin("owner");
  assertThrows(SecurityException.class,()->g.verify(old,"owner"));
  g.verify(fresh,"owner");
 }
 @Test public void signOutInvalidatesPendingRefresh(){
  IdentityRefreshGuard g=new IdentityRefreshGuard();
  long ticket=g.begin("owner");g.invalidate();
  assertThrows(SecurityException.class,()->g.verify(ticket,"owner"));
  g.verify(g.begin("owner"),"owner");
 }
 @Test public void accountSwitchFailsClosed(){
  IdentityRefreshGuard g=new IdentityRefreshGuard();
  long ticket=g.begin("owner");
  assertThrows(SecurityException.class,()->g.verify(ticket,"foreign"));
  assertThrows(SecurityException.class,()->g.begin("foreign"));
  assertThrows(SecurityException.class,()->g.verify(ticket,"owner"));
 }
 @Test public void missingSessionRejected(){
  IdentityRefreshGuard g=new IdentityRefreshGuard();
  assertThrows(SecurityException.class,()->g.begin(null));
  long ticket=g.begin("owner");
  assertThrows(SecurityException.class,()->g.verify(ticket,null));
 }
}
