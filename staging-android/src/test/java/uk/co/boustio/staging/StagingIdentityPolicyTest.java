package uk.co.boustio.staging;
import org.junit.Test;
import static org.junit.Assert.*;
import java.util.HashMap;
import java.util.Map;
public class StagingIdentityPolicyTest {
 private Map<String,Object> claims(){return new HashMap<>(Map.of("email_verified",true,"email",StagingIdentityPolicy.EMAIL,"aud",StagingIdentityPolicy.PROJECT,"iss","https://securetoken.google.com/boustio-staging","sub","synthetic-uid"));}
 @Test public void configuration(){
  assertTrue(StagingIdentityPolicy.configuration(StagingIdentityPolicy.PROJECT,StagingIdentityPolicy.APP,"synthetic-uid"));
  assertFalse(StagingIdentityPolicy.configuration("production",StagingIdentityPolicy.APP,"synthetic-uid"));
  assertFalse(StagingIdentityPolicy.configuration(StagingIdentityPolicy.PROJECT,"wrong-app","synthetic-uid"));
  assertFalse(StagingIdentityPolicy.configuration(StagingIdentityPolicy.PROJECT,StagingIdentityPolicy.APP," "));
 }
 @Test public void pinnedConfiguration(){
  assertTrue(StagingIdentityPolicy.pinnedConfiguration(StagingIdentityPolicy.PROJECT,StagingIdentityPolicy.APP,StagingIdentityPolicy.APPROVED_STAGING_UID));
  assertFalse(StagingIdentityPolicy.pinnedConfiguration(StagingIdentityPolicy.PROJECT,StagingIdentityPolicy.APP,"foreign"));
  assertFalse(StagingIdentityPolicy.pinnedConfiguration("production",StagingIdentityPolicy.APP,StagingIdentityPolicy.APPROVED_STAGING_UID));
  assertFalse(StagingIdentityPolicy.pinnedConfiguration(StagingIdentityPolicy.PROJECT,"wrong-app",StagingIdentityPolicy.APPROVED_STAGING_UID));
  assertFalse(StagingIdentityPolicy.pinnedConfiguration(StagingIdentityPolicy.PROJECT,StagingIdentityPolicy.APP,null));
 }
 @Test public void account(){
  assertTrue(StagingIdentityPolicy.account("synthetic-uid","synthetic-uid",StagingIdentityPolicy.EMAIL,true));
  assertFalse(StagingIdentityPolicy.account("synthetic-uid","foreign",StagingIdentityPolicy.EMAIL,true));
  assertFalse(StagingIdentityPolicy.account("synthetic-uid","synthetic-uid","other@example.com",true));
  assertFalse(StagingIdentityPolicy.account("synthetic-uid","synthetic-uid",StagingIdentityPolicy.EMAIL,false));
 }
 @Test public void token(){
  assertTrue(StagingIdentityPolicy.token("synthetic-uid","synthetic-uid",claims(),200,100));
  for(String key:claims().keySet()){
   Map<String,Object> c=claims();c.remove(key);
   assertFalse(key,StagingIdentityPolicy.token("synthetic-uid","synthetic-uid",c,200,100));
   c=claims();c.put(key,"wrong");
   assertFalse(key,StagingIdentityPolicy.token("synthetic-uid","synthetic-uid",c,200,100));
  }
  assertFalse(StagingIdentityPolicy.token("synthetic-uid","foreign",claims(),200,100));
  assertFalse(StagingIdentityPolicy.token("synthetic-uid",null,claims(),200,100));
  assertFalse(StagingIdentityPolicy.token("synthetic-uid","synthetic-uid",claims(),100,100));
  assertFalse(StagingIdentityPolicy.token("synthetic-uid","synthetic-uid",claims(),Long.MAX_VALUE,100));
 }
}
