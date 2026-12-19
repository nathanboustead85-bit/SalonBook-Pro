const {test,after}=require("node:test");const a=require("node:assert/strict");const {initializeApp,deleteApp}=require("firebase-admin/app");const {getAuth}=require("firebase-admin/auth");const {getFirestore,FieldValue}=require("firebase-admin/firestore");const {createHandler}=require("../backend/integration-booking-handler.cjs");
const host=process.env.FIREBASE_AUTH_EMULATOR_HOST;if(!/^127\.0\.0\.1:\d+$/.test(host||"")||!/^127\.0\.0\.1:\d+$/.test(process.env.FIRESTORE_EMULATOR_HOST||"")||process.env.GCLOUD_PROJECT!=="demo-boustio")throw Error("Isolated emulators required");
const app=initializeApp({projectId:"demo-boustio"}),auth=getAuth(app),db=getFirestore(app);after(()=>deleteApp(app));
test("authenticated handler reschedules and reconciles competing customer bookings",async t=>{const password="TestOnly123!",login=async email=>{const u=await auth.createUser({email,password,emailVerified:true});const r=await fetch("http://"+host+"/identitytoolkit.googleapis.com/v1/accounts:signInWithPassword?key=fake-api-key",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({email,password,returnSecureToken:true})});a.ok(r.ok);return {uid:u.uid,header:"Bearer "+(await r.json()).idToken};};const owner=await login("move-owner@example.test"),customer=await login("move-customer@example.test"),b=owner.uid,date=new Date(Date.now()+3*86400000).toISOString().slice(0,10),day=["sunday","monday","tuesday","wednesday","thursday","friday","saturday"][new Date(date+"T12:00:00Z").getUTCDay()],root=db.collection("businesses").doc(b);
await root.collection("catalogue").doc("current").set({schemaVersion:1,business:{ownerUid:b,published:true,acceptingBookings:true},services:[{id:"cut",name:"Cut",active:true,durationMinutes:30,price:20}],staff:[{id:"staff",name:"Staff",active:true,serviceIds:["cut"],weeklySchedule:{[day]:{open:"09:00",close:"17:00"}}}]});
const handle=createHandler({db,auth,serverTimestamp:FieldValue.serverTimestamp}),draft={action:"create",businessId:b,appointmentId:"booking",requestId:"create",expectedRevision:0,serviceId:"cut",staffId:"staff",date,startTime:"09:00",actorId:b,price:1};
await a.rejects(handle("Bearer invalid",draft),/Unauthenticated/);const receipt=await handle(customer.header,draft);a.deepEqual(receipt,{receiptVersion:1,appointmentId:"booking",accepted:true,status:"accepted",businessId:b,actorId:customer.uid,requestId:"create",revision:1});a.deepEqual(await handle(customer.header,{...draft,price:999,actorId:"spoof"}),receipt);await a.rejects(handle(customer.header,{...draft,appointmentId:"different"}),/Request key reused/);const record=(await root.collection("appointments").doc("booking").get()).data();a.equal(record.customerUid,customer.uid);a.equal(record.price,20);
const move={...draft,action:"reschedule",requestId:"move",expectedRevision:1,startTime:"10:00"};
await handle(owner.header,{...draft,appointmentId:"other",requestId:"other",startTime:"10:00"});
await a.rejects(handle(customer.header,move),/Denied/);await a.rejects(handle(owner.header,move),/Occupied/);
a.equal((await root.collection("appointments").doc("booking").get()).data().startMinute,540);a.equal((await root.collection("bookingLocks").get()).size,4);
const available={...move,startTime:"11:00"};const moved=await handle(owner.header,available);a.equal(moved.revision,2);a.deepEqual(await handle(owner.header,available),moved);await a.rejects(handle(owner.header,{...available,requestId:"stale"}),/Stale/);
const updated=(await root.collection("appointments").doc("booking").get()).data();a.equal(updated.startMinute,660);a.equal(updated.customerUid,customer.uid);a.equal(updated.price,20);a.equal((await root.collection("bookingLocks").get()).size,4);a.equal((await root.collection("bookingRequests").get()).size,3);

await t.test('a retry reconciles the original receipt even after the visit moves',async()=>{
 const {requestKey}=require('../backend/booking-lock-contract.cjs');
 const ref=root.collection('bookingRequests').doc(requestKey(b,customer.uid,draft.requestId));
 const saved=(await ref.get()).data();
 const visit=root.collection('appointments').doc(draft.appointmentId);
 const snapshot=await visit.get();
 a.equal(snapshot.data().revision,2);
 a.deepEqual(await handle(customer.header,draft),receipt);
 try{
  for(const patch of [{appointmentId:'other'},{revision:2},{actorId:b},{businessId:'other'},
                      {requestId:'move'},{accepted:false},{status:'cancelled'},{unexpected:'extra'}]){
   await ref.set({...saved,result:{...saved.result,...patch}});
   const before=await ref.get();
   await a.rejects(handle(customer.header,draft),/Receipt mismatch/);
   a.ok(before.updateTime.isEqual((await ref.get()).updateTime));
   a.ok(snapshot.updateTime.isEqual((await visit.get()).updateTime));
  }
 }finally{await ref.set(saved);}
 a.deepEqual(await handle(customer.header,draft),receipt);
 a.deepEqual(await handle(owner.header,available),moved);
});

// Race through both a shared handler and independent handlers. The latter
// cannot coordinate locally and must still rely on the Firestore locks.
for(const [i,other] of [handle,createHandler({db,auth,serverTimestamp:FieldValue.serverTimestamp})].entries()){
 const attempt=(handler,id)=>handler(customer.header,{...draft,actorId:customer.uid,
  startTime:i?'13:00':'12:00',appointmentId:id,requestId:id});
 const results=await Promise.allSettled([attempt(handle,'a'+i),attempt(other,'b'+i)]);
 const accepted=results.filter(x=>x.status==='fulfilled');
 const rejected=results.filter(x=>x.status==='rejected');
 a.equal(accepted.length,1);
 a.equal(rejected.length,1);
 a.match(rejected[0].reason.message,/Occupied/);
 const winner=accepted[0].value;
 a.deepEqual(await attempt(other,winner.appointmentId),winner);
 a.equal((await root.collection('appointments').get()).size,3+i);
 a.equal((await root.collection('bookingRequests').get()).size,4+i);
 a.equal((await root.collection('bookingLocks').get()).size,6+2*i);
}

await t.test('overlapping starts on separate handlers retain only the winner and permit an adjacent visit',async()=>{
 const other=await login('overlap-customer@example.test');
 const independent=createHandler({db,auth,serverTimestamp:FieldValue.serverTimestamp});
 const attempts=[customer,other].map((user,i)=>({
  user,body:{...draft,actorId:user.uid,appointmentId:'overlap-'+i,requestId:'overlap-'+i,startTime:i?'14:15':'14:00'}
 }));
 const results=await Promise.allSettled(attempts.map(({user,body},i)=>(i?independent:handle)(user.header,body)));
 const winner=results.findIndex(x=>x.status==='fulfilled');
 a.notEqual(winner,-1);
 const lost=results[1-winner];
 a.equal(lost.status,'rejected');
 a.match(lost.reason.message,/Occupied/);
 const {user,body}=attempts[winner];
 a.deepEqual(await (winner?handle:independent)(user.header,body),results[winner].value);
 const loser=attempts[1-winner];
 const visits=root.collection('appointments');
 a.equal((await visits.doc(loser.body.appointmentId).get()).exists,false);
 const saved=(await visits.doc(body.appointmentId).get()).data();
 a.equal(saved.customerUid,user.uid);
 a.equal(saved.startMinute,840+15*winner);
 const ownedLocks=(await root.collection('bookingLocks').get()).docs
  .filter(doc=>doc.data().appointmentId===body.appointmentId).map(doc=>doc.id).sort();
 const prefix='staff_'+date+'_';
 a.deepEqual(ownedLocks,(winner?['1415','1430']:['1400','1415']).map(k=>prefix+k));
 a.equal((await visits.get()).size,5);
 a.equal((await root.collection('bookingRequests').get()).size,6);
 a.equal((await root.collection('bookingLocks').get()).size,10);
 const adjacent={...loser.body,startTime:winner?'14:45':'14:30'};
 const accepted=await independent(loser.user.header,adjacent);
 a.equal(accepted.accepted,true);
 a.equal((await visits.doc(adjacent.appointmentId).get()).data().startMinute,saved.endMinute);
 a.equal((await visits.get()).size,6);
 a.equal((await root.collection('bookingRequests').get()).size,7);
 a.equal((await root.collection('bookingLocks').get()).size,12);
});
 const collections=['appointments','bookingRequests','bookingLocks'];
 const inventory=()=>Promise.all(collections.map(async name=>{
  const rows=await root.collection(name).get();
  return Object.fromEntries(rows.docs.map(doc=>[doc.id,doc.data()]));
 }));

await t.test('two clients reconcile duplicate submissions, changed slots and reused appointment IDs',async t=>{
 const second=initializeApp({projectId:'demo-boustio'},'independent-retry');
 t.after(()=>deleteApp(second));
 const clients=[db,getFirestore(second)].map(client=>createHandler({
  db:client,auth,strictActor:true,serverTimestamp:FieldValue.serverTimestamp
 }));
 const nextWeek=new Date(Date.parse(date+'T12:00:00Z')+7*86400000).toISOString().slice(0,10);
 const {requestKey}=require('../backend/booking-lock-contract.cjs');
 for(const [name,hours,denial] of [
  ['repeat',[9,9],null],
  ['changed-slot',[10,11],/Request key reused/],
  ['duplicate-id',[12,13],/Invalid or existing appointment/]
 ]){
  const before=await inventory();
  const commands=hours.map((hour,i)=>({...draft,actorId:customer.uid,date:nextWeek,
   appointmentId:name,requestId:name==='duplicate-id'?name+i:name,
   startTime:String(hour).padStart(2,'0')+':00'}));
  const send=(client,i)=>clients[client](customer.header,commands[i]);
  const outcomes=await Promise.allSettled([send(0,0),send(1,1)]);
  const winner=outcomes.findIndex(r=>r.status==='fulfilled');
  a.notEqual(winner,-1,name);
  const other=outcomes[1-winner],receipt=outcomes[winner].value;
  if(denial){
   a.equal(other.status,'rejected');
   a.match(other.reason.message,denial);
  }else{
   a.equal(other.status,'fulfilled');
   a.deepEqual(other.value,receipt);
  }
  const saved=await inventory();
  const key=requestKey(b,customer.uid,commands[winner].requestId);
  const prefix='staff_'+nextWeek+'_'+String(hours[winner]).padStart(2,'0');
  const additions=[[name],[key],[prefix+'00',prefix+'15']];
  saved.forEach((rows,i)=>{
   a.deepEqual(Object.keys(rows).filter(id=>!Object.hasOwn(before[i],id)).sort(),additions[i]);
   for(const [id,data] of Object.entries(before[i]))a.deepEqual(rows[id],data);
  });
  a.equal(saved[0][name].startMinute,hours[winner]*60);
  a.equal(saved[0][name].customerUid,customer.uid);
  a.deepEqual(saved[1][key].result,receipt);
  for(const id of additions[2])a.equal(saved[2][id].appointmentId,name);
  // Recover through the other client, regardless of which transaction committed.
  a.deepEqual(await send(1-winner,winner),receipt);
  if(denial)await a.rejects(send(winner,1-winner),denial);
  a.deepEqual(await inventory(),saved);
 }
});

await t.test('queued verification interruption leaves no partial booking and a verified retry commits once',{timeout:15000},async()=>{
 const before=await inventory();
 const waiting={...draft,actorId:customer.uid,startTime:'16:00',appointmentId:'retry-visit',requestId:'retry-request'};
 let enter,release,queued;
 const started=new Promise(resolve=>{enter=resolve;});
 const blocked=new Promise(resolve=>{release=resolve;});
 const checked=new Promise(resolve=>{queued=resolve;});
 let transactions=0,checks=0;
 const store={projectId:db.projectId,collection:db.collection.bind(db),async runTransaction(...args){
  if(++transactions===1){
   enter();
   await blocked;
   throw Error('Synthetic predecessor interruption');
  }
  return db.runTransaction(...args);
 }};
 const verifier={app,async verifyIdToken(token,checkRevoked){
  a.equal(checkRevoked,true);
  const identity=await auth.verifyIdToken(token,checkRevoked);
  if(++checks===2)queued();
  if(checks===3)throw Error('Synthetic verification interruption');
  return identity;
 }};
 const attempt=createHandler({db:store,auth:verifier,serverTimestamp:FieldValue.serverTimestamp,strictActor:true});
 const predecessor=a.rejects(attempt(customer.header,{...waiting,appointmentId:'held',requestId:'held'}),/predecessor interruption/);
 await started;
 const denied=a.rejects(attempt(customer.header,waiting),/Unauthenticated/);
 await checked;
 await new Promise(resolve=>setImmediate(resolve));
 release();
 await Promise.all([predecessor,denied]);
 a.equal(transactions,1);
 a.equal(checks,3);
 a.deepEqual(await inventory(),before);
 const receipt=await attempt(customer.header,waiting);
 a.equal(receipt.accepted,true);
 a.equal(receipt.appointmentId,waiting.appointmentId);
 const after=await inventory();
 for(const [i,rows] of after.entries()){
  a.equal(Object.keys(rows).length,Object.keys(before[i]).length+[1,1,2][i]);
  for(const [id,data] of Object.entries(before[i]))a.deepEqual(rows[id],data);
 }
 a.equal(after[0][waiting.appointmentId].customerUid,customer.uid);
 a.deepEqual(await attempt(customer.header,waiting),receipt);
 a.equal(checks,5);
 a.deepEqual(await inventory(),after);
});

await t.test('owner changes reject a shortened appointment without stranding trailing locks',async()=>{
 const visit=root.collection('appointments').doc('other');
 const original=(await visit.get()).data();
 a.equal(original.durationMinutes,30);
 const change={...move,appointmentId:'other',startTime:'09:30',requestId:'repair-move'};
 const cancel={...change,action:'cancel',requestId:'repair-cancel'};
 for(const patch of [{endMinute:original.startMinute+15},{durationMinutes:15},{durationMinutes:null}]){
  await visit.set({...original,...patch});
  const before=await inventory();
  for(const command of [change,cancel]){
   await a.rejects(handle(owner.header,command),/Invalid stored duration/);
   a.deepEqual(await inventory(),before);
  }
 }
 // Repair only this disposable fixture. The failed requests must not consume either key.
 await visit.set(original);
 const moved=await handle(owner.header,change);
 a.equal(moved.revision,2);
 const occupied=async()=>Object.entries((await inventory())[2])
  .filter(([,lock])=>lock.appointmentId==='other').map(([key])=>key).sort();
 a.deepEqual(await occupied(),['staff_'+date+'_0930','staff_'+date+'_0945']);
 const cancelled=await handle(owner.header,{...cancel,expectedRevision:2});
 a.equal(cancelled.revision,3);
 a.deepEqual(await occupied(),[]);
});

await t.test('owner edits stop before revision precision is lost and the final valid move replays',async()=>{
 const last=Number.MAX_SAFE_INTEGER;
 const visit=root.collection('appointments').doc(draft.appointmentId);
 await visit.update({revision:last-1});
 const finalMove={...available,startTime:'09:00',requestId:'last-move',expectedRevision:last-1};
 const result=await handle(owner.header,finalMove);
 a.equal(result.revision,last);
 a.equal((await visit.get()).data().revision,last);
 const snapshot=await inventory();
 for(const action of ['reschedule','cancel']){
  const edit={...available,action,requestId:'overflow-'+action,expectedRevision:last};
  await a.rejects(handle(owner.header,edit),/Invalid revision/);
  a.deepEqual(await inventory(),snapshot);
 }
 a.deepEqual(await handle(owner.header,finalMove),result);
 a.deepEqual(await inventory(),snapshot);
});
});

test('a queued customer must still be verified as the same user before transaction entry',async()=>{
 for(const outcome of ['revoked','unverified','switched']){
  let release,calls=0,checks=0;
  const fakeDb={projectId:'demo-boustio',runTransaction:async()=>{
   calls++;
   a.equal(calls,1);
   await new Promise(resolve=>{release=resolve;});
   return {receiptVersion:1,appointmentId:'visit',accepted:true,status:'accepted',
    businessId:'shop',actorId:'buyer',requestId:'first',revision:1};
  }};
  const fakeAuth={app,verifyIdToken:async(token,checkRevoked)=>{
   a.equal(checkRevoked,true);
   if(++checks===3){
    if(outcome==='revoked')throw Error('revoked');
    return {uid:outcome==='switched'?'new-user':'buyer',email_verified:outcome!=='unverified'};
   }
   return {uid:'buyer',email_verified:true};
  }};
  const handle=createHandler({db:fakeDb,auth:fakeAuth,serverTimestamp:FieldValue.serverTimestamp,strictActor:true});
  const draft={action:'create',actorId:'buyer',businessId:'shop',appointmentId:'visit',requestId:'first',
   expectedRevision:0,serviceId:'cut',staffId:'staff',date:'2027-01-01',startTime:'12:00'};
  const first=handle('Bearer synthetic',draft);
  await new Promise(resolve=>setImmediate(resolve));
  const second=handle('Bearer synthetic',{...draft,requestId:'second'});
  const denied=a.rejects(second,/Denied|Unauthenticated/);
  await new Promise(resolve=>setImmediate(resolve));
  release();
  await Promise.all([first,denied]);
  a.equal(calls,1);
  a.equal(checks,3);
 }
});

test('a failed timeout recheck cannot let a later queued request skip identity verification',async t=>{
 t.mock.timers.enable({apis:['setTimeout']});
 const turn=()=>new Promise(resolve=>setImmediate(resolve));
 let release,transactions=0,checks=0;
 const db={projectId:'demo-boustio',runTransaction:async()=>{
  if(++transactions!==1)throw Error('Unexpected transaction');
  await new Promise(resolve=>{release=resolve;});
  return {receiptVersion:1,appointmentId:'visit',accepted:true,status:'accepted',
   businessId:'shop',actorId:'buyer',requestId:'first',revision:1};
 }};
 const auth={app,verifyIdToken:async(_,checkRevoked)=>{
  a.equal(checkRevoked,true);
  checks++;
  if(checks===3||checks===5)throw Error('Synthetic verification interruption');
  return {uid:'buyer',email_verified:true};
 }};
 const handle=createHandler({db,auth,serverTimestamp:FieldValue.serverTimestamp,strictActor:true});
 const submit=requestId=>handle('Bearer synthetic',{action:'create',actorId:'buyer',businessId:'shop',
  appointmentId:'visit',requestId,expectedRevision:0,serviceId:'cut',staffId:'staff',
  date:'2027-01-01',startTime:'12:00'});
 const first=submit('first');
 await turn();
 const second=a.rejects(submit('second'),/Unauthenticated/);
 await turn();
 t.mock.timers.tick(1000);
 await second;
 const third=a.rejects(submit('third'),/Unauthenticated/);
 try{
  await turn();
  a.equal(checks,4);
  a.equal(transactions,1);
 }finally{release();}
 await Promise.all([first,third]);
 a.equal(checks,5);
 a.equal(transactions,1);
});
