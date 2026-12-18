'use strict';
const {test}=require('node:test'),a=require('node:assert/strict'),{evaluate,evaluateRamp}=require('../security/phase78-performance-evidence.cjs');
const fixture={environment:'isolated-staging',projectId:'boustio-staging',syntheticOnly:true,independentApproval:true,billingApproved:true,stopVerified:true,p95Ms:900,maxP95Ms:1000,errorRate:.001,maxErrorRate:.01,duplicateBookings:0,isolationFailures:0,concurrentUsers:500,recoveryVerified:true};
test('synthetic evidence never authorizes cloud execution',()=>a.deepEqual(evaluate(fixture),{passed:true,failures:[],cloudAuthorized:false}));
for(const patch of [{p95Ms:3755},{p95Ms:NaN},{duplicateBookings:1},{isolationFailures:1},{projectId:'salonbook-pro-ad5ff'},{billingApproved:false},{stopVerified:false},{recoveryVerified:false},{errorRate:.02},{concurrentUsers:2000}])test('reject '+JSON.stringify(patch),()=>a.equal(evaluate({...fixture,...patch}).passed,false));

test('every required field must be supplied directly without computing values',()=>{
 const reject=record=>{
  const report=evaluate(record);
  a.equal(report.passed,false);
  a.equal(report.cloudAuthorized,false);
 };
 for(const field of Object.keys(fixture)){
  const inherited=Object.assign(Object.create(fixture),fixture);
  delete inherited[field];
  reject(inherited);
  reject(Object.defineProperty({...fixture},field,{get(){throw Error('Unexpected evidence getter')}}));
 }
 reject(Object.assign([],fixture));
 a.equal(evaluate(Object.assign(Object.create(null),fixture)).passed,true);
});

const ramp=()=>[100,500,1000].map(concurrentUsers=>({...fixture,concurrentUsers}));
test('a single acceptable stage cannot establish coverage of the full ramp',()=>{
 const rows=ramp();
 for(const stage of rows)a.equal(evaluate(stage).passed,true);
 for(const partial of [null,{},[],[rows[2]],rows.slice(0,2),[...rows,rows[2]],
                       [rows[0],rows[0],rows[2]],[rows[1],rows[0],rows[2]]]){
  const report=evaluateRamp(partial);
  a.equal(report.passed,false);
  a.equal(report.cloudAuthorized,false);
 }
 a.deepEqual(evaluateRamp(rows),{passed:true,verifiedUsers:[100,500,1000],failures:[],cloudAuthorized:false});
});
test('a failed intermediate stage stops the report before later evidence',()=>{
 for(const [change,reason] of [[{errorRate:.2},'errors'],[{p95Ms:1200},'latency'],
     [{isolationFailures:1},'integrity'],[{recoveryVerified:false},'coverage'],
     [{billingApproved:false},'approval'],[{maxP95Ms:2000},'limits'],[{maxErrorRate:.1},'limits']]){
  const rows=ramp();
  Object.assign(rows[1],change);
  Object.defineProperty(rows,2,{get(){throw Error('Read beyond failed stage')}});
  const report=evaluateRamp(rows);
  a.deepEqual(report.verifiedUsers,[100]);
  a.equal(report.passed,false);
  a.equal(report.cloudAuthorized,false);
  a.ok(report.failures.includes(reason));
 }
});
test('each stage needs a direct recorded value',()=>{
 const rows=ramp();
 delete rows[1];
 a.equal(evaluateRamp(rows).passed,false);
 Object.setPrototypeOf(rows,ramp());
 a.equal(evaluateRamp(rows).passed,false);
 Object.defineProperty(rows,1,{get(){throw Error('Computed stage')}});
 a.equal(evaluateRamp(rows).passed,false);
});

test('malformed measurements stop the ramp without coercion or loss of earlier results',()=>{
 for(const field of ['p95Ms','maxP95Ms','errorRate','maxErrorRate']){
  for(const value of [{toString:null},'0',null,[],{valueOf(){throw Error('Computed measurement')}}]){
   const rows=ramp();
   rows[1][field]=value;
   const report=evaluateRamp(rows);
   a.equal(report.passed,false);
   a.equal(report.cloudAuthorized,false);
   a.ok(report.failures.includes(field));
   a.deepEqual(report.verifiedUsers,[100]);
  }
 }
});
