'use strict';
const test=require('node:test'),a=require('node:assert/strict');
const {plan,retire,database,roots}=require('./fixture.cjs');
const {createSyntheticBooking}=require('../../staging-backend/synthetic-booking.cjs');
const session='abc123abc123',date='2027-02-01';
const baseline={database,roots,session,complete:true,frozen:true,documents:[],descendants:[]};
test('reject existing or uncertain trees, default database, wrong session and invalid date',()=>{
 for(const change of [{documents:[roots[0]]},{descendants:['orphan']},{frozen:false},{complete:false},
  {database:'(default)'},{roots:[]},{session:'other'}])
  a.throws(()=>plan(session,date,true,{...baseline,...change}));
 a.throws(()=>plan(session,'2027-02-29',true,baseline));
 const ro=plan(session,date,false,baseline);
 a.equal(ro.booking,undefined);a.equal(ro.creates[1].data.syntheticBookingTest,false);
});
test('real staging writer in memory produces exactly ten approved records across replay and conflict',async()=>{
 const p=plan(session,date,true,baseline);
 const rows={};
 for(const c of p.creates){a.equal(c.exists,false);rows[c.path]=c.data;}
 function collection(name){return {doc:id=>({path:name+'/'+id,collection:k=>collection(name+'/'+id+'/'+k)})};}
 const db={projectId:'boustio-staging',databaseId:'boustio-synthetic',collection,
  runTransaction:fn=>fn({get:async r=>({exists:Object.hasOwn(rows,r.path),data:()=>rows[r.path]}),
   create(r,data){a.ok(!Object.hasOwn(rows,r.path));rows[r.path]=data;}})};
 const writer=createSyntheticBooking({db,clock:()=>1,environment:{GCLOUD_PROJECT:db.projectId},
  verify:async()=>({projectId:db.projectId,uid:rows[roots[0]].owner,verified:true,revoked:false,
   emailVerified:true,provider:'password',expiresAt:100})});
 const post=body=>writer({body,method:'POST',url:'/api/synthetic-booking',origin:'https://boustio-staging.web.app'});
 for(let i=0;i<2;i++)a.equal((await post(p.booking)).body.appointmentId,p.id);
 a.equal((await post({...p.booking,requestId:p.booking.requestId+'-conflict'})).status,409);
 a.deepEqual(rows,p.expected);
 const stamp='2027-01-01T00:00:00.123456Z';
 const receipts={database,session,complete:true,cleanupApproved:true,records:{}};
 const live={database,session,complete:true,frozen:true,drained:true,records:{},
  stopRequestedAt:'2027-01-01T00:00:01Z',zeroObservedAt:'2027-01-01T00:00:31Z',
  activeWorkers:0,inFlightRequests:0,pendingWrites:0,retriesAfterStop:0};
 for(const [path,data] of Object.entries(rows)){
  receipts.records[path]={created:true,updateTime:stamp};
  live.records[path]={createTime:stamp,updateTime:stamp,data};
 }
 const cleanup=()=>retire(session,date,true,baseline,receipts,live);
 const deletes=cleanup();a.equal(deletes.length,10);
 a.ok(deletes.every(d=>d.delete.startsWith(database+'/documents/')&&d.currentDocument.updateTime===stamp));
 live.records.extra={};a.throws(cleanup);delete live.records.extra;
 live.records[roots[0]].data.completed=false;a.throws(cleanup);live.records[roots[0]].data.completed=true;
 live.records[roots[0]].updateTime='2027-01-02T00:00:00Z';a.throws(cleanup);
});
test('real calendar boundary accepts planned empty fixture and denies other sessions before storage',async()=>{
 const {createRuntimeCalendar}=require('../../staging-backend/runtime-calendar.cjs');
 const {verify}=require('./job/caller.cjs');
 const p=plan(session,date,false,baseline),projectId='boustio-staging',app={options:{projectId}};
 const uid=p.expected[roots[0]].owner;
 let reads=0,checks=0;
 const db={projectId,databaseId:'boustio-synthetic',
  collection:name=>({doc:id=>({path:name+'/'+id,collection:key=>({limit:n=>({key,n})})})}),
  async runTransaction(fn,options){
   a.equal(options.readOnly,true);reads++;
   return fn({get:async ref=>ref.path?{data:()=>p.expected[ref.path]}:{size:0,docs:[]}});
  }};
 const auth={app,async verifyIdToken(token,checkRevoked){
  a.equal(checkRevoked,true);checks++;
  if(['revoked.x.x','disabled.x.x'].includes(token))throw Error('Rejected by synthetic adapter');
  const sub=token==='foreign.x.x'?'other':uid;
  return {aud:projectId,iss:'https://securetoken.google.com/'+projectId,uid:sub,sub,
   email:'owner-test@example.com',email_verified:true,firebase:{sign_in_provider:'password'},
   exp:token==='expired.x.x'?10:100,iat:1};
 }};
 const read=createRuntimeCalendar({app,auth,db,clock:()=>10,environment:{GCLOUD_PROJECT:projectId}});
 const ctx={session,execution:'s1-'+session+'-test',write:false};
 const fixture={session,valid:'valid.x.x',foreign:'foreign.x.x',expired:'expired.x.x',disabled:'disabled.x.x',revoked:'revoked.x.x'};
 const count=await verify(ctx,{clock:()=>1001,report:()=>{},identity:async()=> 'test.only.platform',
  lease:async()=>({...ctx,project:projectId,database:db.databaseId,state:'running',start:1,end:900001,at:1000,ownerAtMs:1000,observedMs:1000}),
  send:async(url,opts)=>{
   const result=await read({method:opts.method,originalUrl:url.slice(url.indexOf('/api/')),
    headers:{origin:opts.headers.Origin,authorization:opts.headers.Authorization}});
   return Response.json(result.body,{status:result.status});
  }},fixture);
 a.equal(count,6);a.equal(reads,1);a.equal(checks,6);
});

test('submitted transaction must drain before clearance, with no late or split commit',()=>{
 const p=plan(session,date,true,baseline);
 const stamp='2027-01-01T00:00:00.123456Z';
 const stop='2027-01-01T00:00:00.123457Z';
 const receipts={database,session,complete:true,cleanupApproved:true,records:{}};
 const live={database,session,complete:true,frozen:true,drained:true,records:{},
  stopRequestedAt:stop,zeroObservedAt:'2027-01-01T00:00:30.123457Z',
  activeWorkers:0,inFlightRequests:0,pendingWrites:0,retriesAfterStop:0};
 const set=(path,t)=>{
  receipts.records[path]={created:true,updateTime:t};
  live.records[path]={createTime:t,updateTime:t,data:p.expected[path]};
 };
 for(const path of Object.keys(p.expected))set(path,stamp);
 const review=patch=>retire(session,date,true,baseline,receipts,{...live,...patch});
 a.equal(review({}).length,10);
 for(const patch of [{pendingWrites:1},{pendingWrites:undefined},{inFlightRequests:1},
  {activeWorkers:1},{retriesAfterStop:1},{stopRequestedAt:stamp},
  {zeroObservedAt:'2027-01-01T00:00:30.123458Z'}])a.throws(()=>review(patch));
 const path=Object.keys(p.expected).find(k=>k.includes('/appointments/'));
 set(path,'2027-01-01T00:00:00.123455Z');
 a.throws(()=>review({}));
 for(const k of Object.keys(p.expected).filter(k=>!p.creates.some(x=>x.path===k)))
  set(k,'2027-01-01T00:00:00.123458Z');
 a.throws(()=>review({}));
});
