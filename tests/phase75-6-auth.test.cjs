const {test,after}=require('node:test');const a=require('node:assert/strict');const {initializeApp,deleteApp}=require('firebase-admin/app');const {getAuth}=require('firebase-admin/auth');const {getFirestore}=require('firebase-admin/firestore');const {createTrialHandler}=require('../commercial/subscription-endpoint.cjs');
const h=process.env.FIREBASE_AUTH_EMULATOR_HOST;if(!/^127\.0\.0\.1:\d+$/.test(h||'')||!/^127\.0\.0\.1:\d+$/.test(process.env.FIRESTORE_EMULATOR_HOST||'')||process.env.GCLOUD_PROJECT!=='demo-boustio')throw Error('Isolated emulators required');
const app=initializeApp({projectId:'demo-boustio'}),auth=getAuth(app),db=getFirestore(app);after(()=>deleteApp(app));
test('verified tokens, ownership, trusted clock and concurrent trial replay',async()=>{const id='phase756-business',uid='phase756-owner',password='TestOnly123!';await db.collection('businesses').doc(id).set({ownerUid:uid});async function token(uid,verified){const email=uid+'@example.test';await auth.createUser({uid,email,password,emailVerified:verified});const r=await fetch('http://'+h+'/identitytoolkit.googleapis.com/v1/accounts:signInWithPassword?key=fake',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({email,password,returnSecureToken:true})});a.equal(r.ok,true);return (await r.json()).idToken;}const owner=await token(uid,true),other=await token('phase756-other',true),unverified=await token('phase756-unverified',false);let now=100;const handler=createTrialHandler({db,verifyIdToken:auth.verifyIdToken.bind(auth),clock:()=>now});const call=(t,body={businessId:id})=>handler({authorization:'Bearer '+t,body});for(const t of [other,unverified,'invalid'])await a.rejects(call(t));await a.rejects(call(owner,{businessId:id,startedAt:0}));const ref=db.collection('commercialSubscriptions').doc(id);a.equal((await ref.get()).exists,false);const rs=await Promise.all([call(owner),call(owner),call(owner)]);for(const r of rs)a.deepEqual(r,rs[0]);a.equal(rs[0].startedAt,100);a.equal(rs[0].endsAt,100+30*86400000);
 // Replaying the same trial never extends it. The response reflects current
 // entitlement while storage retains the original activation record.
 a.equal(rs[0].status,'trial');
 now=rs[0].endsAt-1;
 a.deepEqual(await call(owner),rs[0]);
 for(now of [rs[0].endsAt,rs[0].endsAt+1]){
   a.deepEqual(await call(owner),{...rs[0],status:'expired'});
   a.deepEqual((await ref.get()).data(),rs[0]);
 }
 await auth.updateUser(uid,{disabled:true});
 await a.rejects(call(owner));
 a.deepEqual((await ref.get()).data(),rs[0]);
});
