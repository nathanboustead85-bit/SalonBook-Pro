package uk.co.boustio.staging;
/** Identity provider boundary; no production Firebase configuration or network access. */
final class StagingIdentityAdapter {
 record Identity(String project,String uid,boolean verified,String token,long expiry){
  @Override public String toString(){return "StagingIdentity[redacted]";}
 }
 interface Provider { Identity refresh() throws Exception; void signOut(); }
 private final Provider provider;
 private final StagingSession session;
 private String uid;
 StagingIdentityAdapter(Provider provider,StagingSession session){this.provider=provider;this.session=session;}
 synchronized void refresh(long now) throws Exception {
  session.clear();
  if(!StagingBoundary.connectivityEnabled())throw new IllegalStateException("Authentication disabled");
  try {
   Identity i=provider.refresh();
   if(i==null||!"boustio-staging".equals(i.project())||!i.verified()||i.uid()==null||i.uid().isEmpty()||(uid!=null&&!uid.equals(i.uid())))throw new SecurityException("Invalid staging identity");
   session.install(i.token(),i.expiry(),now);
   uid=i.uid();
  }catch(Exception e){session.clear();uid=null;provider.signOut();throw e;}
 }
 synchronized void signOut(){session.clear();uid=null;provider.signOut();}
}
