const {test}=require('node:test');
const assert=require('node:assert/strict');
const {validate,sessionAllowed}=require('./staging-readiness.cjs');
const config={environment:'staging',projectId:'boustio-staging-fixture',origin:'https://staging.example.test',liveBookings:false,payments:false,messaging:false,deployment:false,devMigration:false};
const approval={projectId:config.projectId,origin:config.origin,environmentIsolation:true,sessionExpiry:true,sessionRevocation:true,tenantIsolation:true,atomicConflicts:true,offlineRecovery:true,customerHistory:true};
test('synthetic approved fixture passes only configuration checks',()=>assert.equal(validate(config,approval).ready,true));
test('missing approval fails',()=>assert.equal(validate(config,null).ready,false));
test('reject production and mismatched projects',()=>{for(const projectId of ['boustio-production','boustio-staging-other'])assert.equal(validate({...config,projectId},approval).ready,false)});
test('reject insecure or altered endpoint',()=>{for(const origin of ['http://staging.example.test','https://staging.example.test.evil.test','https://user@staging.example.test','https://staging.example.test/path','https://staging.example.test?x=1','https://staging.example.test:8443'])assert.equal(validate({...config,origin},approval).ready,false)});
test('all live features and migration remain disabled',()=>{for(const k of ['liveBookings','payments','messaging','deployment','devMigration'])assert.equal(validate({...config,[k]:true},approval).ready,false)});
test('each evidence gate is required',()=>{for(const k of ['environmentIsolation','sessionExpiry','sessionRevocation','tenantIsolation','atomicConflicts','offlineRecovery','customerHistory'])assert.equal(validate(config,{...approval,[k]:false}).ready,false)});
test('session must be verified, current, not revoked and scoped',()=>{const s={business:'kody-blends',verified:true,revoked:false,expiresAt:200};assert.equal(sessionAllowed(s,'kody-blends',100),true);assert.equal(sessionAllowed(s,'demo-boustio',100),false);assert.equal(sessionAllowed(s,'kody-blends',200),false);assert.equal(sessionAllowed({...s,revoked:true},'kody-blends',100),false);assert.equal(sessionAllowed({...s,verified:false},'kody-blends',100),false)});

test('existing staging project recognized without granting approval',()=>{
 const c={...config,projectId:'boustio-staging',origin:'https://boustio-staging.web.app'};
 assert.equal(validate(c,null).ready,false);
 assert.equal(validate(c,{...approval,projectId:c.projectId,origin:c.origin}).ready,true);
 assert.equal(validate({...c,projectId:'salonbook-pro-ad5ff'},{...approval,projectId:'salonbook-pro-ad5ff',origin:c.origin}).ready,false);
});
test('staging integration plan is inert and preserves all gates',()=>{
 const p=require('./staging-integration-plan.cjs').plan();
 assert.equal(p.projectId,'boustio-staging');
 assert.equal(p.approvedOrigin,null);
 assert.equal(p.backend.enabled,false);
 assert.equal(p.backend.syntheticOnly,true);
 assert.equal(p.backend.requireVerifiedSession,true);
 assert.equal(p.backend.requireBusinessScope,true);
 assert.equal(p.backend.denyDirectClientDatabaseAccess,true);
 assert.equal(p.hosting.provisioned,false);
 assert.equal(p.launchGates,'ALL_SEVEN_OPEN');
 for(const k of ['billingUpgrade','deployment','networkActivation','liveBookings','payments','messaging','devMigration'])assert.equal(p[k],false);
 assert.equal(validate(p,null).ready,false);
});
