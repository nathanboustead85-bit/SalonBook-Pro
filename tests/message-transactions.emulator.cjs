'use strict';
const {test,after}=require('node:test');
const assert=require('node:assert/strict');
const {initializeApp,deleteApp}=require('firebase-admin/app');
const {getFirestore}=require('firebase-admin/firestore');
const {createMessageBackend}=require('../chat/backend.cjs');
const {createIsolatedMessageStore}=require('../chat/isolated-message-store.cjs');
const projectId='demo-boustio-chat';
assert.equal(process.env.GCLOUD_PROJECT,projectId);
assert.equal(process.env.FIRESTORE_EMULATOR_HOST,'127.0.0.1:8080');
const apps=['left','right'].map(name=>initializeApp({projectId},name));
after(()=>Promise.all(apps.map(app=>deleteApp(app))));
const clients=apps.map(app=>getFirestore(app));
const db=clients[0];
async function fixture(name,businessId='test-'+name,uid='test-customer-'+name){
 const conversationId='test-thread';
 const thread=db.collection('businesses').doc(businessId).collection('conversations').doc(conversationId);
 await thread.create({id:conversationId,businessId,ownerUid:businessId,customerUid:uid,status:'open'});
 let now=100000;
 const backends=clients.map(client=>createMessageBackend({enabled:true,clock:()=>now,
  store:createIsolatedMessageStore(client,businessId)}));
 return {
  thread,advance:ms=>{now+=ms;},
  send:(client=0,id='test-request',text='Synthetic text',sender=uid)=>backends[client].send({
   auth:{uid:sender,emailVerified:true},conversationId,requestId:id,message:{type:'text',text}}),
  count:async()=>(await thread.collection('messages').get()).size,
  times:async()=>(await db.collection('syntheticSenderQuotas').doc(uid).get()).data()?.times
 };
}

test('emulator store refuses a different project or non-fixture business',()=>{
 assert.throws(()=>createIsolatedMessageStore({projectId:'demo-other'},'test-shop'),/Local chat/);
 assert.throws(()=>createIsolatedMessageStore(db,'other'),/Synthetic business/);
});

test('concurrent retries on two clients commit one message and consume one quota slot',async()=>{
 const f=await fixture('retry');
 const results=await Promise.all([f.send(0),f.send(1)]);
 assert.deepEqual(results.map(r=>r.duplicate).sort(),[false,true]);
 assert.deepEqual(results[0].record,results[1].record);
 f.advance(500);
 assert.deepEqual((await f.send(1)).record,results[0].record);
 assert.deepEqual(await f.send(0,'test-request','Changed'),{ok:false,code:'REQUEST_CONFLICT'});
 assert.equal(await f.count(),1);
 assert.deepEqual(await f.times(),[100000]);
});

test('independent businesses and senders may reuse a request ID without sharing messages',async()=>{
 const a=await fixture('first'),b=await fixture('second','test-second','test-customer-first');
 const results=[await a.send(),await b.send(1),await a.send(1,'test-request','Owner text','test-first')];
 assert.deepEqual(results.map(r=>r.duplicate),[false,false,false]);
 assert.deepEqual(results.map(r=>r.record.businessId),['test-first','test-second','test-first']);
 assert.equal(results[2].record.senderRole,'business');
 assert.equal(await a.count(),2);
 assert.equal(await b.count(),1);
});

test('membership and open status are rechecked before returning a stored message',async()=>{
 const f=await fixture('membership');
 assert.equal((await f.send()).ok,true);
 await f.thread.update({customerUid:'test-replacement'});
 assert.deepEqual(await f.send(1),{ok:false,code:'NOT_AUTHORIZED'});
 await f.thread.update({customerUid:'test-customer-membership',status:'closed'});
 assert.deepEqual(await f.send(1),{ok:false,code:'CONVERSATION_UNAVAILABLE'});
 assert.equal(await f.count(),1);
 assert.deepEqual(await f.times(),[100000]);
});

test('the final sender quota slot is atomic across two businesses and reopens at one minute',async()=>{
 const a=await fixture('quota'),b=await fixture('quota-b','test-quota-b','test-customer-quota');
 for(let i=0;i<9;i++)assert.equal((await a.send(0,'test-'+i)).ok,true);
 const pair=await Promise.all([a.send(0,'test-left'),b.send(1,'test-right')]);
 assert.equal(pair.filter(r=>r.ok).length,1);
 assert.equal(pair.filter(r=>r.code==='RATE_LIMITED').length,1);
 assert.equal(await a.count()+await b.count(),10);
 assert.equal((await a.times()).length,10);
 b.advance(59999);
 assert.equal((await b.send(1,'test-next')).code,'RATE_LIMITED');
 b.advance(1);
 assert.equal((await b.send(1,'test-next')).ok,true);
 assert.equal(await a.count()+await b.count(),11);
 assert.deepEqual(await b.times(),[160000]);
});

test('an interrupted transaction leaves no message or quota debit before retry',async()=>{
 const f=await fixture('interrupt');
 const interrupted={
  projectId,collection:db.collection.bind(db),
  runTransaction:fn=>db.runTransaction(async tx=>{
   const result=await fn(tx);
   assert.equal(result.ok,true);
   throw Error('Synthetic interruption before commit');
  })
 };
 const backend=createMessageBackend({enabled:true,clock:()=>100000,
  store:createIsolatedMessageStore(interrupted,'test-interrupt')});
 await assert.rejects(backend.send({auth:{uid:'test-customer-interrupt',emailVerified:true},
  conversationId:'test-thread',requestId:'test-request',message:{type:'text',text:'Synthetic text'}}),/Synthetic interruption/);
 assert.equal(await f.count(),0);
 assert.equal(await f.times(),undefined);
 assert.equal((await f.send(1)).duplicate,false);
 assert.equal(await f.count(),1);
 assert.deepEqual(await f.times(),[100000]);
});

test('a damaged message timestamp cannot acknowledge a retry or debit another quota slot',async()=>{
 const f=await fixture('timestamp');
 const first=await f.send();
 const ref=(await f.thread.collection('messages').get()).docs[0].ref;
 const {createdAtMs,...partial}=first.record;
 await ref.set(partial);
 f.advance(500);
 assert.deepEqual(await f.send(1),{ok:false,code:'REQUEST_CONFLICT'});
 assert.deepEqual((await ref.get()).data(),partial);
 await ref.set(first.record);
 assert.deepEqual(await f.send(1),{ok:true,duplicate:true,record:first.record});
 assert.equal(await f.count(),1);
 assert.deepEqual(await f.times(),[createdAtMs]);
});

test('changing the recipient blocks owner replay across clients without a second debit',async()=>{
 const owner='test-reassignment',f=await fixture('reassignment');
 const send=client=>f.send(client,'test-owner-request','Synthetic owner text',owner);
 const first=await send(0);
 assert.equal(first.ok,true);
 const message=f.thread.collection('messages').doc(owner+':test-owner-request');
 const quota=db.collection('syntheticSenderQuotas').doc(owner);
 const snapshot=async()=>[(await message.get()).data(),(await quota.get()).data(),await f.count()];
 const original=await snapshot();
 assert.deepEqual(original,[first.record,{times:[100000]},1]);
 await f.thread.update({customerUid:'test-other-recipient'});
 assert.deepEqual(await send(1),{ok:false,code:'REQUEST_CONFLICT'});
 assert.deepEqual(await snapshot(),original);
 await f.thread.update({customerUid:'test-customer-reassignment'});
 assert.deepEqual(await send(1),{ok:true,duplicate:true,record:first.record});
 assert.deepEqual(await snapshot(),original);
});

test('a damaged sender quota blocks new messages until corrected without losing the first debit',async()=>{
 const f=await fixture('damaged-quota');
 const ledger=db.collection('syntheticSenderQuotas').doc('test-customer-damaged-quota');
 const first=await f.send();
 assert.equal(first.ok,true);
 const saved=(await ledger.get()).data();
 assert.deepEqual(saved,{times:[100000]});
 for(const times of [[100000,-1],[100000,99999.5],[100000,100001],[100000,null]]){
  await ledger.set({times});
  assert.deepEqual(await f.send(1,'test-second'),{ok:false,code:'INVALID_RATE_CONTEXT'});
  assert.equal(await f.count(),1);
  assert.deepEqual(await f.times(),times);
 }
 await ledger.set(saved);
 assert.equal((await f.send(1,'test-second')).duplicate,false);
 assert.equal((await f.send(0,'test-second')).duplicate,true);
 assert.equal(await f.count(),2);
 assert.deepEqual(await f.times(),[100000,100000]);
});

test('a split emoji leaves no message or quota debit and a corrected retry survives a second client',async()=>{
 const f=await fixture('unicode');
 const text='Appointment \u{1F4C5}';
 const id='test-unicode';
 const damaged=text.slice(0,-1);
 assert.deepEqual(await f.send(0,id,damaged),{ok:false,code:'INVALID_TEXT'});
 assert.equal(await f.count(),0);
 assert.equal(await f.times(),undefined);
 const first=await f.send(0,id,text);
 assert.equal(first.ok,true);
 assert.equal(first.record.text,text);
 const retry=await f.send(1,id,text);
 assert.equal(retry.duplicate,true);
 assert.deepEqual(retry.record,first.record);
 assert.equal(await f.count(),1);
 assert.deepEqual(await f.times(),[100000]);
});

test('a lost acknowledgement on the last quota slot is recoverable across clients and windows',async()=>{
 const businessId='test-ack',uid='test-customer-ack';
 const f=await fixture('ack',businessId,uid);
 for(let i=0;i<9;i++)assert.equal((await f.send(0,'test-prior-'+i)).duplicate,false);
 const store=createIsolatedMessageStore(db,businessId);
 const backend=createMessageBackend({enabled:true,clock:()=>100000,store:{
  async transactMessage(args){
   // Wait for the real emulator commit, then lose only the response.
   const result=await store.transactMessage(args);
   assert.equal(result.duplicate,false);
   throw Error('Synthetic lost acknowledgement');
  }
 }});
 await assert.rejects(backend.send({auth:{uid,emailVerified:true},conversationId:'test-thread',
  requestId:'test-request',message:{type:'text',text:'Synthetic text'}}),/Synthetic lost acknowledgement/);
 const saved=await f.thread.collection('messages').doc(uid+':test-request').get();
 const original=saved.data();
 assert.equal(original.createdAtMs,100000);
 assert.equal(original.text,'Synthetic text');
 assert.equal(await f.count(),10);
 const full=Array(10).fill(100000);
 assert.deepEqual(await f.times(),full);

 f.advance(59999);
 assert.equal((await f.send(1,'test-new')).code,'RATE_LIMITED');
 assert.deepEqual(await f.send(1,'test-request','Different'),{ok:false,code:'REQUEST_CONFLICT'});
 const expected={ok:true,duplicate:true,record:original};
 assert.deepEqual(await f.send(1),expected);
 assert.deepEqual(await f.times(),full);
 assert.equal(await f.count(),10);

 f.advance(1);
 assert.equal((await f.send(1,'test-new')).duplicate,false);
 assert.deepEqual(await f.send(1),expected);
 assert.deepEqual(await f.times(),[160000]);
 assert.equal(await f.count(),11);
 assert.ok((await saved.ref.get()).updateTime.isEqual(saved.updateTime));
});
