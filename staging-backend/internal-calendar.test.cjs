const {test}=require('node:test'),a=require('node:assert/strict'),{createHash}=require('node:crypto');
const {createInternalCalendar}=require('./internal-calendar.cjs');
const req={method:'GET',url:'/api/business-setup?calendar=1',authorization:'Bearer abc.def.ghi'};
function fixture(snapshot={size:0,docs:[]}){
 const app={options:{projectId:'boustio-staging'}},uid='synthetic-owner',slug='test-'+createHash('sha256').update(uid).digest('hex').slice(0,32);
 const auth={app,verifyIdToken:async(t,revoke)=>{a.equal(revoke,true);return {uid,sub:uid,aud:'boustio-staging',iss:'https://securetoken.google.com/boustio-staging',exp:200,iat:50,email_verified:true,firebase:{sign_in_provider:'password'}};}};
 const catalogue={syntheticOwner:uid,business:{slug,acceptingBookings:false},services:[],staff:[]};
 const db={projectId:'boustio-staging',databaseId:'boustio-synthetic',collection:n=>({doc:id=>({n,id,collection:c=>({limit:l=>({n:c,l})})})}),runTransaction:async(fn,opts)=>{a.equal(opts.readOnly,true);return fn({get:async r=>r.n==='syntheticBusinessSetup'?{data:()=>({details:{}})}:r.n==='previewBusinesses'?{data:()=>catalogue}:snapshot});}};
 return {app,auth,db,clock:()=>100,catalogue};
}
test('authenticated synthetic owner read traverses complete internal chain',async()=>{const f=fixture(),r=await createInternalCalendar(f)(req);a.equal(r.status,200);a.deepEqual(r.body,{synthetic:true,acceptingBookings:false,appointments:[]});});
test('foreign owner rejected',async()=>{const f=fixture();f.catalogue.syntheticOwner='other';a.equal((await createInternalCalendar(f)(req)).status,404);});
test('revoked credentials rejected',async()=>{const f=fixture();f.auth.verifyIdToken=async()=>{throw Error('revoked')};a.equal((await createInternalCalendar(f)(req)).status,401);});
test('wrong project rejected before any read',()=>{const f=fixture();f.db.projectId='salonbook-pro-ad5ff';a.throws(()=>createInternalCalendar(f));});

test('an incomplete appointment snapshot cannot be reported as an empty owner calendar',async()=>{
 for(const snapshot of [{size:1,docs:[]},{docs:[]},{size:'0',docs:[]},{size:1,docs:Array(1)}]){
  const result=await createInternalCalendar(fixture(snapshot))(req);
  a.equal(result.status,503);
  a.equal(result.body?.appointments,undefined);
 }
});
