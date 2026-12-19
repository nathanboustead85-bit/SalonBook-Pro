'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const {reviewRollback,reviewRollbackAgainstInventory}=require('../security/phase78-evidence.cjs');

const scope={environment:'staging',projectId:'boustio-staging',syntheticOnly:true};
const versions={previousWebsite:'web-7',previousBackend:'api-4',targetWebsite:'web-6',targetBackend:'api-4'};
const plan={...scope,...versions,reference:'fictional-inventory',recordedAt:'2026-12-01T10:00:00Z'};
const report={...scope,...versions,reference:'fictional-report',reviewer:'synthetic-observer',
 observedWebsite:'web-6',observedBackend:'api-4',websiteHealthy:true,backendHealthy:true,
 schemaCompatible:true,completedAt:'2026-12-01T10:02:00Z',observedAt:'2026-12-01T10:03:00Z'};

test('a matching rollback inventory permits review only, including an unchanged backend',()=>{
 const result=reviewRollbackAgainstInventory(report,plan);
 assert.deepEqual(result,{status:'awaiting-independent-verification',failures:[],deploymentAuthorized:false});
 assert.ok(Object.isFrozen(result)&&Object.isFrozen(result.failures));
});

test('consistent rollback observations cannot substitute different releases for the plan',()=>{
 for(const change of [
  {targetWebsite:'web-5',observedWebsite:'web-5'},
  {targetBackend:'api-3',observedBackend:'api-3'},
  {previousWebsite:'web-8'},{previousBackend:'api-5'}
 ]){
  const changed={...report,...change};
  assert.deepEqual(reviewRollback(changed).failures,[]);
  assert.deepEqual(reviewRollbackAgainstInventory(changed,plan).failures,['inventory']);
 }
});

test('rollback inventory must be separately recorded in scope by the time of completion',()=>{
 const computed={...plan,get targetWebsite(){throw Error('must not evaluate')}};
 for(const invalid of [null,undefined,Object.create(plan),computed,{...plan,reference:report.reference},
  {...plan,reference:' '},{...plan,environment:'other'},{...plan,projectId:'other'},
  {...plan,syntheticOnly:false},{...plan,recordedAt:'2026-12-01'},
  {...plan,recordedAt:'2026-12-01T11:02:00.000001+01:00'}]){
  const result=reviewRollbackAgainstInventory(report,invalid);
  assert.equal(result.status,'incomplete');
  assert.deepEqual(result.failures,['inventory']);
  assert.equal(result.deploymentAuthorized,false);
 }
});

test('release inventory cannot replace rollback health or timing evidence',()=>{
 for(const invalid of [null,{...report,backendHealthy:false},{...report,observedBackend:'api-2'},
  {...report,completedAt:'invalid'},{...report,observedAt:plan.recordedAt}]){
  const result=reviewRollbackAgainstInventory(invalid,plan);
  assert.equal(result.status,'incomplete');
  for(const failure of reviewRollback(invalid).failures)assert.ok(result.failures.includes(failure));
 }
});

test('rollback evidence from different runs cannot be combined even for identical releases',()=>{
 const observed={...report,runId:'demo-rollback'};
 const inventory={...plan,runId:observed.runId};
 assert.deepEqual(reviewRollbackAgainstInventory(observed,inventory).failures,[]);
 const computed={...inventory,get runId(){throw Error('Unexpected getter')}};
 for(const [left,right] of [[report,inventory],[observed,plan],[observed,computed],
  [observed,{...inventory,runId:'other-run'}],
  [Object.assign(Object.create({runId:observed.runId}),report),inventory]]){
  assert.deepEqual(reviewRollbackAgainstInventory(left,right),
   {status:'incomplete',failures:['inventory'],deploymentAuthorized:false});
 }
 for(const runId of [undefined,'',' ',42,'demo\u200b-rollback']){
  assert.deepEqual(reviewRollbackAgainstInventory({...report,runId},{...plan,runId}).failures,['inventory']);
 }
});

test('a rollback inventory recorded after the observed start cannot establish the intended targets',()=>{
 const observed={...report,startedAt:'2026-12-01T11:00:00.000001+01:00'};
 const at=value=>reviewRollbackAgainstInventory(observed,{...plan,recordedAt:value});
 assert.deepEqual(at('2026-12-01T10:00:00.000001Z').failures,[]);
 assert.deepEqual(at('2026-12-01T10:00:00.000002Z').failures,['inventory']);
 for(const startedAt of ['2026-12-01','2026-12-01T10:02:00.000001Z',undefined,null]){
  const result=reviewRollbackAgainstInventory({...report,startedAt},plan);
  assert.ok(result.failures.includes('time'));
  assert.equal(result.deploymentAuthorized,false);
 }
 const computed={...report,get startedAt(){throw Error('Unexpected getter')}};
 assert.ok(reviewRollbackAgainstInventory(computed,plan).failures.includes('time'));
});
