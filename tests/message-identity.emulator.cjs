'use strict';
// Test-only composition. No Functions entry point, listener or notification transport.
const {test}=require('node:test');
const assert=require('node:assert/strict');
const {initializeApp,deleteApp}=require('firebase-admin/app');
const {getAuth}=require('firebase-admin/auth');
const {getFirestore}=require('firebase-admin/firestore');
const {authenticate}=require('../backend/integration-auth.cjs');
const {createMessageBackend}=require('../chat/backend.cjs');
const {createIsolatedMessageStore}=require('../chat/isolated-message-store.cjs');

test('local Auth checks identity before a message write or replay, including after account disablement',async t=>{
 const projectId='demo-boustio-chat';
 assert.equal(process.env.GCLOUD_PROJECT,projectId);
 assert.equal(process.env.FIREBASE_AUTH_EMULATOR_HOST,'127.0.0.1:9099');
 assert.equal(process.env.FIRESTORE_EMULATOR_HOST,'127.0.0.1:8080');
 const app=initializeApp({projectId},'chat-identity');
 t.after(()=>deleteApp(app));
 const db=getFirestore(app),auth=getAuth(app);
 const customerUid='test-local-buyer',businessId='test-local-business',conversationId='test-local-thread';
 const thread=db.collection('businesses').doc(businessId).collection('conversations').doc(conversationId);
 await thread.create({id:conversationId,businessId,ownerUid:businessId,customerUid,status:'open'});
 const quota=db.collection('syntheticSenderQuotas').doc(customerUid);
 const inventory=async()=>({
  messages:(await thread.collection('messages').get()).docs.map(doc=>[doc.id,doc.data()]),
  quota:(await quota.get()).data()
 });
 async function login(uid,emailVerified){
  const email=uid+'@example.test',password='SyntheticOnly123!';
  await auth.createUser({uid,email,password,emailVerified});
  const response=await fetch('http://127.0.0.1:9099/identitytoolkit.googleapis.com/v1/accounts:signInWithPassword?key=demo-only',{
   method:'POST',headers:{'Content-Type':'application/json'},redirect:'error',
   body:JSON.stringify({email,password,returnSecureToken:true}),signal:AbortSignal.timeout(10000)
  });
  assert.equal(response.status,200);
  const {idToken}=await response.json();
  assert.equal(typeof idToken,'string');
  return 'Bearer '+idToken;
 }
 const store=createIsolatedMessageStore(db,businessId);
 let transactions=0;
 const backend=createMessageBackend({enabled:true,clock:()=>100000,store:{
  transactMessage(args){transactions++;return store.transactMessage(args);}
 }});
 async function submit(header){
  const actor=await authenticate(header,auth.verifyIdToken.bind(auth));
  return backend.send({auth:{uid:actor.uid,emailVerified:actor.verified},
   conversationId,requestId:'test-once',message:{type:'text',text:'Synthetic fixture'}});
 }
 const initial=await inventory();
 await assert.rejects(submit(undefined),/Unauthenticated/);
 await assert.rejects(submit(await login('test-unverified',false)),/Unauthenticated/);
 assert.equal(transactions,0);
 const outsider='test-nonmember';
 assert.deepEqual(await submit(await login(outsider,true)),{ok:false,code:'NOT_AUTHORIZED'});
 assert.equal((await db.collection('syntheticSenderQuotas').doc(outsider).get()).exists,false);
 assert.deepEqual(await inventory(),initial);
 const header=await login(customerUid,true);
 const first=await submit(header);
 assert.equal(first.duplicate,false);
 assert.equal(first.record.senderUid,customerUid);
 const saved=await inventory();
 assert.equal(saved.messages.length,1);
 assert.deepEqual(saved.quota.times,[100000]);
 assert.deepEqual(await submit(header),{ok:true,duplicate:true,record:first.record});
 const beforeDisabled=transactions;
 await auth.updateUser(customerUid,{disabled:true});
 await assert.rejects(submit(header),/Unauthenticated/);
 assert.equal(transactions,beforeDisabled);
 assert.deepEqual(await inventory(),saved);
});
