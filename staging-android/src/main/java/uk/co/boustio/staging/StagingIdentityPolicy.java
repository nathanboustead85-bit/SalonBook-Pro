package uk.co.boustio.staging;
import java.util.Map;
final class StagingIdentityPolicy {
 static final String PROJECT="boustio-staging", APP="1:1035453677284:android:4b32777b9725ed0303b6f1", EMAIL="owner-test@example.com";
 static final String APPROVED_STAGING_UID="E5sYhpGqSbbUERwRm72GGP8LA0o2";
 static boolean pinnedConfiguration(String project,String app,String uid) {
  return APPROVED_STAGING_UID.equals(uid)&&configuration(project,app,uid);
 }
 static boolean configuration(String project,String app,String uid) {
  return PROJECT.equals(project)&&APP.equals(app)&&uid!=null&&!uid.isBlank();
 }
 static boolean account(String approved,String uid,String email,boolean verified) {
  return approved!=null&&!approved.isBlank()&&approved.equals(uid)&&EMAIL.equals(email)&&verified;
 }
 static boolean token(String approved,String current,Map<String,Object> claims,long expiry,long now) {
  return approved!=null&&!approved.isBlank()&&approved.equals(current)&&claims!=null
   &&Boolean.TRUE.equals(claims.get("email_verified"))&&EMAIL.equals(claims.get("email"))
   &&PROJECT.equals(claims.get("aud"))&&("https://securetoken.google.com/"+PROJECT).equals(claims.get("iss"))
   &&approved.equals(claims.get("sub"))&&now>0&&expiry>now&&expiry<=Long.MAX_VALUE/1000;
 }
}
