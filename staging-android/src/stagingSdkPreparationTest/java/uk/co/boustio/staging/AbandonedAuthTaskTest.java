package uk.co.boustio.staging;
import androidx.test.ext.junit.runners.AndroidJUnit4;
import com.google.android.gms.tasks.TaskCompletionSource;
import org.junit.Test;
import org.junit.runner.RunWith;
import java.util.concurrent.TimeUnit;
import java.util.concurrent.TimeoutException;
import java.util.concurrent.atomic.AtomicInteger;
import static org.junit.Assert.*;

@RunWith(AndroidJUnit4.class)
public class AbandonedAuthTaskTest {
 @Test public void delayedSuccessCannotRestoreAbandonedSession() throws Exception {
  SignInLifecycle lifecycle = new SignInLifecycle();
  lifecycle.begin();
  TaskCompletionSource<String> source = new TaskCompletionSource<>();
  AtomicInteger cleanup = new AtomicInteger();
  assertThrows(TimeoutException.class, () -> AbandonedAuthTask.await(source.getTask(), 20, TimeUnit.MILLISECONDS, lifecycle, cleanup::incrementAndGet));
  assertEquals(0, cleanup.get());
  assertThrows(SecurityException.class, lifecycle::requireAuthenticated);
  source.setResult("synthetic");
  assertEquals(1, cleanup.get());
  assertThrows(SecurityException.class, lifecycle::complete);
  lifecycle.signOut();
  assertThrows(IllegalStateException.class, lifecycle::begin);
 }
 @Test public void delayedFailureAlsoCleansUp() throws Exception {
  SignInLifecycle lifecycle = new SignInLifecycle();
  lifecycle.begin();
  TaskCompletionSource<String> source = new TaskCompletionSource<>();
  AtomicInteger cleanup = new AtomicInteger();
  assertThrows(TimeoutException.class, () -> AbandonedAuthTask.await(source.getTask(), 20, TimeUnit.MILLISECONDS, lifecycle, cleanup::incrementAndGet));
  source.setException(new IllegalStateException("synthetic failure"));
  assertEquals(1, cleanup.get());
  assertThrows(SecurityException.class, lifecycle::requireAuthenticated);
 }
 @Test public void completedTaskDoesNotTriggerAbandonedCleanup() throws Exception {
  SignInLifecycle lifecycle = new SignInLifecycle();
  lifecycle.begin();
  TaskCompletionSource<String> source = new TaskCompletionSource<>();
  source.setResult("synthetic");
  AtomicInteger cleanup = new AtomicInteger();
  assertEquals("synthetic", AbandonedAuthTask.await(source.getTask(), 1, TimeUnit.SECONDS, lifecycle, cleanup::incrementAndGet));
  lifecycle.complete();
  lifecycle.requireAuthenticated();
  assertEquals(0, cleanup.get());
 }
}
