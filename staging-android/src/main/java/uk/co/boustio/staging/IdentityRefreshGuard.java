package uk.co.boustio.staging;
/** In-memory refresh generation; never enables connectivity. */
final class IdentityRefreshGuard {
 private long generation;
 private String uid;
 synchronized long begin(String candidate) {
  if(candidate==null||candidate.isBlank())throw new SecurityException("Missing identity");
  if(uid!=null&&!uid.equals(candidate)){invalidate();throw new SecurityException("Identity changed");}
  uid=candidate;
  return ++generation;
 }
 synchronized void verify(long ticket,String current) {
  if(ticket!=generation||uid==null||!uid.equals(current))throw new SecurityException("Stale identity refresh");
 }
 synchronized void invalidate(){generation++;uid=null;}
}
