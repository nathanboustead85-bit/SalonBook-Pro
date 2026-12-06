const {createInternalCalendar}=require('./internal-calendar.cjs');
const OWNER='E5sYhpGqSbbUERwRm72GGP8LA0o2';
const PROJECT='boustio-staging';
const ROUTE='/api/business-setup?calendar=1';
function createRuntimeCalendar({app,auth,db,clock,environment}){
 if(environment?.GCLOUD_PROJECT!==PROJECT||environment.FIRESTORE_EMULATOR_HOST||environment.FIREBASE_AUTH_EMULATOR_HOST)throw Error('Invalid runtime environment');
 if(app?.options?.projectId!==PROJECT||auth?.app!==app||db?.projectId!==PROJECT)throw Error('Invalid runtime project');
 const pinnedAuth={app,async verifyIdToken(token,revoked){
  if(revoked!==true)throw Error('Revocation check required');
  const claims=await auth.verifyIdToken(token,true);
  if(claims.uid!==OWNER||claims.email!=='owner-test@example.com'||claims.email_verified!==true)throw Error('Unapproved synthetic identity');
  return claims;
 }};
 const read=createInternalCalendar({app,auth:pinnedAuth,db,clock});
 return async req=>{
  const result=await read({method:req.method,url:req.originalUrl||req.url,origin:req.headers?.origin,authorization:req.headers?.authorization,body:req.rawBody?.length?true:undefined});
  return result;
 };
}
module.exports={createRuntimeCalendar};
