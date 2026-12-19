'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const {reviewStop,reviewStopDeadline}=require('../security/phase78-evidence.cjs');

const record={
 environment:'staging',projectId:'boustio-staging',syntheticOnly:true,
 reference:'fictional-stop',reviewer:'synthetic-observer',runId:'demo',
 stopRequestedAt:'2026-10-01T23:59:59.123456Z',
 workersAtStop:['worker'],activeWorkers:0,inFlightRequests:0,
 exits:[{runId:'demo',workerId:'worker',state:'stopped',stoppedAt:'2026-10-01T23:59:59.900Z'}],
 observedAt:'2026-10-02T01:00:00.123456+01:00'
};

test('stop confirmation exactly at a supplied deadline stays pending independent verification',()=>{
 const result=reviewStopDeadline(record,1000);
 assert.deepEqual(result,{status:'awaiting-independent-verification',failures:[],cloudAuthorized:false});
 assert.ok(Object.isFrozen(result)&&Object.isFrozen(result.failures));
});
test('timely worker exits cannot establish timely confirmation of zero in-flight work',()=>{
 const late={...record,observedAt:'2026-10-02T00:00:00.123457Z'};
 assert.deepEqual(reviewStop(late).failures,[]);
 assert.deepEqual(reviewStopDeadline(late,1000).failures,['late-confirmation']);
 assert.equal(reviewStopDeadline(late,1000).status,'incomplete');
 assert.deepEqual(reviewStopDeadline(record,999).failures,['late-confirmation']);
});
test('a stop report cannot select its own confirmation limit',()=>{
 for(const limit of [undefined,0,-1,1.5,Infinity,'1000',Number.MAX_SAFE_INTEGER+1]){
  assert.deepEqual(reviewStopDeadline({...record,maxConfirmationMs:1000},limit).failures,['limit']);
 }
});
test('a short interval never removes existing stop evidence failures',()=>{
 for(const invalid of [null,{...record,exits:[]},{...record,inFlightRequests:1},
  {...record,observedAt:'invalid'},{...record,syntheticOnly:false}]){
  const result=reviewStopDeadline(invalid,1000);
  assert.equal(result.status,'incomplete');
  assert.deepEqual(result.failures,reviewStop(invalid).failures);
  assert.equal(result.cloudAuthorized,false);
 }
});
