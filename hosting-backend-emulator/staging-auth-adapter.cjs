// Firebase Admin verifier adapter. No initialized SDK, cloud calls at import, or deployed entry.
const project='boustio-staging';
async function verifySession(authorization,auth,now){
 if(typeof authorization!=='string'||authorization.length>16400||!/^Bearer [A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+$/.test(authorization)||!Number.isFinite(now))return null;
 if(!auth||auth.app?.options?.projectId!==project)return null;
 try{
  const c=await auth.verifyIdToken(authorization.slice(7),true);
  if(c.aud!==project||c.iss!=='https://securetoken.google.com/'+project||typeof c.uid!=='string'||!c.uid||c.uid!==c.sub||c.uid.length>128||!Number.isSafeInteger(c.exp)||c.exp<=now||!Number.isSafeInteger(c.iat)||c.iat>now||c.email_verified!==true||c.firebase?.sign_in_provider!=='password'||c.previewBusiness!=null)return null;
  return {projectId:project,uid:c.uid,verified:true,revoked:false,expiresAt:c.exp,provider:'password',emailVerified:true};
 }catch{return null;}
}
// Production dispatch remains disabled until independently approved staging activation.
function entry(){return {status:503,body:{error:'Unavailable',acceptingBookings:false}};}
module.exports={verifySession,entry};
