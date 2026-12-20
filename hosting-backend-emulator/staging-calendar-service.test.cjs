const {test}=require('node:test'),assert=require('node:assert/strict'),{createHash}=require('node:crypto');
const {readCalendar,entry}=require('./staging-calendar-service.cjs');
const request={projectId:'boustio-staging',origin:'https://boustio-staging.web.app',method:'GET',path:'/api/business-setup?calendar=1'};
const slug='test-'+createHash('sha256').update('owner').digest('hex').slice(0,32);
function fixture(){
 let reads=0,checks=0;
 const claims={aud:'boustio-staging',iss:'https://securetoken.google.com/boustio-staging',uid:'owner',sub:'owner',exp:200,iat:50,email_verified:true,firebase:{sign_in_provider:'password'}};
 const row={id:'synthetic-1',slug,synthetic:true,date:'2027-01-04',start:'09:00',end:'09:30',service:'Haircut',staff:'Test professional',status:'confirmed',revision:0};
 const snapshot={setup:{owner:'owner',completed:true},catalogue:{syntheticOwner:'owner',business:{slug,acceptingBookings:false}},rows:[row]};
 const deps={clock:()=>100,auth:{app:{options:{projectId:'boustio-staging'}},async verifyIdToken(t,r){assert.equal(r,true);checks++;return claims;}},store:{projectId:'boustio-staging',async readOwnerSnapshot(uid,s,limit){reads++;assert.equal(uid,'owner');assert.equal(s,slug);assert.equal(limit,501);return snapshot;}}};
 return {deps,snapshot,reads:()=>reads,checks:()=>checks};
}
const run=(f,r=request,b='Bearer abc.def.ghi')=>readCalendar(r,b,f.deps);
test('authenticated owner snapshot and lifecycle',async()=>{const f=fixture();assert.equal((await run(f)).body.appointments[0].start,'09:00');f.snapshot.rows[0].start='10:00';f.snapshot.rows[0].end='10:30';f.snapshot.rows[0].revision=1;assert.equal((await run(f)).body.appointments[0].start,'10:00');f.snapshot.rows[0].status='cancelled';assert.equal((await run(f)).body.appointments[0].status,'cancelled');assert.equal(f.checks(),6)});
test('denied request never reads store',async()=>{const f=fixture();assert.equal((await run(f,request,'invalid')).status,401);assert.equal((await run(f,{...request,method:'POST'})).status,400);f.deps.store.projectId='salonbook-pro-ad5ff';assert.equal((await run(f)).status,503);assert.equal(f.reads(),0)});
test('revocation during read clears result',async()=>{const f=fixture(),read=f.deps.store.readOwnerSnapshot;f.deps.store.readOwnerSnapshot=async(...args)=>{const result=await read(...args);f.deps.auth.verifyIdToken=async()=>{throw Error('revoked')};return result;};assert.deepEqual(await run(f),{status:401})});
test('foreign data and unavailable store fail closed',async()=>{const f=fixture();f.snapshot.catalogue.syntheticOwner='other';assert.equal((await run(f)).status,404);f.deps.store.readOwnerSnapshot=async()=>{throw Error('unavailable')};assert.deepEqual(await run(f),{status:503});assert.equal(entry().status,503)});

test('calendar absence is reported only to the same still-verified owner',async()=>{
 const f=fixture();
 f.deps.store.readOwnerSnapshot=async()=>null;
 assert.deepEqual(await run(f),{status:404});
 assert.equal(f.checks(),2);
});

test('post-read identity changes discard both empty and populated calendar outcomes',async()=>{
 for(const empty of [true,false]){
  for(const patch of [{uid:'other',sub:'other'},{email_verified:false},{exp:100}]){
   const f=fixture(),verify=f.deps.auth.verifyIdToken;
   f.deps.store.readOwnerSnapshot=async()=>{
    f.deps.auth.verifyIdToken=async(...args)=>({...await verify(...args),...patch});
    return empty?null:f.snapshot;
   };
   assert.deepEqual(await run(f),{status:401});
   assert.equal(f.checks(),2);
  }
 }
});

test('rescheduling requires a coherent date and time range before returning a calendar',async()=>{
 const f=fixture(),appointment=f.snapshot.rows[0];
 appointment.revision++;
 appointment.start='10:00';
 assert.deepEqual(await run(f),{status:503});
 appointment.end='10:30';
 const result=await run(f);
 assert.equal(result.status,200);
 assert.equal(result.body.appointments[0].end,'10:30');
 assert.equal(result.body.appointments[0].revision,1);
});

test('expiry while final verification is pending withholds populated and empty calendars',async()=>{
 for(const empty of [true,false]){
  const f=fixture(),verify=f.deps.auth.verifyIdToken;
  let now=100;
  f.deps.clock=()=>now;
  if(empty)f.snapshot.rows=[];
  f.deps.auth.verifyIdToken=async(...args)=>{
   const claims=await verify(...args);
   if(f.checks()===2)now=claims.exp;
   return claims;
  };
  assert.deepEqual(await run(f),{status:401});
  assert.equal(f.reads(),1);
  assert.equal(f.checks(),2);
 }
});
