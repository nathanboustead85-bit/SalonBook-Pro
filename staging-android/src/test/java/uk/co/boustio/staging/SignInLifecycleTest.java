package uk.co.boustio.staging;
import org.junit.Test;
import static org.junit.Assert.*;

public class SignInLifecycleTest {
 @Test public void persistedAccountCannotAuthorize() {
  SignInLifecycle s = new SignInLifecycle();
  assertThrows(SecurityException.class,s::requireAuthenticated);
  s.begin();
  assertThrows(SecurityException.class,s::requireAuthenticated);
  assertThrows(IllegalStateException.class,s::begin);
  s.complete();
  s.requireAuthenticated();
 }
 @Test public void timeoutCannotBeRevivedByLateCompletion() {
  SignInLifecycle s = new SignInLifecycle();
  s.begin(); s.abandon();
  assertThrows(SecurityException.class,s::complete);
  assertThrows(SecurityException.class,s::requireAuthenticated);
  s.signOut();
  assertThrows(IllegalStateException.class,s::begin);
  assertThrows(IllegalStateException.class,s::requireReusable);
 }
 @Test public void ordinaryFailureAllowsExplicitRetry() {
  SignInLifecycle s = new SignInLifecycle();
  s.begin(); s.signOut();
  assertThrows(SecurityException.class,s::complete);
  s.begin(); s.complete(); s.requireAuthenticated();
  s.signOut();
  assertThrows(SecurityException.class,s::requireAuthenticated);
 }
 @Test public void freshProviderRequiresFreshSignIn() {
  SignInLifecycle old = new SignInLifecycle();
  old.begin(); old.abandon();
  SignInLifecycle fresh = new SignInLifecycle();
  assertThrows(SecurityException.class,fresh::requireAuthenticated);
  fresh.begin(); fresh.complete(); fresh.requireAuthenticated();
  assertThrows(SecurityException.class,old::requireAuthenticated);
 }
}
