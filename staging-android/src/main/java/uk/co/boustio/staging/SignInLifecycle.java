package uk.co.boustio.staging;

/** A timed-out provider cannot be reused, even after sign-out. */
final class SignInLifecycle {
 private enum State { SIGNED_OUT, PENDING, AUTHENTICATED, QUARANTINED }
 private State state = State.SIGNED_OUT;
 synchronized void begin() {
  if (state == State.QUARANTINED || state == State.PENDING) throw new IllegalStateException("Sign-in unresolved");
  state = State.PENDING;
 }
 synchronized void complete() {
  if (state != State.PENDING) throw new SecurityException("Stale sign-in");
  state = State.AUTHENTICATED;
 }
 synchronized void abandon() { state = State.QUARANTINED; }
 synchronized void signOut() { if (state != State.QUARANTINED) state = State.SIGNED_OUT; }
 synchronized void requireAuthenticated() {
  if (state != State.AUTHENTICATED) throw new SecurityException("Explicit sign-in required");
 }
 synchronized void requireReusable() {
  if (state == State.QUARANTINED || state == State.PENDING) throw new IllegalStateException("Sign-in unresolved");
 }
}
