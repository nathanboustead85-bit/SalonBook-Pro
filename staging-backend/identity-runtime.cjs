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
