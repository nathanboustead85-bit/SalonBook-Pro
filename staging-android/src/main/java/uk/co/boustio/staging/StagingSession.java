package uk.co.boustio.staging;
/** In-memory credential lifecycle. Only a future approved identity adapter may install credentials. */
final class StagingSession {
 private String token;
 private long expiresAt;
 synchronized void install(String candidate,long expiry,long now){
  clear();
  if(!StagingBoundary.connectivityEnabled())throw new IllegalStateException("Authentication disabled");
  if(now<0||expiry<=now||candidate==null||candidate.length()>16384||!candidate.matches("[A-Za-z0-9_-]+\\.[A-Za-z0-9_-]+\\.[A-Za-z0-9_-]+"))throw new IllegalArgumentException("Invalid credential");
  token=candidate;expiresAt=expiry;
 }
 synchronized String current(long now){
  if(!StagingBoundary.connectivityEnabled()||now<0||now>=expiresAt){clear();return null;}
  return token;
 }
 synchronized void clear(){token=null;expiresAt=0;}
}
