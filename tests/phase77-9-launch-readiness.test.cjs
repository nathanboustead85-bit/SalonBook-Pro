const {test}=require('node:test');const a=require('node:assert/strict');const {buildLaunchReport}=require('../security/phase77-launch-readiness.cjs');const {required}=require('../security/phase77-final-audit.cjs');
const env={GCLOUD_PROJECT:'demo-boustio',FIRESTORE_EMULATOR_HOST:'127.0.0.1:8080',FIREBASE_AUTH_EMULATOR_HOST:'127.0.0.1:9099'};
const plan={environment:'isolated-staging',syntheticOnly:true,liveFeaturesEnabled:false,approved:true,projectId:'boustio-staging-rehearsal',approvedProjectIds:['boustio-staging-rehearsal'],budgetGBP:10,maxP95Ms:1000,maxErrorRate:.01,maxDurationSeconds:60,maxConcurrentUsers:1000};
test('all launch gates remain not-run without independently supplied evidence',()=>{const r=buildLaunchReport(plan,env);a.equal(r.remainingCount,required.length);a.equal(r.verifiedCount,0);a.equal(r.releaseApproved,false);a.equal(r.stagingCloudLoadApproved,false);a.deepEqual(r.blockers,required);});
test('individual evidence can be tracked without authorizing release',()=>{const r=buildLaunchReport(plan,env,{independentSecurityReview:{status:'verified',evidence:'independent-review-2026-11-30'}});a.equal(r.verifiedCount,1);a.equal(r.remainingCount,required.length-1);a.equal(r.releaseApproved,false);a.equal(r.deploymentAuthorized,false);});
test('self-declared verification of every gate never turns on live services',()=>{const r=buildLaunchReport(plan,env,Object.fromEntries(required.map(g=>[g,{status:'verified',evidence:'external-proof-required'}])));a.equal(r.remainingCount,0);a.equal(r.releaseApproved,false);a.equal(r.liveBookingsEnabled,false);a.equal(r.paymentsEnabled,false);a.equal(r.messagingEnabled,false);});
test('invalid evidence and unrecognized gates fail closed',()=>{a.throws(()=>buildLaunchReport(plan,env,{randomGate:{status:'verified',evidence:'x'}}));a.throws(()=>buildLaunchReport(plan,env,{independentSecurityReview:{status:'verified'}}));a.throws(()=>buildLaunchReport(plan,env,{independentSecurityReview:{status:'green',evidence:'x'}}));a.throws(()=>buildLaunchReport(plan,{...env,GCLOUD_PROJECT:'salonbook-pro-ad5ff'}));});

test('only explicit evidence can remove a readiness blocker',()=>{
 const {auditReadiness}=require('../security/phase77-final-audit.cjs');
 const gate=required[0];
 const record={status:'verified',evidence:'fixture-reference'};
 const inherited=Object.create({[gate]:record});
 a.deepEqual(buildLaunchReport(plan,env,inherited).blockers,required);
 a.deepEqual(auditReadiness(plan,env,Object.create({[gate]:true})).blockers,required);
 for(const value of [Object.create(record),Object.assign(Object.create(record),{status:'verified'})]){
  a.throws(()=>buildLaunchReport(plan,env,{[gate]:value}));
 }
 const computed=Object.defineProperty({},gate,{get(){throw Error('computed approval');}});
 a.deepEqual(buildLaunchReport(plan,env,computed).blockers,required);
 a.deepEqual(auditReadiness(plan,env,computed).blockers,required);
 const explicit=Object.assign(Object.create(null),{[gate]:record});
 const report=buildLaunchReport(plan,env,explicit);
 a.deepEqual(report.blockers,required.slice(1));
 a.equal(report.releaseApproved,false);
});

test('load rehearsals require explicit approval, limits and telemetry',()=>{
 const {validateLoadPlan,stopReason}=require('../security/load-readiness.cjs');
 const sample={estimatedCostGBP:0,p95Ms:750,errorRate:0,elapsedSeconds:10,
  concurrentUsers:1000,duplicateBookings:0,isolationFailures:0,quotaPressure:0};
 a.deepEqual(validateLoadPlan(plan),[100,500,1000]);
 a.equal(stopReason(sample,plan),null);
 // A rehearsal cannot continue on a stale approval, even with healthy metrics.
 for(const change of [{approved:false},{syntheticOnly:false},{liveFeaturesEnabled:true},
   {environment:'production'},{projectId:'other'},{approvedProjectIds:[]}]){
  const current={...plan};
  validateLoadPlan(current);
  Object.assign(current,change);
  a.equal(stopReason(sample,current),'invalid load plan');
 }
 const withdrawn={...plan,approvedProjectIds:[plan.projectId]};
 validateLoadPlan(withdrawn);
 withdrawn.approvedProjectIds.pop();
 a.equal(stopReason(sample,withdrawn),'invalid load plan');
 const ids=Array(1);
 Object.setPrototypeOf(ids,[plan.projectId]);
 a.throws(()=>validateLoadPlan({...plan,approvedProjectIds:ids}),/allowlisted/);
 for(const field of Object.keys(plan)){
  const inherited=Object.assign(Object.create(plan),plan);
  delete inherited[field];
  a.throws(()=>buildLaunchReport(inherited,env));
 }
 for(const field of Object.keys(sample)){
  const inherited=Object.assign(Object.create(sample),sample);
  delete inherited[field];
  a.equal(stopReason(inherited,plan),'missing or invalid telemetry');
 }
 for(const field of ['maxConcurrentUsers','budgetGBP','maxP95Ms','maxErrorRate','maxDurationSeconds']){
  a.equal(stopReason(sample,{...plan,[field]:NaN}),'invalid load limits');
 }
 a.equal(stopReason({...sample,concurrentUsers:1001},plan),'load limit');
 const inflated={...plan,maxConcurrentUsers:10000};
 a.equal(stopReason(sample,inflated),'invalid load limits');
 a.equal(stopReason({...sample,concurrentUsers:1001},inflated),'load limit');
 a.equal(stopReason({...sample,concurrentUsers:501},{...plan,maxConcurrentUsers:500}),'load limit');
 a.equal(stopReason({...sample,estimatedCostGBP:10},plan),'budget');
 a.equal(stopReason({...sample,quotaPressure:0.8},plan),'quota pressure');
 a.equal(stopReason({...sample,duplicateBookings:1},plan),'data integrity');
});

test('the 1000-user dataset requires explicit loopback settings for readiness',()=>{
 const {dataset,assertLocal}=require('../security/synthetic-dataset.cjs');
 for(const k of Object.keys(env)){
  const partial=Object.assign(Object.create(env),env);
  delete partial[k];
  a.throws(()=>buildLaunchReport(plan,partial),/Emulator only/);
  const computed=Object.defineProperty({...env},k,{get(){throw Error('computed configuration');}});
  a.throws(()=>assertLocal(computed),/Emulator only/);
 }
 assertLocal(Object.assign(Object.create(null),env));
 const rows=dataset(1000);
 a.equal(rows.length,1000);
 a.equal(new Set(rows.map(x=>x.id)).size,1000);
 a.equal(new Set(rows.map(x=>x.email)).size,1000);
 a.ok(rows.every(x=>x.synthetic===true&&x.email===x.id+'@example.test'));
 a.throws(()=>dataset(1001));
});

test('fractional user counts cannot pass a rehearsal stop check',()=>{
 const {stopReason}=require('../security/load-readiness.cjs');
 const sample={estimatedCostGBP:0.01,p95Ms:750.5,errorRate:0,elapsedSeconds:10.25,
  concurrentUsers:500,duplicateBookings:0,isolationFailures:0,quotaPressure:0.2};
 for(const concurrentUsers of [0,1,99,500,999,1000]){
  a.equal(stopReason({...sample,concurrentUsers},plan),null);
 }
 for(const concurrentUsers of [0.5,99.5,500.25,999.99]){
  a.equal(stopReason({...sample,concurrentUsers},plan),'missing or invalid telemetry');
 }
});

test('staging needs an explicit protected inventory and separately recorded project evidence',()=>{
 const {verifyStaging}=require('../security/staging-isolation.cjs');
 const good={credentialProjectId:plan.projectId,billingProjectId:plan.projectId,
  resourceProjectId:plan.projectId,syntheticDatasetVerified:true,leastPrivilegeVerified:true,
  productionAccessDenied:true,monitoringVerified:true,budgetAlertsVerified:true};
 const ids=['boustio-dev','boustio-production'];
 const computed=()=>{throw Error('Unexpected computed value')};
 for(const key of Object.keys(good)){
  const inherited=Object.assign(Object.create(good),good);
  delete inherited[key];
  const error=key.endsWith('ProjectId')?/Project mismatch/:/Missing evidence/;
  a.throws(()=>verifyStaging(plan,inherited,ids),error);
  a.throws(()=>verifyStaging(plan,Object.defineProperty({...good},key,{get:computed}),ids),error);
 }
 const sparse=new Array(2);
 sparse[1]=ids[1];
 for(const invalid of [sparse,[' '+plan.projectId],[plan.projectId+'\u200b'],
  Object.defineProperty([...ids],1,{get:computed})]){
  a.throws(()=>verifyStaging(plan,good,invalid),/inventory required/);
 }
 a.throws(()=>verifyStaging(plan,good,[...ids,plan.projectId]),/Protected project/);
 a.equal(verifyStaging(plan,good,ids).cloudExecutionAuthorized,false);
});

test('an invisible reference cannot count as verified release evidence',()=>{
 for(const evidence of ['\u200b','\u2060','one\nsecond','\u202eowner']){
  a.throws(()=>buildLaunchReport(plan,env,{realStagingIAMReview:{status:'verified',evidence}}),/missing evidence/);
 }
});
