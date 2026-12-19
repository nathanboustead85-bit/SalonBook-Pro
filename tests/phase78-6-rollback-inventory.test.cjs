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
