'use strict';
// Run against the assembled archive using the pinned SDK on Node 22.
const a = require('node:assert/strict');
const path = require('node:path');
const dir = path.resolve(process.argv[2]);
const {admits} = require(path.join(dir,'window.cjs'));
const sample = {
  project:'boustio-staging',database:'boustio-synthetic',region:'europe-west2',scope:'S1-private',
  deploymentApproved:true,stopVerified:true,billingVerified:true,effectivePolicyReviewed:true,
  cleanupApproved:true,ownerDecision:'example-owner',governanceReference:'example-r1',
  governance:'R1',externalReviewer:'none-known',independentApproval:false,
  residualRiskAccepted:true,externalRequirementsMet:true,seedApproved:true,syntheticWritesApproved:false,
  iamReference:'example-iam',rollbackReference:'example-rollback',notificationReference:'example-alert',
  residualRiskReference:'example-risk',githubEvidence:'example-run',externalObligationsReference:'example-external',
  costReference:'example-cost',
  stopReference:'example-stop',fixtureReference:'example-fixture',startMs:1000,endMs:901000
};
const cal = 'stagingCalendar';
for (const key of Object.keys(sample)) {
  const partial = {...sample};
  delete partial[key];
  a.equal(admits(partial,cal,1000),false,key);
}
a.equal(admits(sample,cal,1000),true);
for (const t of [999,886000,901000,NaN]) a.equal(admits(sample,cal,t),false);
for (const patch of [{endMs:901001},{database:'(default)'},{independentDecision:'example-owner'},
  {governanceReference:'example-owner'},{externalReviewer:'required'},{externalReviewer:'unknown'},
  {independentApproval:true},{residualRiskAccepted:false},{externalRequirementsMet:false}])
  a.equal(admits({...sample,...patch},cal,1000),false);
for (const t of ['stagingBookingWriter','stagingBookingVerifier']) {
  a.equal(admits(sample,t,1000),false);
  a.equal(admits({...sample,syntheticWritesApproved:true},t,1000),true);
}
const entries = require(path.join(dir,'index.cjs'));
const names = {stagingCalendar:'calendar',stagingBookingWriter:'booking-writer',stagingBookingVerifier:'auth-verifier'};
a.deepEqual(Object.keys(entries).sort(),Object.keys(names).sort());
(async()=>{
 for(const [name,handler] of Object.entries(entries)){
  const endpoint=handler.__endpoint;
  a.deepEqual(endpoint.region,['europe-west2']);
  a.deepEqual(endpoint.httpsTrigger.invoker,['private']);
  a.equal(endpoint.serviceAccountEmail,'boustio-staging-'+names[name]+'@boustio-staging.iam.gserviceaccount.com');
  for(const [key,value] of Object.entries({platform:'gcfv2',ingressSettings:'ALLOW_INTERNAL_ONLY',
    maxInstances:1,minInstances:0,cpu:1,concurrency:1,timeoutSeconds:15,availableMemoryMb:256}))
    a.equal(endpoint[key],value,key);
  process.env.GCLOUD_PROJECT='boustio-staging';
  process.env.FUNCTION_TARGET=name;
  let code;
  const res={set(){return this},status(v){code=v;return this},json(){return this}};
  await handler({headers:{}},res);
  a.equal(code,503);
 }
 console.log('Window boundaries, identity settings and three disabled private exports verified');
})().catch(error=>{console.error(error);process.exitCode=1});
