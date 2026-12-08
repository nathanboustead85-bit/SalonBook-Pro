'use strict';
const {audience}=require('./service-identity.cjs');
// Trusted Google SDK and metadata readers must be supplied by the reviewed runtime.
function createGoogleIdentityAdapter({oauthClient,readProject,readEmail,identityClient}){
 if(typeof oauthClient?.verifyIdToken!=='function'||typeof readProject!=='function'||typeof readEmail!=='function'||typeof identityClient?.fetchIdToken!=='function')throw Error('Missing trusted identity dependencies');
 return {
  async readRuntimeIdentity(){return {projectId:await readProject(),email:await readEmail()};},
  async verifyGoogleToken(token,target){
   if(target!==audience)throw Error('Wrong audience');
   const ticket=await oauthClient.verifyIdToken({idToken:token,audience});
   const claims=ticket.getPayload();
   if(!claims)throw Error('Missing verified claims');
   return claims;
  },
  async getServiceToken(target){
   if(target!==audience)throw Error('Wrong audience');
   const token=await identityClient.fetchIdToken(audience);
   if(typeof token!=='string'||token.length>16400||!/^[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+$/.test(token))throw Error('Invalid identity token');
   return token;
  }
 };
}
module.exports={createGoogleIdentityAdapter};
