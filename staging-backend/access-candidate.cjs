'use strict';
// Offline contract for a future gateway; no credential acquisition or network.
async function prepare(req, verifyUser, issueServiceToken, audience) {
 if(req.method!=='GET'||req.path!=='/api/business-setup?calendar=1'||req.body!=null)return null;
 const auth=req.authorization;
 if(typeof auth!=='string'||auth.length>16391||!/^Bearer [A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+$/.test(auth))return null;
 if(req.serverlessAuthorization!=null)return null;
 try {
  if(await verifyUser(auth)!==true)return null;
  const token=await issueServiceToken(audience);
  if(typeof token!=='string'||token.length>16384||!/^[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+$/.test(token)||'Bearer '+token===auth)return null;
  return {method:'GET',path:req.path,headers:{Authorization:auth,'X-Serverless-Authorization':'Bearer '+token},redirect:'error'};
 }catch{return null;}
}
module.exports={prepare,activationEnabled:false};
