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
