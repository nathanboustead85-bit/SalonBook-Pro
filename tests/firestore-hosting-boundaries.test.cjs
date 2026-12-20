'use strict';
const assert=require('node:assert/strict');
const {test}=require('node:test');
const projectId=process.env.GCLOUD_PROJECT;
const observed=projectId==='demo-g3-synthetic';
if((!observed&&projectId!=='demo-boustio-g3-hosting')||process.env.FIRESTORE_EMULATOR_HOST!=='127.0.0.1:8080'){
 throw Error('Dedicated hosting rules emulator required');
}
const {checkRules,observedRules}=require('./firestore-rule-evidence.cjs');
checkRules(observed?'demo-boustio-g3-hosting':projectId);
const extra=observed?{rules:observedRules(projectId)}:{};
if(observed)console.log(projectId,require('node:crypto').createHash('sha256').update(extra.rules).digest('hex'));
const {initializeTestEnvironment}=require('@firebase/rules-unit-testing');
const {collection,doc,getDocsFromServer,getDocFromServer,setDoc,updateDoc,deleteDoc,setLogLevel}=require('firebase/firestore');
setLogLevel('silent');
const owner='fixture-owner';
const business='previewBusinesses/test-'+'a'.repeat(32);
const paths=[business,business+'/appointments/fixture','syntheticBusinessSetup/'+owner,
 // These last two paths permit selected reads in the root rules. They must
 // remain inaccessible when the website emulator loads its own rules.
 'businesses/'+owner+'/appointments/fixture','publicBusinesses/fixture'];
const denied=promise=>assert.rejects(promise,err=>err.code==='permission-denied');

test('hosting clients cannot access private records directly or use root rules permissions',async t=>{
 const env=await initializeTestEnvironment({projectId,firestore:{host:'127.0.0.1',port:8080,...extra}});
 t.after(()=>env.cleanup());
 const data={fixture:true,published:true,syntheticOwner:owner};
 await env.withSecurityRulesDisabled(async context=>{
  const db=context.firestore();
  for(const path of paths)await setDoc(doc(db,path),data);
 });
 async function verifyFixtures(){
  await env.withSecurityRulesDisabled(async context=>{
   const db=context.firestore();
   for(const path of paths){
    const ref=doc(db,path);
    const snapshot=await getDocsFromServer(collection(db,ref.parent.path));
    assert.deepEqual(snapshot.docs.map(row=>[row.id,row.data()]),[[ref.id,data]]);
   }
  });
 }
 await verifyFixtures();
 const clients=[
  ['verified owner',env.authenticatedContext(owner,{email_verified:true})],
  ['unverified owner',env.authenticatedContext(owner,{email_verified:false})],
  ['other customer',env.authenticatedContext('fixture-other',{email_verified:true})],
  ['guest',env.unauthenticatedContext()]
 ];
 for(const [name,context] of clients)await t.test(name+' receives explicit permission denials',async()=>{
  const db=context.firestore();
  for(const path of paths){
   const ref=doc(db,path);
   await denied(getDocFromServer(ref));
   await denied(getDocsFromServer(ref.parent));
   await denied(setDoc(doc(db,path+'-new'),data));
   await denied(updateDoc(ref,{fixture:false}));
   await denied(deleteDoc(ref));
  }
 });
 await verifyFixtures();
});
