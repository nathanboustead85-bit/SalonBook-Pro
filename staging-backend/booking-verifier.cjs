'use strict';
const {verifySession}=require('./staging-auth-adapter.cjs');
// Offline composition boundary: transport and service identity must be supplied by an independently approved runtime.
function createVerifier({auth,clock}){
 if(auth?.app?.options?.projectId!=='boustio-staging'||typeof clock!=='function')throw Error('Invalid verifier runtime');
 return async authorization=>verifySession(authorization,auth,clock());
}
function createVerifierClient({transport}){
 if(typeof transport!=='function')throw Error('Verifier transport required');
 return async (authorization,now)=>{
  if(typeof authorization!=='string'||!/^Bearer [A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+$/.test(authorization)||authorization.length>16400)return null;
  const session=await transport(authorization);
  if(session?.projectId!=='boustio-staging'||session.verified!==true||session.revoked!==false||session.emailVerified!==true||session.provider!=='password'||!Number.isSafeInteger(session.expiresAt)||session.expiresAt<=now)return null;
  return session;
 };
}
module.exports={createVerifier,createVerifierClient};
