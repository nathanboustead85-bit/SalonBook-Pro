const assert=require('node:assert/strict');
const {spawnSync}=require('node:child_process');
const {initializeApp}=require('firebase-admin/app');
const {getAuth}=require('firebase-admin/auth');
(async()=>{
 assert.equal(process.env.FIREBASE_AUTH_EMULATOR_HOST,'127.0.0.1:9099');
 assert.equal(process.env.FIRESTORE_EMULATOR_HOST,'127.0.0.1:8080');
 initializeApp({projectId:'demo-boustio-backend'});
 const auth=getAuth();
 const email='native-business@example.test',password='Synthetic-test-123!';
 const business=await auth.createUser({email,password});
 await auth.setCustomUserClaims(business.uid,{previewBusiness:'kody-blends'});
 async function sign(action,body){
  const r=await fetch('http://127.0.0.1:9099/identitytoolkit.googleapis.com/v1/accounts:'+action+'?key=demo-key',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({...body,returnSecureToken:true})});
  assert.equal(r.status,200);return r.json();
 }
 const b=await sign('signInWithPassword',{email,password}),c=await sign('signUp',{});
 const monday=new Date();monday.setUTCDate(monday.getUTCDate()+14+(8-monday.getUTCDay())%7);
 const result=spawnSync('gradle',['--no-daemon',':app:testIsolatedDebugUnitTest','--tests','com.salonbook.pro.SharedBookingRuntimeTest','--rerun-tasks'],{stdio:'inherit',env:{...process.env,BOUSTIO_SHARED_RUNTIME:'1',BOUSTIO_TEST_BUSINESS_TOKEN:b.idToken,BOUSTIO_TEST_CUSTOMER_TOKEN:c.idToken,BOUSTIO_TEST_CUSTOMER_UID:c.localId,BOUSTIO_TEST_DATE:monday.toISOString().slice(0,10)}});
 assert.equal(result.status,0);
})().catch(e=>{console.error(e.message);process.exitCode=1;});
