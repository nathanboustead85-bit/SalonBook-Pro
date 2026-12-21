'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const {blockers,iamChecks}=require('./physical-test-preflight.cjs');
const env=require('../docs/shared-staging-environment.json');
const plan=require('./permission-plan.json');
const writer=require('./writer-permission-plan.json');
const evidence={
 projectId:'boustio-staging',databaseId:'boustio-synthetic',
 readerIdentity:plan.proposedRuntimeIdentity,writerIdentity:writer.identity,
 verifierIdentity:require('./service-identity.cjs').verifier,
 reviewer:'synthetic-independent-reviewer',observedAt:'2026-12-08T10:00:00Z',reviewReference:'fixture-review',
 checks:Object.fromEntries(Object.keys(iamChecks).map(key=>[key,{status:'verified',reference:'fixture-'+key}]))
};
const approval={projectId:'boustio-staging',scope:'synthetic-physical-demo',owner:'synthetic-owner',reference:'fixture-approval',iamReviewReference:evidence.reviewReference};
const e={...env,projectId:'boustio-staging',origin:'https://boustio-staging.web.app',authentication:'verified',databasePermissions:'verified',writerPermissions:'verified',iamEvidence:evidence,approval,deployment:true};
const p={...plan,activationApproved:true,deploymentEnabled:true};
const w={...writer,activationApproved:true,deploymentEnabled:true};
test('repository remains blocked',()=>assert.ok(blockers().length>0));
test('hypothetical complete evidence satisfies predicate',()=>assert.deepEqual(blockers(e,p,w),[]));
for(const key of ['authentication','databasePermissions','writerPermissions','approval','projectId','origin','deployment']){
 test('missing '+key+' blocks activation',()=>assert.ok(blockers({...e,[key]:null},p,w).length>0));
}
for(const key of ['activationApproved','deploymentEnabled']){
 test('reader '+key+' required',()=>assert.ok(blockers(e,{...p,[key]:false},w).length>0));
 test('writer '+key+' required',()=>assert.ok(blockers(e,p,{...w,[key]:false}).length>0));
}
for(const key of ['project','identity','databaseId','readerIdentityUnchanged']){
 test('invalid writer '+key+' blocks activation',()=>assert.ok(blockers(e,p,{...w,[key]:null}).length>0));
}
for(const key of ['liveBookings','payments','messaging','devMigration']){
 test('unsafe '+key+' blocks activation',()=>assert.ok(blockers({...e,[key]:true},p,w).length>0));
}

test('writer verification cannot be replaced by reader verification',()=>assert.ok(blockers({...e,writerPermissions:'unverified'},p,w).some(x=>x.includes('writer permissions'))));

test('status flags cannot substitute for independent IAM evidence',()=>{
 const missing=blockers({...e,iamEvidence:null},p,w);
 assert.ok(missing.includes('Scoped independent IAM review reference and timestamp'));
 for(const label of Object.values(iamChecks))assert.ok(missing.includes('IAM evidence: '+label));
});

for(const [key,label] of Object.entries(iamChecks)){
 test('missing, partial or unreferenced IAM finding blocks '+key,()=>{
  for(const finding of [null,{status:'partial',reference:'historical-run'},{status:'verified',reference:' '}]) {
   const review={...evidence,checks:{...evidence.checks,[key]:finding}};
   assert.ok(blockers({...e,iamEvidence:review},p,w).includes('IAM evidence: '+label));
  }
 });
}

test('independent review must match the staging resources and record who reviewed them and when',()=>{
 for(const fields of [
  {projectId:'demo-boustio'},{databaseId:'(default)'},{readerIdentity:writer.identity},
  {writerIdentity:plan.proposedRuntimeIdentity},{reviewer:' '},{reviewReference:''},
  {observedAt:'2026-02-30T10:00:00Z'},{observedAt:'2026-12-08'}
 ]){
  assert.ok(blockers({...e,iamEvidence:{...evidence,...fields}},p,w)
   .includes('Scoped independent IAM review reference and timestamp'));
 }
 assert.ok(blockers(e,{...p,proposedRuntimeIdentity:writer.identity},w)
  .includes('Dedicated staging calendar reader identity'));
});

test('independent review needs separate, scoped owner approval tied to the same review',()=>{
 for(const candidate of [
  true,'approved',{...approval,scope:'static-staging-hosting'},{...approval,projectId:'demo-boustio'},
  {...approval,owner:evidence.reviewer},{...approval,reference:evidence.reviewReference},
  {...approval,iamReviewReference:'superseded-review'},{...approval,reference:' '}
 ]){
  assert.ok(blockers({...e,approval:candidate},p,w).includes('Independent review and explicit staging approval'));
 }
});

test('recorded static Hosting approval does not authorise the physical demo',()=>{
 const staticApproval=require('../staging-hosting/STATIC-RELEASE-APPROVAL.json');
 assert.equal(staticApproval.ownerApproval,true);
 assert.ok(blockers({...e,approval:staticApproval},p,w)
  .includes('Independent review and explicit staging approval'));
});

test('repository preflight reports the outstanding cloud review and default database evidence',()=>{
 const missing=blockers();
 assert.ok(missing.includes('Scoped independent IAM review reference and timestamp'));
 assert.ok(missing.includes('IAM evidence: '+iamChecks.defaultDatabase));
 assert.ok(missing.includes('IAM evidence: '+iamChecks.runtimeIdentities));
});

test('reviewed reader region and roles must match even with complete fixture evidence',()=>{
 for(const region of [undefined,'us-central1']){
  assert.ok(blockers(e,{...p,region},w).includes('Reviewed staging calendar region'));
 }
 for(const proposedRuntimeRoles of [null,[],[...p.proposedRuntimeRoles,'roles/editor'],
    ['roles/datastore.viewer','roles/datastore.viewer']]){
  assert.ok(blockers(e,{...p,proposedRuntimeRoles},w).includes('Review changed calendar role plan'));
 }
});

test('writer plan preserves exact grants and required denials',()=>{
 for(const proposedPermissions of [null,w.proposedPermissions.slice(1),
    [...w.proposedPermissions,'datastore.entities.delete'],Array(4).fill('datastore.entities.get')]){
  assert.ok(blockers(e,p,{...w,proposedPermissions}).includes('Review changed booking writer permission plan'));
 }
 for(const deniedExpected of [null,[],['firebaseauth.users.update'],['datastore.entities.delete']]){
  assert.ok(blockers(e,p,{...w,deniedExpected}).includes('Preserve booking writer denial checks'));
 }
 assert.deepEqual(blockers(e,{...p,proposedRuntimeRoles:[...p.proposedRuntimeRoles].reverse()},
  {...w,proposedPermissions:[...w.proposedPermissions].reverse(),
   deniedExpected:[...w.deniedExpected,'datastore.entities.list']}),[]);
});


test('the IAM review and owner evidence must name the same three service accounts',()=>{
 const {identities}=require('./owner-approval-evidence.cjs');
 assert.deepEqual([evidence.readerIdentity,evidence.writerIdentity,evidence.verifierIdentity],identities);
 assert.equal(new Set(identities).size,3);
});

test('an otherwise complete review cannot omit or substitute the authentication verifier',()=>{
 const {verifierIdentity,...withoutVerifier}=evidence;
 const invalid=[withoutVerifier,...[null,' ',writer.identity,plan.proposedRuntimeIdentity,
  'boustio-review-reader@boustio-staging.iam.gserviceaccount.com',
  verifierIdentity.replace('@boustio-staging.', '@other-project.')
 ].map(value=>({...evidence,verifierIdentity:value}))];
 for(const iamEvidence of invalid){
  assert.ok(blockers({...e,iamEvidence},p,w).includes('Scoped independent IAM review reference and timestamp'));
 }
});
