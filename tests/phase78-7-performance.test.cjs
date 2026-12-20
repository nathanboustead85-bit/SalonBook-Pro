'use strict';
const {test}=require('node:test'),a=require('node:assert/strict'),{evaluate,evaluateRamp,evaluateRampWithStopDeadline}=require('../security/phase78-performance-evidence.cjs');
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

test('a stop flag cannot override contradictory worker records in a performance ramp',()=>{
 const runId='synthetic-500';
 const stopEvidence={runId,environment:'staging',projectId:fixture.projectId,syntheticOnly:true,
  reference:'test',reviewer:'fixture',stopRequestedAt:'2026-12-17T08:00Z',
  observedAt:'2026-12-17T08:02Z',activeWorkers:0,inFlightRequests:0,workersAtStop:['a'],
  exits:[{runId,workerId:'a',state:'stopped',stoppedAt:'2026-12-17T08:01Z'}]};
 const rows=ramp();
 rows[1]={...rows[1],runId,stopEvidence};
 a.equal(evaluateRamp(rows).passed,true);
 a.equal(evaluateRamp(rows).cloudAuthorized,false);
 const invalid=record=>{
  const result=evaluateRamp([rows[0],record,rows[2]]);
  a.deepEqual(result,{passed:false,verifiedUsers:[100],failures:['stop evidence'],cloudAuthorized:false});
 };
 for(const patch of [{runId:'other'},{runId:undefined},{stopEvidence:null},{stopEvidence:undefined},
  {stopEvidence:{...stopEvidence,inFlightRequests:1}},{stopEvidence:{...stopEvidence,exits:[]}}]){
  invalid({...rows[1],...patch});
 }
 for(const key of ['runId','stopEvidence']){
  invalid(Object.defineProperty({...rows[1]},key,{get(){throw Error('No computed fields')}}));
  const inherited=Object.assign(Object.create(rows[1]),rows[1]);
  delete inherited[key];
  invalid(inherited);
 }
});

test('reported live features or quota pressure cannot be hidden by a successful stage summary',()=>{
 const rows=ramp();
 rows[1]={...rows[1],liveFeaturesEnabled:false,quotaPressure:0.799};
 a.equal(evaluateRamp(rows).passed,true);
 const reject=(row,reason)=>{
  const stages=[rows[0],row,rows[2]];
  Object.defineProperty(stages,2,{get(){throw Error('Read beyond stop')}});
  a.deepEqual(evaluateRamp(stages),{passed:false,verifiedUsers:[100],failures:[reason],cloudAuthorized:false});
 };
 for(const [key,reason,values] of [
  ['liveFeaturesEnabled','scope',[true,null,'false',0,undefined]],
  ['quotaPressure','quota pressure',[0.8,1,-1,NaN,Infinity,'0',null,undefined]]
 ]){
  for(const value of values)reject({...rows[1],[key]:value},reason);
  const inherited=Object.assign(Object.create(rows[1]),rows[1]);
  delete inherited[key];
  reject(inherited,reason);
  reject(Object.defineProperty({...rows[1]},key,{get(){throw Error('Computed telemetry')}}),reason);
 }
});

test('attached cost and duration must stay below the reported stop limits',()=>{
 for(const [measurement,limit,reason] of [
  ['estimatedCostGBP','budgetGBP','budget'],['elapsedSeconds','maxDurationSeconds','duration']
 ]){
  const record={...fixture,[measurement]:0,[limit]:10};
  for(const value of [0,9.99])a.equal(evaluate({...record,[measurement]:value}).passed,true);
  const reject=row=>a.deepEqual(evaluate(row),{passed:false,failures:[reason],cloudAuthorized:false});
  for(const value of [10,11,-1,NaN,Infinity,'1',null,undefined])reject({...record,[measurement]:value});
  for(const value of [0,-1,NaN,Infinity,'10',null,undefined])reject({...record,[limit]:value});
  for(const key of [measurement,limit]){
   const partial={...record};
   delete partial[key];
   reject(partial);
   reject(Object.assign(Object.create(record),partial));
   reject(Object.defineProperty({...record},key,{get(){throw Error('Computed reading')}}));
  }
 }
});

test('a ramp cannot drop or raise reported limits to mask a stop',()=>{
 const stages=()=>ramp().map((stage,i)=>({...stage,estimatedCostGBP:i,budgetGBP:3,
  elapsedSeconds:i*10,maxDurationSeconds:30}));
 a.deepEqual(evaluateRamp(stages()),{passed:true,verifiedUsers:[100,500,1000],failures:[],cloudAuthorized:false});
 for(const [patch,reason] of [[{estimatedCostGBP:3},'budget'],[{elapsedSeconds:30},'duration'],
   [{budgetGBP:4},'limits'],[{maxDurationSeconds:31},'limits'],[null,'limits']]){
  const rows=stages();
  if(patch)Object.assign(rows[1],patch);
  else rows[1]=ramp()[1];
  Object.defineProperty(rows,2,{get(){throw Error('Read beyond stop')}});
  a.deepEqual(evaluateRamp(rows),{passed:false,verifiedUsers:[100],failures:[reason],cloudAuthorized:false});
 }
});

test('concurrent user evidence requires an observed peak within the plan cap',()=>{
 const measured=()=>ramp().map(row=>({...row,maxConcurrentUsers:1000,
  concurrencySamples:[0,row.concurrentUsers/2,row.concurrentUsers,0]}));
 a.deepEqual(evaluateRamp(measured()),{passed:true,verifiedUsers:[100,500,1000],failures:[],cloudAuthorized:false});
 const reject=patch=>{
  const rows=measured();
  Object.assign(rows[2],patch);
  a.deepEqual(evaluateRamp(rows),{passed:false,verifiedUsers:[100,500],failures:['coverage'],cloudAuthorized:false});
 };
 // Ten waves of 100 are not a peak of 1,000.
 for(const samples of [Array(10).fill(100),[999],[1000,1001],[1000,-1],[1000,0.5],
     [1000,'1000'],[1000,NaN],[],null,undefined,[1000,,0]])reject({concurrencySamples:samples});
 for(const value of [500,1100,'1000',null,undefined])reject({maxConcurrentUsers:value});
 const computed=[1000,0];
 Object.defineProperty(computed,1,{get(){throw Error('Computed sample')}});
 reject({concurrencySamples:computed});
 for(const key of ['maxConcurrentUsers','concurrencySamples']){
  const rows=measured();
  const inherited=Object.assign(Object.create(rows[2]),rows[2]);
  delete inherited[key];
  a.equal(evaluate(inherited).passed,false);
  a.equal(evaluate(Object.defineProperty(rows[2],key,{get(){throw Error('Computed field')}})).passed,false);
 }
});

test('measured ramps keep the same cap and sample coverage through every stage',()=>{
 const rows=ramp().map(row=>({...row,maxConcurrentUsers:1000,concurrencySamples:[row.concurrentUsers]}));
 for(const key of ['maxConcurrentUsers','concurrencySamples']){
  const second={...rows[1]};
  delete second[key];
  a.deepEqual(evaluateRamp([rows[0],second,rows[2]]),
    {passed:false,verifiedUsers:[100],failures:['limits'],cloudAuthorized:false});
 }
 a.deepEqual(evaluateRamp([{...rows[0],maxConcurrentUsers:500},rows[1],rows[2]]),
   {passed:false,verifiedUsers:[100],failures:['limits'],cloudAuthorized:false});
});

test('reported latency percentiles must agree with p95 and be finite recorded numbers',()=>{
 for(const patch of [{p50Ms:901},{p99Ms:899},{p50Ms:-1},{p99Ms:Infinity},
                     {p50Ms:null},{p99Ms:'900'},{p50Ms:NaN},{p99Ms:undefined}]){
  a.deepEqual(evaluate({...fixture,...patch}),{passed:false,failures:['latency'],cloudAuthorized:false});
 }
 for(const key of ['p50Ms','p99Ms']){
  const inherited=Object.assign(Object.create({[key]:900}),fixture);
  const computed=Object.defineProperty({...fixture},key,{get(){throw Error('Computed percentile')}});
  for(const record of [inherited,computed])a.equal(evaluate(record).passed,false);
 }
 for(const patch of [{p50Ms:0,p99Ms:1400},{p50Ms:900,p99Ms:900},{p99Ms:901}]){
  a.deepEqual(evaluate({...fixture,...patch}),{passed:true,failures:[],cloudAuthorized:false});
 }
});

test('latency reporting stays consistent across the measured ramp',()=>{
 const measured=()=>ramp().map(row=>({...row,p50Ms:200,p99Ms:1500}));
 a.equal(evaluateRamp(measured()).passed,true);
 for(const key of ['p50Ms','p99Ms']){
  const rows=measured();
  delete rows[1][key];
  a.deepEqual(evaluateRamp(rows),{passed:false,verifiedUsers:[100],failures:['limits'],cloudAuthorized:false});
 }
 const rows=measured();
 rows[1].p99Ms=100;
 a.deepEqual(evaluateRamp(rows),{passed:false,verifiedUsers:[100],failures:['latency'],cloudAuthorized:false});
});

function timedRamp(){
 return ramp().map(stage=>{
  const runId='demo-'+stage.concurrentUsers;
  return {...stage,runId,stopEvidence:{
   runId,environment:'staging',projectId:stage.projectId,syntheticOnly:true,
   reference:'synthetic',reviewer:'fixture',workersAtStop:['worker'],
   stopRequestedAt:'2026-12-17T08:00:00.123456Z',observedAt:'2026-12-17T08:00:01.123456Z',
   activeWorkers:0,inFlightRequests:0,
   exits:[{runId,workerId:'worker',state:'stopped',stoppedAt:'2026-12-17T08:00:01Z'}]
  }};
 });
}

test('one stop report cannot verify two different load stages',()=>{
 for(const review of [evaluateRamp,rows=>evaluateRampWithStopDeadline(rows,1000)]){
  for(const index of [2,1]){
   const rows=timedRamp();
   rows[index].runId=rows[0].runId;
   rows[index].stopEvidence=structuredClone(rows[0].stopEvidence);
   if(index===1)Object.defineProperty(rows,2,{get(){throw Error('Read beyond reused report')}});
   a.deepEqual(review(rows),{passed:false,verifiedUsers:index===1?[100]:[100,500],
    failures:['stop evidence'],cloudAuthorized:false});
  }
 }
});

test('timed ramp stops at the first late or missing confirmation without reading a higher stage',()=>{
 const rows=timedRamp();
 a.deepEqual(evaluateRampWithStopDeadline(rows,1000),
  {passed:true,verifiedUsers:[100,500,1000],failures:[],cloudAuthorized:false});
 const late={...rows[1],stopEvidence:{...rows[1].stopEvidence,
  observedAt:'2026-12-17T08:00:01.123457Z',maxConfirmationMs:60000}};
 a.equal(evaluateRamp([rows[0],late,rows[2]]).passed,true);
 for(const [middle,reason] of [[late,'late-confirmation'],[ramp()[1],'stop evidence'],
    [{...rows[1],runId:'other'},'stop evidence'],[{...rows[1],p95Ms:3755},'latency']]){
  const records=[rows[0],middle,rows[2]];
  Object.defineProperty(records,2,{get(){throw Error('Read beyond stop')}});
  a.deepEqual(evaluateRampWithStopDeadline(records,1000),
   {passed:false,verifiedUsers:[100],failures:[reason],cloudAuthorized:false});
 }
 for(const limit of [undefined,null,0,-1,1.5,Infinity,'1000']){
  a.deepEqual(evaluateRampWithStopDeadline(rows,limit),
   {passed:false,verifiedUsers:[],failures:['limit'],cloudAuthorized:false});
 }
});

test('a stop report cannot omit a worker from the separate inventory at the same instant',()=>{
 const rows=timedRamp();
 for(const row of rows){
  const report=row.stopEvidence;
  report.workersAtStop.push('second');
  report.exits.push({...report.exits[0],workerId:'second'});
  row.workerInventory={runId:row.runId,reference:'roster-'+row.runId,projectId:row.projectId,
   environment:'staging',syntheticOnly:true,stopRequestedAt:'2026-12-17T09:00:00.1234560+01:00',
   workersAtStop:['second','worker']};
 }
 for(const review of [evaluateRamp,records=>evaluateRampWithStopDeadline(records,1000)]){
  a.equal(review(rows).passed,true);
  const middle=rows[1],report=middle.stopEvidence,inventory=middle.workerInventory;
  const reject=row=>{
   const records=[rows[0],row,rows[2]];
   Object.defineProperty(records,2,{get(){throw Error('Read past missing worker')}});
   a.deepEqual(review(records),{passed:false,verifiedUsers:[100],failures:['worker inventory'],cloudAuthorized:false});
  };
  reject({...middle,stopEvidence:{...report,workersAtStop:['worker'],exits:[report.exits[0]]}});
  reject({...middle,stopEvidence:{...report,workersAtStop:['worker','third'],
   exits:[report.exits[0],{...report.exits[1],workerId:'third'}]}});
  for(const patch of [{runId:rows[0].runId},{projectId:'other'},{syntheticOnly:false},
    {environment:'other'},{reference:report.reference},{workersAtStop:['worker','worker']},
    {workersAtStop:['worker',,'second']},{stopRequestedAt:'2026-12-17T08:00:00.123457Z'}]){
   reject({...middle,workerInventory:{...inventory,...patch}});
  }
  const sparse=['second',,];
  const computed=Object.defineProperty(['second','worker'],1,{get(){throw Error('Computed worker')}});
  for(const workersAtStop of [sparse,computed]){
   reject({...middle,workerInventory:{...inventory,workersAtStop}});
  }
  reject(Object.defineProperty({...middle},'workerInventory',{get(){throw Error('Computed inventory')}}));
  const missing={...middle};
  delete missing.workerInventory;
  reject(missing);
 }
 a.equal(evaluate({...fixture,workerInventory:rows[1].workerInventory}).passed,false);
});

test('early headers cannot conceal a late or incomplete receipt distribution',()=>{
 const row={...fixture,timingEnd:'responseHeaders',p50Ms:600,p99Ms:1100};
 const fullReceipt={count:row.concurrentUsers,p50Ms:610,p95Ms:1000,p99Ms:1300};
 const record={...row,fullReceipt};
 a.deepEqual(evaluate(record),{passed:true,failures:[],cloudAuthorized:false});
 const reject=value=>a.deepEqual(evaluate(value),{passed:false,failures:['latency'],cloudAuthorized:false});
 reject(row);
 for(const patch of [{count:row.concurrentUsers-1},{count:Infinity},{p95Ms:1001},
  {p50Ms:599},{p95Ms:899},{p99Ms:1099},{p99Ms:NaN},{p50Ms:1001}]){
  reject({...record,fullReceipt:{...fullReceipt,...patch}});
 }
 for(const timingEnd of [null,'headers','',undefined,'fullReceipt'])reject({...record,timingEnd});
 reject({...row,fullReceipt:null});
 reject({...row,fullReceipt:Object.create(fullReceipt)});
 for(const [obj,key] of [[record,'timingEnd'],[record,'fullReceipt'],[fullReceipt,'count'],[fullReceipt,'p95Ms']]){
  const computed=Object.defineProperty({...obj},key,{get(){throw Error('computed metric')}});
  reject(obj===record?computed:{...record,fullReceipt:computed});
 }
 const completed={...record,...fullReceipt,timingEnd:'fullReceipt'};
 a.equal(evaluate(completed).passed,true);
 a.equal(evaluate({...row,timingEnd:'fullReceipt'}).passed,true);
});

test('a measured ramp stops at the first missing or over-limit receipt',()=>{
 const rows=ramp().map(row=>({...row,timingEnd:'responseHeaders',
  fullReceipt:{count:row.concurrentUsers,p50Ms:500,p95Ms:990,p99Ms:1250}}));
 a.equal(evaluateRamp(rows).passed,true);
 Object.defineProperty(rows,2,{get(){throw Error('Read past stop')}});
 rows[1].fullReceipt.p95Ms=1001;
 a.deepEqual(evaluateRamp(rows),{passed:false,verifiedUsers:[100],failures:['latency'],cloudAuthorized:false});
 delete rows[1].fullReceipt;
 a.equal(evaluateRamp(rows).passed,false);
 rows[1]={...fixture,concurrentUsers:500};
 a.deepEqual(evaluateRamp(rows),{passed:false,verifiedUsers:[100],failures:['limits'],cloudAuthorized:false});
});
