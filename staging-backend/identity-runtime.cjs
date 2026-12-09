'use strict';
const {createIdentityPolicy,audience}=require('./service-identity.cjs');
const {createIdentityBoundBooking}=require('./booking-composition.cjs');
const {createIdentityBoundVerifier}=require('./booking-verifier-entry.cjs');
// Candidate factory only: approval remains hard-disabled until independent review.
function createDisabledIdentityRuntime({readRuntimeIdentity,verifyGoogleToken,clock,getServiceToken,loadWriter,loadVerifier,fetcher}){
 const identityPolicy=createIdentityPolicy({readRuntimeIdentity,verifyGoogleToken,clock});
 return {
  writer:createIdentityBoundBooking({approved:false,identityPolicy,endpoint:audience,getServiceToken,loadWriter,fetcher}),
  verifier:createIdentityBoundVerifier({approved:false,identityPolicy,loadRuntime:loadVerifier})
 };
}
module.exports={createDisabledIdentityRuntime};

const {createGoogleIdentityAdapter}=require('./google-identity-adapter.cjs');
function createDisabledGoogleRuntime({oauthClient,readProject,readEmail,identityClient,clock,loadWriter,loadVerifier,fetcher}){
 const adapter=createGoogleIdentityAdapter({oauthClient,readProject,readEmail,identityClient});
 return createDisabledIdentityRuntime({...adapter,clock,loadWriter,loadVerifier,fetcher});
}
module.exports.createDisabledGoogleRuntime=createDisabledGoogleRuntime;

const {createGoogleSdkDependencies}=require('./google-sdk-dependencies.cjs');
function createDisabledSdkRuntime({environment=process.env,loadSdk=()=>require('google-auth-library'),...options}){
 return createDisabledGoogleRuntime({...options,...createGoogleSdkDependencies({environment,loadSdk})});
}
module.exports.createDisabledSdkRuntime=createDisabledSdkRuntime;
