'use strict';
const {audience}=require('./service-identity.cjs');
// SDK construction is lazy; importing this module cannot contact Google.
function createGoogleSdkDependencies({loadSdk,environment}){
 let auth,oauth;
 function requireRuntime(){
  if(environment.GCLOUD_PROJECT!=='boustio-staging'||environment.FIRESTORE_EMULATOR_HOST||environment.FIREBASE_AUTH_EMULATOR_HOST)throw Error('Wrong runtime');
 }
 function sdk(){requireRuntime();return loadSdk();}
 function googleAuth(){requireRuntime();return auth||(auth=new (sdk().GoogleAuth)());}
 return {
  oauthClient:{async verifyIdToken(options){
   if(options.audience!==audience)throw Error('Wrong audience');
   requireRuntime();
   oauth=oauth||new (sdk().OAuth2Client)();
   return oauth.verifyIdToken(options);
  }},
  async readProject(){return googleAuth().getProjectId();},
  async readEmail(){const credentials=await googleAuth().getCredentials();return credentials.client_email;},
  identityClient:{async fetchIdToken(target){
   if(target!==audience)throw Error('Wrong audience');
   const client=await googleAuth().getIdTokenClient(audience);
   requireRuntime();
   return client.idTokenProvider.fetchIdToken(audience);
  }}
 };
}
module.exports={createGoogleSdkDependencies};
