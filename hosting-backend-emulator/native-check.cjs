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
 const db=require('firebase-admin/firestore').getFirestore();
 await db.collection('previewBusinesses').doc('kody-blends').collection('memberships').doc(business.uid).set({uid:business.uid,business:'kody-blends',synthetic:true,active:true,role:'OWNER'});
 async function sign(action,body){
  const r=await fetch('http://127.0.0.1:9099/identitytoolkit.googleapis.com/v1/accounts:'+action+'?key=demo-key',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({...body,returnSecureToken:true})});
  assert.equal(r.status,200);return r.json();
 }
 const b=await sign('signInWithPassword',{email,password}),c=await sign('signUp',{});
 // Exercise the disabled staging policy with identities verified by the isolated Auth emulator.
 const verified=await auth.verifyIdToken(b.idToken,true);
 const customer=await auth.verifyIdToken(c.idToken,true);
 assert.equal(verified.previewBusiness,'kody-blends');
 const now=Date.now();
 const session={projectId:'boustio-staging',uid:verified.uid,business:verified.previewBusiness,verified:true,revoked:false,expiresAt:verified.exp*1000};
 const membership={projectId:'boustio-staging',uid:verified.uid,business:'kody-blends',active:true,role:'EMPLOYEE',grants:['CREATE']};
 const request={projectId:'boustio-staging',origin:'https://boustio-staging.web.app',method:'POST',contentType:'application/json',path:'/api/business-booking',body:{slug:'kody-blends',service:'haircut',staff:'staff-1',date:'2027-01-04',start:'09:00',key:'fixture-1',customer:customer.uid}};
 const policy=require('./staging-permissions.cjs'),data=require('./staging-data.cjs');
 const snapshot={projectId:'boustio-staging',businesses:[{slug:'kody-blends',synthetic:true,acceptingBookings:false}],memberships:[{business:'kody-blends',uid:verified.uid,role:'EMPLOYEE',active:true,grants:['CREATE'],synthetic:true}],customers:[{business:'kody-blends',uid:customer.uid,synthetic:true}],appointments:[]};
 assert.equal(data.validate(snapshot),true);
 assert.equal(policy.evaluate(request,session,membership,now),200);
 assert.equal(policy.evaluate(request,session,{...membership,active:false},now),403);
 assert.equal(policy.evaluate(request,session,{...membership,grants:[]},now),403);
 assert.equal(policy.disabledEntry().status,503);
 console.log('Verified emulator identities and disabled staging policy preflight passed');
 const monday=new Date();monday.setUTCDate(monday.getUTCDate()+14+(8-monday.getUTCDay())%7);
 const result=spawnSync('gradle',['--no-daemon',':app:testIsolatedDebugUnitTest','--tests','com.salonbook.pro.SharedBookingRuntimeTest','--rerun-tasks'],{stdio:'inherit',env:{...process.env,BOUSTIO_SHARED_RUNTIME:'1',BOUSTIO_TEST_BUSINESS_TOKEN:b.idToken,BOUSTIO_TEST_CUSTOMER_TOKEN:c.idToken,BOUSTIO_TEST_CUSTOMER_UID:c.localId,BOUSTIO_TEST_DATE:monday.toISOString().slice(0,10)}});
 assert.equal(result.status,0);
})().catch(e=>{console.error(e.message);process.exitCode=1;});
