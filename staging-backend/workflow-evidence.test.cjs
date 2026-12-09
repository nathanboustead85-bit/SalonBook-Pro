'use strict';
const {test}=require('node:test'),a=require('node:assert/strict');
const {verifyWorkflowEvidence}=require('./workflow-evidence.cjs');
const release='a'.repeat(40),now=Date.parse('2026-12-09T18:00:00Z'),repo='nathanboustead85-bit/SalonBook-Pro';
function fixture(){
 const run={id:123,run_attempt:2,repository:{full_name:repo},head_repository:{full_name:repo},head_sha:release,head_branch:'boustio-release-integration',path:'.github/workflows/staging-backend-package.yml',event:'push',status:'completed',conclusion:'success',updated_at:new Date(now-1000).toISOString()};
 const jobs=Object.entries({verify:['Verify release-bound owner approval evidence','Verify disabled handler and approval boundary','Verify employee authorization and business isolation'],'sdk-emulator':['Run real Firestore SDK against demo project only','Verify customer booking transaction to Android calendar','Run real Android Firebase Auth SDK against local emulator']}).map(([name,steps])=>({name,run_id:123,run_attempt:2,head_sha:release,status:'completed',conclusion:'success',steps:steps.map(name=>({name,status:'completed',conclusion:'success'}))}));
 return {run,jobs};
}
test('matching trusted metadata fixture passes',()=>{const {run,jobs}=fixture();a.equal(verifyWorkflowEvidence(run,jobs,{release,now}),true);});
test('mismatched provenance or failed workflow blocks',()=>{for(const [key,value] of Object.entries({repository:{full_name:'other/repo'},head_repository:{full_name:'other/repo'},head_sha:'b'.repeat(40),head_branch:'main',path:'other.yml',event:'pull_request',status:'in_progress',conclusion:'failure',updated_at:new Date(now-86400001).toISOString()})){const {run,jobs}=fixture();run[key]=value;a.equal(verifyWorkflowEvidence(run,jobs,{release,now}),false,key);}});
test('missing, skipped, failed, duplicated or mismatched jobs and steps block',()=>{for(const mutate of [j=>j.pop(),j=>j[0].run_id=999,j=>j[0].run_attempt=1,j=>j[0].head_sha='b'.repeat(40),j=>j[0].steps.pop(),j=>j[0].steps[0].conclusion='skipped',j=>j[0].steps[0].conclusion='failure',j=>j[0].steps.push({...j[0].steps[0]})]){const {run,jobs}=fixture();mutate(jobs);a.equal(verifyWorkflowEvidence(run,jobs,{release,now}),false);}});
