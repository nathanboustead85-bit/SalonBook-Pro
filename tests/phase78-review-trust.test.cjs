'use strict';
// Offline configuration regression only. No tokens or external requests.
// This deliberately understands only the reviewed conjunction of string equalities.
const {test}=require('node:test');
const assert=require('node:assert/strict');
const {readFileSync}=require('node:fs');
const {createHash}=require('node:crypto');
const plan=require('../tools/reviewer_trust_plan.json');
const repo='nathanboustead85-bit/SalonBook-Pro';
const ref='refs/heads/boustio-release-integration';
const pin='0c9dcf4888cced0a644911a0312e2d44df6896a9';
const expected={
 repository_id:'1438383994',repository_owner_id:'346351662',repository:repo,
 ref,event_name:'push',environment:'boustio-staging',
 workflow_ref:repo+'/.github/workflows/staging-metadata-request.yml@'+ref,
 job_workflow_ref:repo+'/.github/workflows/staging-metadata-reader.yml@'+pin,
 job_workflow_sha:pin,runner_environment:'github-hosted'
};
function restrictions(source){
 const result=new Map();
 for(const clause of source.split(' && ')){
  const match=/^assertion\.([a-z_]+) == '([a-zA-Z0-9_./@-]+)'$/.exec(clause);
  assert.ok(match && !result.has(match[1]),'Unreviewed or duplicate comparison');
  result.set(match[1],match[2]);
 }
 assert.deepEqual(Object.fromEntries(result),expected);
 return result;
}
test('staging review trust requires every recorded condition independently',()=>{
 const rules=restrictions(plan.attributeCondition);
 const matches=values=>Array.from(rules).every(([k,v])=>Object.hasOwn(values,k)&&values[k]===v);
 assert.equal(matches(expected),true);
 for(const key of Object.keys(expected)){
  const missing={...expected};
  delete missing[key];
  assert.equal(matches(missing),false,key);
  assert.equal(matches({...expected,[key]:expected[key]+'-other'}),false,key);
 }
 const source=plan.attributeCondition,parts=source.split(' && ');
 for(const change of [source.replace(' && ',' || '),source+' && '+parts[0],
  parts.slice(1).join(' && '),source.replace(pin,'main')]){
  assert.throws(()=>restrictions(change),assert.AssertionError);
 }
});
test('staging review subject and protected workflow match the approved reader revision',()=>{
 const pool='projects/1035453677284/locations/global/workloadIdentityPools/boustio-review-v1';
 assert.equal(plan.pool,pool);
 assert.equal(plan.provider,'github-review');
 assert.equal(plan.issuer,'https://token.actions.githubusercontent.com');
 assert.equal(plan.serviceAccount,'boustio-review-reader@boustio-staging.iam.gserviceaccount.com');
 assert.deepEqual(plan.attributeMapping,{'google.subject':"assertion.repository_id + '-metadata-review'"});
 assert.deepEqual(plan.binding,{role:'roles/iam.workloadIdentityUser',members:[
  'principal://iam.googleapis.com/'+pool+'/subject/'+expected.repository_id+'-metadata-review']});
 // Changes require explicit review before updating these independent baselines.
 for(const [file,digest] of [
  ['reader','be914e86279bf373bc6a0a42326372f4b6170bc53dfd6659f6f78fe751ffb1e1'],
  ['request','e363163ac45d5976ea9bacff0c3e31c849524381cd8ca19f82470e2754ee5387']]){
  const bytes=readFileSync('.github/workflows/staging-metadata-'+file+'.yml');
  assert.equal(createHash('sha256').update(bytes).digest('hex'),digest,file);
  if(file==='request')assert.ok(bytes.toString().includes('uses: '+expected.job_workflow_ref));
 }
});
