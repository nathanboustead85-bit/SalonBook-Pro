package uk.co.boustio.staging;
import org.junit.Test;
import static org.junit.Assert.*;
public class StagingSessionTest {
 @Test public void disabledSessionCannotInstallCredentials(){
  StagingSession s=new StagingSession();
  assertNull(s.current(1));
  assertThrows(IllegalStateException.class,()->s.install("a.b.c",100,1));
  assertNull(s.current(2));
  s.clear();
  assertNull(s.current(3));
 }
 @Test public void invalidAndExpiredCredentialsRemainUnavailable(){
  StagingSession s=new StagingSession();
  for(String token:new String[]{null,"invalid","a.b.c"}){
   assertThrows(IllegalStateException.class,()->s.install(token,1,2));
   assertNull(s.current(2));
  }
 }
}
