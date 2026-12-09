'use strict';
const {test}=require('node:test'),a=require('node:assert/strict');
const {assessWorkflowBoundOwnerEvidence}=require('./owner-evidence-composition.cjs');
const {checks,identities,scope,digest}=require('./owner-approval-evidence.cjs');
const release='a'.repeat(40),now=Date.parse('2026-12-09T18:00:00Z'),observedAt=new Date(now-1000).toISOString(),repo='nathanboustead85-bit/SalonBook-Pro';
function fixture(){
 const e={release,scope,projectId:'boustio-staging',databaseId:'boustio-synthetic',identities:[...identities],observedAt,checks:Object.fromEntries(checks.map(k=>[k,{status:'verified',release,reference:'fixture:'+k,observedAt}]))};
 e.checks.automatedRegression.reference='https://github.com/'+repo+'/actions/runs/123/attempts/2';
 const approval={owner:'fixture-owner',reference:'fixture-approval',decision:'approve-synthetic-only',release,scope,evidenceDigest:digest(e),approvedAt:new Date(now).toISOString()};
 const run={id:123,run_attempt:2,repository:{full_name:repo},head_repository:{full_name:repo},head_sha:release,head_branch:'boustio-release-integration',path:'.github/workflows/staging-backend-package.yml',event:'push',status:'completed',conclusion:'success',updated_at:observedAt};
 const jobs=Object.entries({verify:['Verify release-bound owner approval evidence','Verify disabled handler and approval boundary','Verify employee authorization and business isolation'],'sdk-emulator':['Run real Firestore SDK against demo project only','Verify customer booking transaction to Android calendar','Run real Android Firebase Auth SDK against local emulator']}).map(([name,steps])=>({name,run_id:123,run_attempt:2,head_sha:release,status:'completed',conclusion:'success',steps:steps.map(name=>({name,status:'completed',conclusion:'success'}))}));
 const responses=[run,{total_count:2,jobs},structuredClone(run)];
 return {e,approval,opts:{release,runId:123,token:'fixture',clock:()=>now,fetcher:async()=>({status:200,json:async()=>responses.shift()})}};
}
test('matching workflow still blocks activation pending other evidence',async()=>{const {e,approval,opts}=fixture();a.deepEqual(await assessWorkflowBoundOwnerEvidence(e,approval,opts),['Other technical evidence and owner identity authentication outstanding']);});
test('fabricated workflow reference rejected even with matching digest',async()=>{const {e,approval,opts}=fixture();e.checks.automatedRegression.reference+='9';approval.evidenceDigest=digest(e);a.deepEqual(await assessWorkflowBoundOwnerEvidence(e,approval,opts),['Authenticated workflow reference mismatch']);});
test('invalid structure never contacts API',async()=>{const {e,approval,opts}=fixture();delete e.checks.gateway;opts.fetcher=()=>a.fail('Unexpected request');a.ok((await assessWorkflowBoundOwnerEvidence(e,approval,opts)).length);});
test('unavailable API blocks approval',async()=>{const {e,approval,opts}=fixture();opts.fetcher=async()=>({status:403});a.deepEqual(await assessWorkflowBoundOwnerEvidence(e,approval,opts),['Authenticated workflow evidence unavailable or rejected']);});
