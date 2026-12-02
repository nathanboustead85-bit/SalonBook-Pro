const {before,after,test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const {initializeTestEnvironment,assertFails,assertSucceeds}=require('@firebase/rules-unit-testing');
let env;
const owner='synthetic-owner', other='synthetic-other';
const db=(id,verified=true)=>env.authenticatedContext(id,{email_verified:verified}).firestore();
const booking={json:'[]',schemaVersion:1,updatedAt:new Date()};
before(async()=>{
 assert.equal(process.env.GCLOUD_PROJECT,'demo-boustio-phase579');
 assert.match(process.env.FIRESTORE_EMULATOR_HOST||'',/^(127\.0\.0\.1|localhost):\d+$/);
 env=await initializeTestEnvironment({projectId:process.env.GCLOUD_PROJECT,firestore:{rules:fs.readFileSync('../../security/candidates/phase57-9-firestore.rules','utf8')}});
 await env.withSecurityRulesDisabled(async c=>{
  const d=c.firestore();
  await d.doc('businesses/'+owner+'/appointments/a').set({status:'confirmed'});
  await d.doc('publicBusinesses/published').set({published:true});
  await d.doc('publicBusinesses/private').set({published:false});
 });
});
after(async()=>{if(env)await env.cleanup()});
test('private appointments only readable by verified owner; direct changes denied',async()=>{
 const p='businesses/'+owner+'/appointments/a';
 await assertSucceeds(db(owner).doc(p).get());
 for(const d of [db(other),db(owner,false),env.unauthenticatedContext().firestore()])await assertFails(d.doc(p).get());
 await assertFails(db(owner).doc(p).update({status:'cancelled'}));
 await assertFails(db(owner).doc(p).delete());
 assert.equal((await db(owner).doc(p).get()).data().status,'confirmed');
});
test('public catalogue only published single documents; no listing or writes',async()=>{
 const d=env.unauthenticatedContext().firestore();
 await assertSucceeds(d.doc('publicBusinesses/published').get());
 await assertFails(d.doc('publicBusinesses/private').get());
 await assertFails(d.collection('publicBusinesses').get());
 await assertFails(db(owner).doc('publicBusinesses/published').update({published:false}));
});
test('legacy booking mode fails closed until explicitly set; migration blocks further writes',async()=>{
 const d=db(owner).doc('users/'+owner+'/liveData/bookings');
 await assertFails(d.set(booking));
 await env.withSecurityRulesDisabled(c=>c.firestore().doc('businesses/'+owner+'/settings/bookingMode').set({mode:'legacy'}));
 await assertSucceeds(d.set(booking));
 await env.withSecurityRulesDisabled(c=>c.firestore().doc('businesses/'+owner+'/migrations/android-bookings-v1').set({done:true}));
 await assertFails(d.set({...booking,json:'[1]'}));
 assert.equal((await d.get()).data().json,'[]');
});
test('unknown paths and private locks denied even to verified owner',async()=>{
 for(const p of ['unknown/a','businesses/'+owner+'/bookingLocks/a','businesses/'+owner+'/migrations/android-bookings-v1']){
 await assertFails(db(owner).doc(p).get());
 await assertFails(db(owner).doc(p).set({synthetic:true}));
 }
});
