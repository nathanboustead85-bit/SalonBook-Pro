'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const {reviewRecoveryObjectives:review}=require('../security/phase78-evidence.cjs');

const scope={environment:'staging',projectId:'boustio-staging',syntheticOnly:true,runId:'fictional-1'};
const plan={...scope,reference:'exercise-plan',recordedAt:'2026-12-01T09:00Z',
 maxRecoveryMs:60000,maxDataLossMs:5000};
const report={...scope,reference:'exercise-report',reviewer:'fictional-observer',
 recoveryPointAt:'2026-12-01T10:59:55.000100+01:00',interruptedAt:'2026-12-01T10:00:00.0001Z',
 observedAt:'2026-12-01T10:01:00.000100Z',exportMatched:true,serviceHealthy:true};

test('recovery objectives accept equality across offsets without approving any action',()=>{
 const result=review(report,plan);
 assert.deepEqual(result,{status:'awaiting-independent-verification',failures:[],
  restoreAuthorized:false,deploymentAuthorized:false});
 assert.ok(Object.isFrozen(result)&&Object.isFrozen(result.failures));
});

test('late health and stale recovery point are independent, even within one millisecond',()=>{
 const late={observedAt:'2026-12-01T10:01:00.000101Z'};
 const stale={recoveryPointAt:'2026-12-01T09:59:55.000099Z'};
 assert.deepEqual(review({...report,...late},plan).failures,['recovery-time']);
 assert.deepEqual(review({...report,...stale},plan).failures,['recovery-point']);
 assert.deepEqual(review({...report,...late,...stale},plan).failures,['recovery-time','recovery-point']);
 const zero={...plan,maxDataLossMs:0};
 assert.equal(review({...report,recoveryPointAt:report.interruptedAt},zero).failures.length,0);
 assert.deepEqual(review(report,zero).failures,['recovery-point']);
});

test('recovery objectives require a distinct advance plan for the same synthetic exercise',()=>{
 for(const change of [{runId:'other'},{reference:report.reference},{recordedAt:report.interruptedAt},
  {environment:'production'},{projectId:'other'},{syntheticOnly:false},{maxRecoveryMs:undefined},
  {maxRecoveryMs:1.5},{maxDataLossMs:-1},{maxDataLossMs:undefined},{maxRecoveryMs:Infinity}]){
  assert.equal(review({...report,maxRecoveryMs:999999,maxDataLossMs:999999},{...plan,...change}).status,'incomplete');
 }
 assert.equal(review(report,null).status,'incomplete');
 assert.equal(review(report,Object.create(plan)).status,'incomplete');
});

test('invalid chronology, incomplete health and missing reconciliation cannot pass on time alone',()=>{
 for(const change of [{observedAt:'2026-12-01T09:59:59Z'},{interruptedAt:'2026-12-01'},
  {recoveryPointAt:'2026-12-01T10:00:01Z'},{observedAt:'2026-12-01T10:01:00'},
  {reviewer:''},{serviceHealthy:false},{exportMatched:false},{syntheticOnly:false},{runId:''}]){
  assert.equal(review({...report,...change},plan).status,'incomplete');
 }
 const computed=Object.defineProperty({...report},'serviceHealthy',{get(){throw Error('unexpected getter');}});
 assert.equal(review(computed,plan).status,'incomplete');
 assert.equal(review(null,plan).status,'incomplete');
});

test('recovery evidence requires a visible run ID even when plan and report agree',()=>{
 for(const runId of ['\u200B','demo\u200Brun','demo\nrun','demo run',' demo','demo\u0000']){
  const result=review({...report,runId},{...plan,runId});
  assert.equal(result.status,'incomplete');
  assert.deepEqual(result.failures,['scope']);
  assert.equal(result.restoreAuthorized,false);
  assert.equal(result.deploymentAuthorized,false);
 }
});

test('recovery evidence requires visible plan and reviewer details',()=>{
 for(const invisible of ['\u200b','\u2060','\u202e']){
  assert.equal(review({...report,reviewer:invisible},plan).status,'incomplete');
  assert.equal(review(report,{...plan,reference:invisible}).status,'incomplete');
 }
});
