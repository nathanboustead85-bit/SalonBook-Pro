const test=require('node:test');
const assert=require('node:assert/strict');
const {inventory}=require('../security/phase78-evidence.cjs');
test('all fourteen gates remain open',()=>{const r=inventory();assert.equal(r.openGateCount,14);assert.ok(r.gates.every(g=>g.status==='missing-evidence'));assert.equal(r.productionAuthorized,false);});
test('self attestation cannot close a gate',()=>{assert.equal(inventory({independentSecurityReview:true}).gates[0].status,'missing-evidence');});
test('documented evidence still needs independent verification',()=>{const r=inventory({independentSecurityReview:{environment:'staging',reference:'report-1',reviewer:'reviewer',observedAt:'2026-11-30T10:00:00Z'}});assert.equal(r.gates[0].status,'awaiting-independent-verification');assert.equal(r.openGateCount,14);assert.equal(r.paidStagingAuthorized,false);});
test('production evidence and unknown gates rejected',()=>{assert.equal(inventory({independentSecurityReview:{environment:'production'}}).gates[0].status,'missing-evidence');assert.throws(()=>inventory({unknown:true}));});

test('restore and rollback documentation needs explicit evidence fields',()=>{
  const record={environment:'staging',reference:'fixture',reviewer:'reviewer',observedAt:'2026-11-30'};
  const computed=()=>{throw Error('Evidence accessors must not run')};
  for(const key of ['syntheticBackupRestore','deploymentRollback']){
    const status=records=>inventory(records).gates.find(g=>g.key===key).status;
    for(const field of Object.keys(record)){
      const inherited=Object.assign(Object.create(record),record);
      delete inherited[field];
      assert.equal(status({[key]:inherited}),'missing-evidence');
      const getter=Object.defineProperty({...record},field,{get:computed});
      assert.equal(status({[key]:getter}),'missing-evidence');
    }
    assert.equal(status({[key]:Object.assign([],record)}),'missing-evidence');
    assert.equal(status(Object.defineProperty({},key,{get:computed})),'missing-evidence');
    assert.equal(status({[key]:Object.assign(Object.create(null),record)}),'awaiting-independent-verification');
  }
});

test('review dates must identify a real calendar day before timezone conversion',()=>{
 const status=observedAt=>inventory({independentSecurityReview:{
   environment:'staging',reference:'fixture',reviewer:'reviewer',observedAt
 }}).gates[0].status;
 for(const value of ['0','2026-02-29','2026-04-31T12:00:00Z','2024-02-30T00:10:00+01:00',
   '2026-12-17T25:00:00Z','2026-13-01','2026-01-01T00:00:00+25:00']){
  assert.equal(status(value),'missing-evidence',value);
 }
 for(const value of ['2024-02-29','2026-04-30T12:00:00Z','2024-03-01T00:10:00.500+01:00',
   '2026-12-31T23:55:00-04:00']){
  assert.equal(status(value),'awaiting-independent-verification',value);
 }
});

const {reviewRollback}=require('../security/phase78-evidence.cjs');
const rehearsal={
 environment:'staging',projectId:'boustio-staging',syntheticOnly:true,
 reviewer:'independent reviewer',reference:'synthetic-report',
 targetWebsite:'web-1',targetBackend:'api-1',previousWebsite:'web-2',previousBackend:'api-2',
 observedWebsite:'web-1',observedBackend:'api-1',schemaCompatible:true,
 websiteHealthy:true,backendHealthy:true,completedAt:'2026-12-18T10:00:00Z',
 observedAt:'2026-12-18T11:01:00+01:00'
};
test('a matching rollback record permits only independent review',()=>{
 for(const record of [rehearsal,{...rehearsal,previousBackend:'api-1'}]){
  assert.deepEqual(reviewRollback(record),{
   status:'awaiting-independent-verification',failures:[],deploymentAuthorized:false
  });
 }
});
test('rollback review rejects a partial return, unchanged release or stale health observation',()=>{
 for(const [reason,patch] of [
  ['scope',{projectId:'other'}],['scope',{syntheticOnly:false}],
  ['release',{observedBackend:'api-2'}],['release',{observedWebsite:'web-2'}],
  ['release',{previousWebsite:'web-1',previousBackend:'api-1'}],
  ['release',{targetWebsite:' ',observedWebsite:' '}],
  ['health',{websiteHealthy:false}],['health',{backendHealthy:false}],
  ['health',{schemaCompatible:false}],['time',{completedAt:'2026-02-30T09:00Z'}],
  ['time',{observedAt:'2026-12-18T10:59:00+01:00'}],['time',{completedAt:'2026-12-18'}]
 ]){
  const result=reviewRollback({...rehearsal,...patch});
  assert.ok(result.failures.includes(reason),JSON.stringify(patch));
  assert.equal(result.deploymentAuthorized,false);
  assert.equal(result.status,'incomplete');
 }
});
test('rollback review never infers missing observations from prototypes or getters',()=>{
 for(const key of Object.keys(rehearsal)){
  const record=Object.assign(Object.create(rehearsal),rehearsal);
  delete record[key];
  assert.equal(reviewRollback(record).status,'incomplete',key);
  Object.defineProperty(record,key,{get(){throw Error('Unexpected getter')}});
  assert.equal(reviewRollback(record).status,'incomplete',key);
 }
 for(const input of [null,undefined,true,[],{}])assert.equal(reviewRollback(input).status,'incomplete');
});

test('rollback health must follow completion even within one millisecond',()=>{
 const completedAt='2026-12-18T10:00:00.123456Z';
 for(const [observedAt,early] of [
  ['2026-12-18T11:00:00.123455999+01:00',true],
  ['2026-12-18T10:00:00.123Z',true],
  ['2026-12-18T10:00:00.1234560Z',false],
  ['2026-12-18T09:00:00.123457-01:00',false],
  ['2026-12-18T10:00:01Z',false]
 ]){
  const result=reviewRollback({...rehearsal,completedAt,observedAt});
  assert.equal(result.failures.includes('time'),early,observedAt);
  assert.equal(result.deploymentAuthorized,false);
 }
});

test('a formatting-only difference cannot establish a rollback',()=>{
 for(const hidden of ['\n','\t','\u0000','\u200b','\u202e','\ufeff']){
  const changed='web'+hidden+'-1';
  for(const patch of [
   {previousWebsite:changed,previousBackend:'api-1'},
   {targetWebsite:changed,observedWebsite:changed},
   {previousBackend:'api'+hidden+'-2'},
   {targetBackend:'api'+hidden+'-1',observedBackend:'api'+hidden+'-1'}
  ]){
   const result=reviewRollback({...rehearsal,...patch});
   assert.ok(result.failures.includes('release'));
   assert.equal(result.status,'incomplete');
   assert.equal(result.deploymentAuthorized,false);
  }
 }
});

test('emergency stop needs every worker exit and a subsequent idle observation',()=>{
 const {reviewStop}=require('../security/phase78-evidence.cjs');
 const runId='synthetic-run';
 const exit=workerId=>({workerId,runId,state:'stopped',stoppedAt:'2026-12-18T11:00:01+01:00'});
 const record={environment:'staging',projectId:'boustio-staging',syntheticOnly:true,
  reviewer:'test-reviewer',reference:'fixture',runId,stopRequestedAt:'2026-12-18T10:00:00.000001Z',
  observedAt:'2026-12-18T10:00:02.000001Z',activeWorkers:0,inFlightRequests:0,
  workersAtStop:['one','two'],exits:[exit('two'),exit('one')]};
 const review=patch=>reviewStop({...record,...patch});
 assert.deepEqual(review({}),{status:'awaiting-independent-verification',failures:[],cloudAuthorized:false});
 const invalid=patch=>{
  const result=review(patch);
  assert.equal(result.status,'incomplete');
  assert.equal(result.cloudAuthorized,false);
 };
 for(const key of Object.keys(record))invalid({[key]:undefined});
 for(const patch of [{environment:'production'},{projectId:'other'},{syntheticOnly:false},
  {activeWorkers:1},{inFlightRequests:1},{activeWorkers:'0'},{workersAtStop:[],exits:[]},
  {workersAtStop:['one','one']},{exits:[exit('one')]},{exits:[exit('one'),exit('one')]},
  {exits:[exit('one'),exit('three')]},{observedAt:'2026-12-18T09:59:59Z'}])invalid(patch);
 for(const patch of [{state:'requested'},{state:'running'},{runId:'previous'},
  {stoppedAt:'2026-12-18T10:00:00Z'},{stoppedAt:'2026-12-18T10:00:02.000002Z'}]){
  invalid({exits:[exit('one'),{...exit('two'),...patch}]});
 }
 const getter={get(){throw Error('Computed evidence must not run')}};
 invalid({exits:[exit('one'),Object.defineProperty(exit('two'),'state',getter)]});
 invalid({exits:Object.defineProperty([...record.exits],0,getter)});
 invalid({workersAtStop:['one',,'two']});
 const sample={...record,exits:Array.from({length:1000},(_,i)=>exit('worker-'+i))};
 sample.workersAtStop=sample.exits.map(x=>x.workerId).reverse();
 assert.equal(reviewStop(sample).status,'awaiting-independent-verification');
 sample.exits[999]=sample.exits[0];
 invalid(sample);
});

test('IAM review excludes conflicting project labels and invisible evidence references',()=>{
 const record={environment:'staging',projectId:'boustio-staging',reviewer:'Cloud reviewer',
  reference:'IAM review 1',observedAt:'2026-12-20'};
 const status=input=>inventory({realStagingIAMReview:input}).supportingChecks
  .find(check=>check.key==='realStagingIAMReview').status;
 assert.equal(status(record),'awaiting-independent-verification');
 for(const patch of [{projectId:'other'},{projectId:null},{reviewer:'\u200b'},{reference:'\u2060'},
   {reference:'review\nother'},{reviewer:'\u202ereviewer'}]){
  assert.equal(status({...record,...patch}),'missing-evidence');
 }
 assert.equal(status(Object.defineProperty({...record},'projectId',{get(){throw Error('computed')}})),'missing-evidence');
});
