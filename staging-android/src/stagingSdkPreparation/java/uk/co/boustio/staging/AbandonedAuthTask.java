package uk.co.boustio.staging;
import com.google.android.gms.tasks.Task;
import com.google.android.gms.tasks.Tasks;
import java.util.concurrent.TimeUnit;
import java.util.concurrent.TimeoutException;

final class AbandonedAuthTask {
 static <T> T await(Task<T> task, long timeout, TimeUnit unit, SignInLifecycle lifecycle, Runnable cleanup) throws Exception {
  try { return Tasks.await(task, timeout, unit); }
  catch (TimeoutException | InterruptedException e) {
   lifecycle.abandon();
   task.addOnCompleteListener(Runnable::run, ignored -> cleanup.run());
   if (e instanceof InterruptedException) Thread.currentThread().interrupt();
   throw e;
  }
 }
}
