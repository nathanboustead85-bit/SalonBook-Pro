'use strict';
const {test}=require('node:test'),a=require('node:assert/strict');
const {readWorkflowEvidence}=require('./workflow-evidence-reader.cjs');
const release='a'.repeat(40),now=Date.parse('2026-12-09T18:00:00Z'),repo='nathanboustead85-bit/SalonBook-Pro';
function fixture(){
 const run={id:123,run_attempt:2,repository:{full_name:repo},head_repository:{full_name:repo},head_sha:release,head_branch:'boustio-release-integration',path:'.github/workflows/staging-backend-package.yml',event:'push',status:'completed',conclusion:'success',updated_at:new Date(now-1000).toISOString()};
 const jobs=Object.entries({verify:['Verify release-bound owner approval evidence','Verify disabled handler and approval boundary','Verify employee authorization and business isolation'],'sdk-emulator':['Run real Firestore SDK against demo project only','Verify customer booking transaction to Android calendar','Run real Android Firebase Auth SDK against local emulator']}).map(([name,steps])=>({name,run_id:123,run_attempt:2,head_sha:release,status:'completed',conclusion:'success',steps:steps.map(name=>({name,status:'completed',conclusion:'success'}))}));
 return [run,{total_count:2,jobs},structuredClone(run)];
}
const opts={runId:123,release,token:'offline-fixture-token',clock:()=>now};
test('reader uses fixed authenticated GET endpoints and exact attempt',async()=>{
 const responses=fixture(),urls=[];
 const result=await readWorkflowEvidence({...opts,fetcher:async(url,o)=>{urls.push(url);a.equal(o.method,'GET');a.equal(o.redirect,'error');a.equal(o.headers.Authorization,'Bearer '+opts.token);return {status:200,json:async()=>responses.shift()};}});
 const base='https://api.github.com/repos/'+repo+'/actions/runs/123';
 a.deepEqual(urls,[base,base+'/attempts/2/jobs?per_page=100',base]);a.deepEqual(result,{runId:123,attempt:2,release,observedAt:new Date(now).toISOString()});
});
test('unauthorized, unavailable and network failures reject',async()=>{for(const status of [401,403,404,429,503])await a.rejects(readWorkflowEvidence({...opts,fetcher:async()=>({status})}),/Evidence unavailable/);await a.rejects(readWorkflowEvidence({...opts,fetcher:async()=>{throw Error('Offline');}}),/Offline/);});
test('changed attempt, unexpected jobs and mismatched release reject',async()=>{for(const mutate of [r=>r[2].run_attempt++,r=>r[1].total_count++,r=>r[2].head_sha='b'.repeat(40),r=>r[1].jobs[0].conclusion='failure']){const r=fixture();mutate(r);await a.rejects(readWorkflowEvidence({...opts,fetcher:async()=>({status:200,json:async()=>r.shift()})}));}});
test('invalid inputs never contact API',async()=>{for(const change of [{runId:0},{token:''},{release:'main'}])await a.rejects(readWorkflowEvidence({...opts,...change,fetcher:()=>a.fail('Unexpected request')}),/Invalid evidence request/);});
