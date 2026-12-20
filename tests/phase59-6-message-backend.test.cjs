const test=require('node:test');
const assert=require('node:assert/strict');
const {createMessageBackend}=require('../chat/backend.cjs');
const fs=require('node:fs');
const auth={uid:'customerA',emailVerified:true};
const convo={id:'chatA',status:'open',ownerUid:'ownerA',customerUid:'customerA',businessId:'ownerA'};
const request={auth,conversationId:'chatA',requestId:'reqA',message:{type:'text',text:' Hello '}};
function fakeStore(initial=convo){
 const messages=new Map(),timestamps=[];
 return {messages,async transactMessage(args){
  const access=args.validateConversation(initial);if(!access.ok)return access;
  const key=args.actorUid+':'+args.requestId;
  if(messages.has(key))return {ok:true,duplicate:true,record:messages.get(key)};
  const quota=args.validateQuota(timestamps);if(!quota.ok)return quota;
  const record=args.makeRecord(access.role);messages.set(key,record);timestamps.push(args.now);
  return {ok:true,duplicate:false,record};
 }};
}
test('messaging defaults to disabled even with a store',async()=>{
 const store=fakeStore();
 assert.deepEqual(await createMessageBackend({store}).send(request),{ok:false,code:'MESSAGING_DISABLED'});
 assert.equal(store.messages.size,0);
});
test('enabled synthetic backend derives sender and membership from trusted context',async()=>{
 const store=fakeStore(),backend=createMessageBackend({store,enabled:true,clock:()=>10000});
 const r=await backend.send(request);assert.equal(r.ok,true);assert.equal(r.record.senderUid,'customerA');assert.equal(r.record.text,'Hello');
 assert.equal(r.record.senderRole,'customer');assert.equal(store.messages.size,1);
});
test('replayed request ID does not create a second message',async()=>{
 const store=fakeStore(),backend=createMessageBackend({store,enabled:true,clock:()=>10000});
 await backend.send(request);const r=await backend.send(request);
 assert.equal(r.duplicate,true);assert.equal(store.messages.size,1);
});
test('reject missing auth, forged message metadata, and unknown conversation IDs',async()=>{
 const backend=createMessageBackend({store:fakeStore(),enabled:true,clock:()=>10000});
 for(const change of [{auth:null},{auth:{uid:'customerA',emailVerified:false}},{message:{type:'text',text:'ok',senderUid:'ownerA'}},{conversationId:'../bad'},{requestId:''}])
  assert.equal((await backend.send({...request,...change})).ok,false);
});
test('cross-business and cross-customer identities denied',async()=>{
 const backend=createMessageBackend({store:fakeStore(),enabled:true,clock:()=>10000});
 for(const uid of ['otherCustomer','otherOwner'])assert.equal((await backend.send({...request,auth:{uid,emailVerified:true}})).code,'NOT_AUTHORIZED');
});
test('closed conversation denied',async()=>{
 const backend=createMessageBackend({store:fakeStore({...convo,status:'closed'}),enabled:true,clock:()=>10000});
 assert.equal((await backend.send(request)).code,'CONVERSATION_UNAVAILABLE');
});
test('10 messages per minute quota enforced by transactional adapter',async()=>{
 const backend=createMessageBackend({store:fakeStore(),enabled:true,clock:()=>10000});
 for(let i=0;i<10;i++)assert.equal((await backend.send({...request,requestId:'req'+i})).ok,true);
 assert.equal((await backend.send({...request,requestId:'reqExtra'})).code,'RATE_LIMITED');
});
test('media cannot be sent without verified upload backend',async()=>{
 const backend=createMessageBackend({store:fakeStore(),enabled:true,clock:()=>10000});
 assert.equal((await backend.send({...request,message:{type:'voice',attachment:{mime:'audio/webm',bytes:500,storagePath:'staging-chat/ownerA/chatA/a',durationSeconds:10}}})).code,'MEDIA_NOT_READY');
});
test('release gates remain open; no live Firebase integration',()=>{
 const gates=require('../security/phase51-consolidated-gates.json');
 for(const g of Object.values(gates.gates))assert.equal(g.status,'OPEN');
 for(const key of ['messaging','deployment','payments','liveBookings','appCheckEnforcement'])assert.equal(gates[key],false);
 assert.doesNotMatch(fs.readFileSync('chat/backend.cjs','utf8'),/firebase-admin|https:\/\/|onRequest\(|onCall\(/);
});

test('disabled messaging declines empty input without consulting storage',async()=>{
 const backend=createMessageBackend({store:{transactMessage(){assert.fail('unexpected write')}}});
 assert.deepEqual(await backend.send(null),{ok:false,code:'MESSAGING_DISABLED'});
});
test('transaction identifiers must be strings before opening a transaction',async()=>{
 const backend=createMessageBackend({enabled:true,store:{transactMessage(){assert.fail('unexpected transaction')}}});
 for(const field of ['requestId','conversationId']){
  for(const value of [12,true,['abc'],{},null,'a'.repeat(81)]){
   assert.deepEqual(await backend.send({...request,[field]:value}),{ok:false,code:'INVALID_ID'});
  }
 }
});
test('quota recovers at one minute and a replay never consumes a slot',async()=>{
 let now=100000;
 const store=fakeStore(),backend=createMessageBackend({store,enabled:true,clock:()=>now});
 for(let i=0;i<9;i++)assert.equal((await backend.send({...request,requestId:'m'+i})).ok,true);
 assert.equal((await backend.send({...request,requestId:'m0'})).duplicate,true);
 assert.equal((await backend.send({...request,requestId:'m9'})).ok,true);
 now+=59999;
 assert.equal((await backend.send({...request,requestId:'m0'})).duplicate,true);
 assert.equal((await backend.send(request)).code,'RATE_LIMITED');
 now++;
 assert.equal((await backend.send(request)).ok,true);
 assert.equal(store.messages.size,11);
});
test('image and voice limits are checked while all media remain unavailable',async()=>{
 const backend=createMessageBackend({enabled:true,store:{transactMessage(){assert.fail('unexpected media write')}}});
 const storagePath='staging-chat/ownerA/chatA/media';
 const send=(type,attachment)=>backend.send({...request,message:{type,attachment:{storagePath,...attachment}}});
 const image={mime:'image/png',bytes:5*1024*1024};
 const voice={mime:'audio/ogg',bytes:10*1024*1024,durationSeconds:60};
 assert.equal((await send('image',image)).code,'MEDIA_NOT_READY');
 assert.equal((await send('voice',voice)).code,'MEDIA_NOT_READY');
 assert.equal((await send('image',{...image,bytes:image.bytes+1})).code,'INVALID_IMAGE');
 assert.equal((await send('voice',{...voice,bytes:voice.bytes+1})).code,'INVALID_VOICE');
 assert.equal((await send('voice',{...voice,durationSeconds:61})).code,'INVALID_VOICE');
});

test('message retry requires the original normalized text and leaves quota unchanged',async()=>{
 const store=fakeStore(),backend=createMessageBackend({store,enabled:true,clock:()=>10000});
 const first=await backend.send(request);
 const retry=await backend.send({...request,message:{type:'text',text:'Hello'}});
 assert.equal(retry.duplicate,true);
 assert.deepEqual(retry.record,first.record);
 assert.deepEqual(await backend.send({...request,message:{type:'text',text:'Different'}}),
  {ok:false,code:'REQUEST_CONFLICT'});
 assert.equal(store.messages.size,1);
 for(let i=0;i<9;i++)assert.equal((await backend.send({...request,requestId:'extra'+i})).ok,true);
 assert.equal((await backend.send({...request,requestId:'overflow'})).code,'RATE_LIMITED');
});

test('message replay must match the current conversation and business',async()=>{
 const current={...convo},store=fakeStore(current);
 const backend=createMessageBackend({store,enabled:true,clock:()=>10000});
 const first=await backend.send(request);
 current.id='chatB';
 assert.deepEqual(await backend.send({...request,conversationId:current.id}),{ok:false,code:'REQUEST_CONFLICT'});
 current.id=convo.id;
 current.ownerUid=current.businessId='ownerB';
 assert.deepEqual(await backend.send(request),{ok:false,code:'REQUEST_CONFLICT'});
 assert.equal(store.messages.size,1);
 assert.equal(first.record.businessId,convo.businessId);
 assert.equal(first.record.conversationId,convo.id);
});

test('a replay needs a valid stored timestamp and keeps the original time',async()=>{
 let now=0;
 const store=fakeStore(),backend=createMessageBackend({store,enabled:true,clock:()=>now});
 const first=await backend.send(request);
 assert.equal(first.record.createdAtMs,0);
 now=10000;
 const key=auth.uid+':'+request.requestId;
 for(const value of [undefined,null,'0',-1,0.5,NaN,Number.MAX_SAFE_INTEGER+1]){
  const broken={...first.record,createdAtMs:value};
  if(value===undefined)delete broken.createdAtMs;
  store.messages.set(key,broken);
  assert.deepEqual(await backend.send(request),{ok:false,code:'REQUEST_CONFLICT'});
  assert.equal(store.messages.get(key),broken);
 }
 store.messages.set(key,first.record);
 assert.deepEqual(await backend.send(request),{ok:true,duplicate:true,record:first.record});
});

test('business message replay requires the original customer on the same thread',async()=>{
 const current={...convo},store=fakeStore(current);
 const backend=createMessageBackend({store,enabled:true,clock:()=>10000});
 const send=()=>backend.send({...request,auth:{...auth,uid:convo.ownerUid}});
 const first=await send();
 assert.equal(first.ok,true);
 current.customerUid='customerB';
 assert.deepEqual(await send(),{ok:false,code:'REQUEST_CONFLICT'});
 current.customerUid=convo.customerUid;
 assert.deepEqual(await send(),{ok:true,duplicate:true,record:first.record});
 const key=convo.ownerUid+':'+request.requestId;
 const incomplete={...first.record};
 delete incomplete.customerUid;
 store.messages.set(key,incomplete);
 assert.deepEqual(await send(),{ok:false,code:'REQUEST_CONFLICT'});
 assert.equal(store.messages.get(key),incomplete);
 assert.equal(store.messages.size,1);
});

test('invalid quota timestamps cannot authorise a synthetic message through another adapter',async()=>{
 let history;
 const store={async transactMessage(args){
  const access=args.validateConversation(convo);
  const quota=args.validateQuota(history);
  if(!quota.ok)return quota;
  return {ok:true,record:args.makeRecord(access.role)};
 }};
 const backend=createMessageBackend({store,enabled:true,clock:()=>100000});
 for(history of [[-1],[99999.5],[100001],['99999'],new Array(1)]){
  assert.deepEqual(await backend.send(request),{ok:false,code:'INVALID_RATE_CONTEXT'});
 }
 history=[0,99999];
 assert.equal((await backend.send(request)).ok,true);
});

test('incomplete emoji are rejected before storage while complete pairs fit the text limit',async()=>{
 let calls=0;
 const store=fakeStore();
 const backend=createMessageBackend({enabled:true,clock:()=>10000,store:{
  transactMessage(args){calls++;return store.transactMessage(args);}
 }});
 const send=text=>backend.send({...request,message:{type:'text',text}});
 for(const text of ['end\uD83D','\uDCC5start','a\uD83Db','\uDCC5\uD83D']){
  assert.deepEqual(await send(text),{ok:false,code:'INVALID_TEXT'});
 }
 assert.equal(calls,0);
 const full='a'.repeat(3998)+'\u{1F4C5}';
 assert.equal((await send(full)).record.text,full);
 assert.equal(calls,1);
});

test('a fresh message acknowledgement must match the transaction timestamp',async()=>{
 const store=fakeStore(),transact=store.transactMessage.bind(store);
 let shifted=true;
 store.transactMessage=async args=>{
  const result=await transact(args);
  if(!shifted)return result;
  return {...result,record:{...result.record,createdAtMs:args.now-1}};
 };
 let now=2000;
 const backend=createMessageBackend({store,enabled:true,clock:()=>now});
 assert.deepEqual(await backend.send(request),{ok:false,code:'REQUEST_CONFLICT'});
 shifted=false;
 now++;
 const retry=await backend.send(request);
 assert.equal(retry.duplicate,true);
 assert.equal(retry.record.createdAtMs,2000);
 assert.equal(store.messages.size,1);
});
