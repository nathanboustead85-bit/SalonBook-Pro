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

const {inspect,stagingEntry}=require('./staging-boundary.cjs');
const req={projectId:'boustio-staging',origin:'https://boustio-staging.web.app',method:'POST',contentType:'application/json',path:'/api/synthetic-booking',body:{slug:'kody-blends',service:'haircut',staff:'staff-1',date:'2027-01-04',start:'09:00',key:'fixture-1'}};
const session={projectId:req.projectId,uid:'fixture-user',verified:true,revoked:false,expiresAt:200};
test('staging boundary accepts only exact request contract',()=>{
 assert.equal(inspect(req,session,100),200);
 for(const patch of [{projectId:'salonbook-pro-ad5ff'},{origin:'http://boustio-staging.web.app'},{origin:'https://boustio-staging.web.app.evil.test'},{method:'GET'},{path:'/api/book'},{contentType:'text/plain'}])assert.equal(inspect({...req,...patch},session,100),400);
});
test('staging boundary rejects invalid session fixtures',()=>{
 for(const patch of [{verified:false},{revoked:true},{expiresAt:100},{projectId:'other'},{uid:''}])assert.equal(inspect(req,{...session,...patch},100),401);
 assert.equal(inspect(req,null,100),401);
});
test('business scope and customer identity cannot be supplied by body',()=>{
 const business={...req,path:'/api/business-booking',body:{...req.body,customer:'fixture-customer'}};
 assert.equal(inspect(business,{...session,business:'kody-blends'},100),200);
 assert.equal(inspect(business,{...session,business:'demo-boustio'},100),403);
 assert.equal(inspect(business,session,100),403);
 assert.equal(inspect({...req,body:{...req.body,owner:'spoof'}},session,100),400);
});
test('mutation contract rejects invalid dates, times and revisions',()=>{
 for(const patch of [{date:'2027-02-30'},{start:'09:01'},{key:'../bad'}])assert.equal(inspect({...req,body:{...req.body,...patch}},session,100),400);
 const manage={...req,path:'/api/synthetic-manage',body:{slug:'kody-blends',id:'synthetic-fixture',action:'cancel',revision:0}};
 assert.equal(inspect(manage,session,100),200);
 assert.equal(inspect({...manage,body:{...manage.body,revision:-1}},session,100),400);
});
test('staging runtime remains disabled even for valid fixtures',()=>{
 assert.equal(stagingEntry(req,session,100).status,503);
 assert.equal(stagingEntry(req,session,100).body.acceptingBookings,false);
});

const {evaluate,disabledEntry}=require('./staging-permissions.cjs');
const businessRequest={...req,path:'/api/business-booking',body:{...req.body,customer:'fixture-customer'}};
const businessSession={...session,business:'kody-blends'};
const membership={projectId:'boustio-staging',uid:session.uid,business:'kody-blends',active:true,role:'OWNER'};
test('server policy independently requires active matching membership',()=>{
 assert.equal(evaluate(businessRequest,businessSession,membership,100),200);
 for(const patch of [{active:false},{uid:'other'},{business:'demo-boustio'},{projectId:'salonbook-pro-ad5ff'},{role:'CUSTOMER'}])assert.equal(evaluate(businessRequest,businessSession,{...membership,...patch},100),403);
 assert.equal(evaluate(businessRequest,businessSession,null,100),403);
});
test('employee grants are action specific',()=>{
 const employee={...membership,role:'EMPLOYEE',grants:['CREATE']};
 assert.equal(evaluate(businessRequest,businessSession,employee,100),200);
 const cancel={...businessRequest,path:'/api/business-manage',body:{slug:'kody-blends',id:'synthetic-fixture',action:'cancel',revision:0}};
 const move={...cancel,body:{...cancel.body,action:'reschedule',date:'2027-01-04',start:'10:00'}};
 assert.equal(evaluate(cancel,businessSession,employee,100),403);
 assert.equal(evaluate(move,businessSession,employee,100),403);
 assert.equal(evaluate(cancel,businessSession,{...employee,grants:['CANCEL']},100),200);
 assert.equal(evaluate(move,businessSession,{...employee,grants:['AMEND']},100),200);
 assert.equal(evaluate(businessRequest,businessSession,{...employee,grants:['CREATE','*']},100),403);
});
test('request cannot override trusted membership or session',()=>{
 assert.equal(evaluate({...businessRequest,body:{...businessRequest.body,role:'OWNER'}},businessSession,membership,100),400);
 assert.equal(evaluate(businessRequest,{...businessSession,revoked:true},membership,100),401);
 assert.equal(evaluate(businessRequest,businessSession,membership,200),401);
 assert.equal(evaluate(businessRequest,{...businessSession,business:'demo-boustio'},membership,100),403);
 assert.equal(evaluate(req,session,membership,100),403);
});
test('server permission success cannot activate dispatch',()=>{
 assert.equal(disabledEntry(businessRequest,businessSession,membership,100).status,503);
 assert.equal(disabledEntry().body.acceptingBookings,false);
});

const data=require('./staging-data.cjs');
const snapshot=()=>({projectId:'boustio-staging',businesses:['kody-blends','demo-boustio'].map(slug=>({slug,synthetic:true,acceptingBookings:false})),memberships:[{business:'kody-blends',uid:'staff-1',role:'EMPLOYEE',active:true,grants:['CREATE'],synthetic:true}],customers:[{business:'kody-blends',uid:'customer-1',synthetic:true},{business:'demo-boustio',uid:'customer-2',synthetic:true}],appointments:[{business:'kody-blends',id:'synthetic-1',owner:'customer-1',staff:'staff-1',revision:0,status:'confirmed',synthetic:true}]});
test('synthetic staging data model validates isolated references',()=>assert.equal(data.validate(snapshot()),true));
test('reject production, real records and unexpected personal fields',()=>{
 for(const mutate of [s=>s.projectId='salonbook-pro-ad5ff',s=>s.customers[0].synthetic=false,s=>s.customers[0].email='fixture@example.test',s=>s.businesses[0].acceptingBookings=true]){
  const s=snapshot();mutate(s);assert.equal(data.validate(s),false);
 }
});
test('reject cross-business ownership and staff references',()=>{
 for(const mutate of [s=>s.appointments[0].owner='customer-2',s=>s.appointments[0].business='demo-boustio',s=>s.appointments[0].staff='missing']){
  const s=snapshot();mutate(s);assert.equal(data.validate(s),false);
 }
});
test('reject duplicate records and malformed membership grants',()=>{
 for(const key of ['businesses','memberships','customers','appointments']){const s=snapshot();s[key].push({...s[key][0]});assert.equal(data.validate(s),false);}
 const s=snapshot();s.memberships[0].grants=['*'];assert.equal(data.validate(s),false);
});
test('reject invalid appointment revisions and statuses',()=>{
 for(const patch of [{revision:-1},{revision:0.5},{status:'unknown'},{id:'real-1'}]){const s=snapshot();Object.assign(s.appointments[0],patch);assert.equal(data.validate(s),false);}
});
test('history projection is scoped and detached; database stays disabled',()=>{
 const s=snapshot();assert.equal(data.customerHistory(s,'kody-blends','customer-1').length,1);
 assert.deepEqual(data.customerHistory(s,'kody-blends','customer-2'),[]);
 assert.deepEqual(data.customerHistory(s,'demo-boustio','customer-1'),[]);
 const rows=data.customerHistory(s,'kody-blends','customer-1');rows[0].revision=99;assert.equal(s.appointments[0].revision,0);
 assert.throws(()=>data.disabledDatabase(),/not approved/);
});

 test('physical acceptance preparation does not activate staging',()=>{
 const c=require('../docs/shared-staging-environment.json');
 const p=require('./staging-integration-plan.cjs').plan();
 assert.equal(c.projectId,null);assert.equal(c.origin,null);assert.equal(c.approval,null);
 assert.equal(c.physicalConnectivity,'unverified');assert.equal(p.networkActivation,false);
 assert.equal(p.deployment,false);assert.equal(p.launchGates,'ALL_SEVEN_OPEN');
 assert.equal(validate(c,c.approval).ready,false);
 });

test('real staging cannot be redirected even by matching approval metadata',()=>{
 for(const origin of ['https://boustio-staging.firebaseapp.com','https://staging.example.test','https://boustio-staging.web.app.evil.test']){
  const c={...config,projectId:'boustio-staging',origin};
  assert.equal(validate(c,{...approval,projectId:c.projectId,origin}).ready,false);
 }
});
