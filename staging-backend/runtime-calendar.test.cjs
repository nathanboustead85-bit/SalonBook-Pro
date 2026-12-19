const {test}=require('node:test'),a=require('node:assert/strict');
const {createRuntimeCalendar}=require('./runtime-calendar.cjs');
function fixture(){
 const app={options:{projectId:'boustio-staging'}};
 const claims={uid:'E5sYhpGqSbbUERwRm72GGP8LA0o2',sub:'E5sYhpGqSbbUERwRm72GGP8LA0o2',email:'owner-test@example.com',email_verified:true,aud:'boustio-staging',iss:'https://securetoken.google.com/boustio-staging',exp:200,iat:50,firebase:{sign_in_provider:'password'}};
 let reads=0;
 const auth={app,verifyIdToken:async(t,revoke)=>{a.equal(revoke,true);return claims;}};
 const db={projectId:'boustio-staging',databaseId:'boustio-synthetic',collection:()=>({doc:()=>({collection:()=>({limit:()=>({})})})}),runTransaction:async(fn,opts)=>{reads++;a.equal(opts.readOnly,true);return fn({get:async()=>({data:()=>null})});}};
 return {app,auth,db,clock:()=>100,environment:{GCLOUD_PROJECT:'boustio-staging'},claims,reads:()=>reads};
}
const req={method:'GET',url:'/api/business-setup?calendar=1',headers:{authorization:'Bearer abc.def.ghi'}};
test('pinned owner reaches read-only store',async()=>{const f=fixture();a.equal((await createRuntimeCalendar(f)(req)).status,404);a.equal(f.reads(),1);});
test('foreign verified owner never reaches store',async()=>{const f=fixture();f.claims.uid='other';a.equal((await createRuntimeCalendar(f)(req)).status,401);a.equal(f.reads(),0);});
test('wrong runtime project and emulator overrides rejected',()=>{for(const environment of [{GCLOUD_PROJECT:'salonbook-pro-ad5ff'},{GCLOUD_PROJECT:'boustio-staging',FIRESTORE_EMULATOR_HOST:'localhost:8080'},{GCLOUD_PROJECT:'boustio-staging',FIREBASE_AUTH_EMULATOR_HOST:'localhost:9099'}])a.throws(()=>createRuntimeCalendar({...fixture(),environment}));});
test('write request rejected before database access',async()=>{const f=fixture();a.equal((await createRuntimeCalendar(f)({...req,method:'POST'})).status,405);a.equal(f.reads(),0);});

test('named database cannot override wrong runtime, Firebase app or database project',()=>{
 for(const wrongProject of [
  f=>{f.environment.GCLOUD_PROJECT='demo-wrong';},
  f=>{f.app.options.projectId='demo-wrong';},
  f=>{f.db.projectId='demo-wrong';}
 ]){
  const f=fixture();
  wrongProject(f);
  a.throws(()=>createRuntimeCalendar(f),/Invalid runtime/);
  a.equal(f.reads(),0);
 }
});

test('absent calendar returns an uncached session error if access expires during final verification',async()=>{
 const f=fixture(),verify=f.auth.verifyIdToken;
 let time=100,checks=0;
 f.clock=()=>time;
 f.auth.verifyIdToken=async(...args)=>{
  const claims=await verify(...args);
  if(++checks===2)time=claims.exp;
  return claims;
 };
 const result=await createRuntimeCalendar(f)(req);
 a.equal(result.status,401);
 a.equal(result.headers['Cache-Control'],'no-store');
 a.deepEqual(result.body,{error:'Unavailable',acceptingBookings:false});
 a.equal(f.reads(),1);
 a.equal(checks,2);
});
