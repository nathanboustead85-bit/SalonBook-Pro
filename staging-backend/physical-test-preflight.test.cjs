'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const {blockers}=require('./physical-test-preflight.cjs');
const env=require('../docs/shared-staging-environment.json');
const plan=require('./permission-plan.json');
const writer=require('./writer-permission-plan.json');
const e={...env,projectId:'boustio-staging',origin:'https://boustio-staging.web.app',authentication:'verified',databasePermissions:'verified',writerPermissions:'verified',approval:'synthetic-unit-test-only',deployment:true};
const p={...plan,activationApproved:true,deploymentEnabled:true};
const w={...writer,activationApproved:true,deploymentEnabled:true};
test('repository remains blocked',()=>assert.ok(blockers().length>0));
test('hypothetical complete evidence satisfies predicate',()=>assert.deepEqual(blockers(e,p,w),[]));
for(const key of ['authentication','databasePermissions','writerPermissions','approval','projectId','origin','deployment']){
 test('missing '+key+' blocks activation',()=>assert.ok(blockers({...e,[key]:null},p,w).length>0));
}
for(const key of ['activationApproved','deploymentEnabled']){
 test('reader '+key+' required',()=>assert.ok(blockers(e,{...p,[key]:false},w).length>0));
 test('writer '+key+' required',()=>assert.ok(blockers(e,p,{...w,[key]:false}).length>0));
}
for(const key of ['project','identity','databaseId','readerIdentityUnchanged']){
 test('invalid writer '+key+' blocks activation',()=>assert.ok(blockers(e,p,{...w,[key]:null}).length>0));
}
for(const key of ['liveBookings','payments','messaging','devMigration']){
 test('unsafe '+key+' blocks activation',()=>assert.ok(blockers({...e,[key]:true},p,w).length>0));
}

test('writer verification cannot be replaced by reader verification',()=>assert.ok(blockers({...e,writerPermissions:'unverified'},p,w).some(x=>x.includes('writer permissions'))));
