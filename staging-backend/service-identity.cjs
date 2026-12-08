'use strict';
const project='boustio-staging';
const audience='https://europe-west2-boustio-staging.cloudfunctions.net/stagingBookingVerifier';
const writer='boustio-staging-booking-writer@boustio-staging.iam.gserviceaccount.com';
const verifier='boustio-staging-auth-verifier@boustio-staging.iam.gserviceaccount.com';
// Inject trusted platform identity lookup and cryptographic token verification.
// No cloud calls or activation are performed by this module.
function createIdentityPolicy({readRuntimeIdentity,verifyGoogleToken,clock}){
 if([readRuntimeIdentity,verifyGoogleToken,clock].some(f=>typeof f!=='function'))throw Error('Identity dependencies required');
 async function requireRuntime(role){
  const expected=role==='writer'?writer:role==='verifier'?verifier:null;
  if(!expected)throw Error('Unknown role');
  const identity=await readRuntimeIdentity();
  if(identity?.projectId!==project||identity.email!==expected)throw Error('Wrong runtime identity');
 }
 async function requireWriterToken(token){
  await requireRuntime('verifier');
  if(typeof token!=='string'||token.length>16400||!/^[-\w]+\.[-\w]+\.[-\w]+$/.test(token))throw Error('Invalid service token');
  const claims=await verifyGoogleToken(token,audience);
  const now=clock();
  if(!Number.isSafeInteger(now)||!claims||!['https://accounts.google.com','accounts.google.com'].includes(claims.iss)||claims.aud!==audience||claims.email!==writer||claims.email_verified!==true||!Number.isSafeInteger(claims.exp)||claims.exp<=now||!Number.isSafeInteger(claims.iat)||claims.iat>now)throw Error('Service identity denied');
 }
 return {requireRuntime,requireWriterToken};
}
module.exports={createIdentityPolicy,audience,writer,verifier};
