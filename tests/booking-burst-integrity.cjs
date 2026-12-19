'use strict';
// Read-only checks for the ten-contenders-per-business emulator fixtures.
const assert=require('node:assert/strict');
const {requestKey}=require('../backend/booking-lock-contract.cjs');

// A matching receipt alone cannot prove a retry will find the same command.
function checkStoredRequest(stored,expected,date,minute){
 assert.deepEqual(stored?.result,expected,'Unexpected stored receipt');
 const {businessId,actorId,appointmentId,requestId}=expected;
 const startTime=String(Math.floor(minute/60)).padStart(2,'0')+':'+String(minute%60).padStart(2,'0');
 const command=require('../sync/customer-contract.cjs').prepareCustomerRequest(
  {verified:true,uid:actorId},businessId,
  {action:'create',appointmentId,expectedRevision:0,serviceId:'cut',staffId:'staff',date,startTime},requestId);
 const digest=require('node:crypto').createHash('sha256').update(JSON.stringify(command)).digest('hex');
 assert.ok(stored.fingerprint===digest,'Unexpected replay fingerprint');
}

function reconcileShop({businessId,date,width,shop,users,winners,appointments,requests,locks}){
 assert.equal(appointments.length,5);
 assert.equal(requests.length,5);
 assert.equal(locks.length,10);
 const slots=new Set();
 const pending=new Map(requests.map(doc=>[doc.id,doc.data()]));
 const occupied=new Map(locks.map(doc=>[doc.id,doc.data()]));
 for(const doc of appointments){
  const i=Number(doc.id.slice(5));
  assert.ok(Number.isSafeInteger(i)&&i>=0&&i<width*10&&i%width===shop);
  const id='load-'+i,actorId=users[i].uid;
  assert.equal(doc.id,id);
  const startMinute=540+30*(Math.floor(i/width)%5);
  assert.ok(!slots.has(startMinute),'Duplicate booking slot');
  slots.add(startMinute);
  const visit=doc.data();
  for(const [field,value] of Object.entries({id,businessId,customerUid:actorId,date,startMinute,
   endMinute:startMinute+30,staffId:'staff',serviceId:'cut',durationMinutes:30,price:20,status:'confirmed',revision:1})){
   assert.equal(visit[field],value,'Unexpected visit '+field);
  }
  const expected={receiptVersion:1,appointmentId:id,accepted:true,status:'accepted',
   businessId,actorId,requestId:id,revision:1};
  assert.deepEqual(winners.get(i),expected,'Unexpected client receipt');
  const key=requestKey(businessId,actorId,id);
  checkStoredRequest(pending.get(key),expected,date,startMinute);
  pending.delete(key);
  for(const minute of [startMinute,startMinute+15]){
   const time=String(Math.floor(minute/60)).padStart(2,'0')+String(minute%60).padStart(2,'0');
   const lock='staff_'+date+'_'+time;
   assert.equal(occupied.get(lock)?.businessId,businessId,'Wrong business or missing lock');
   assert.equal(occupied.get(lock).appointmentId,id,'Wrong slot owner');
   occupied.delete(lock);
  }
 }
 assert.equal(pending.size,0);
 assert.equal(occupied.size,0);
}

async function reconcileBurst(roots,users,ok,date,documents){
 const winners=new Map(ok.map(row=>[row.i,row.receipt]));
 assert.equal(winners.size,roots.length*5);
 assert.equal(users.length,roots.length*10);
 for(const [shop,root] of roots.entries()){
  const {appointments,requests}=documents[shop];
  const locks=(await root.collection('bookingLocks').get()).docs;
  reconcileShop({businessId:root.id,shop,width:roots.length,date,users,winners,appointments,requests,locks});
 }
 console.log(JSON.stringify({reconciledVisits:winners.size,reconciledReceipts:winners.size,reconciledLocks:winners.size*2}));
}
// Compare the complete synthetic collection including update timestamps.
async function captureShop(root){
 const collections=['appointments','bookingRequests','bookingLocks'];
 const rows=await Promise.all(collections.map(async name=>{
  const docs=(await root.collection(name).get()).docs;
  return [name,new Map(docs.map(doc=>[doc.id,doc.data()]))];
 }));
 return Object.fromEntries(rows);
}

function checkRecovery(before,after,receipt,businessId,actorId,date){
 const id='post-burst-recovery';
 const expected={receiptVersion:1,appointmentId:id,accepted:true,status:'accepted',
  businessId,actorId,requestId:id,revision:1};
 assert.deepEqual(receipt,expected);
 function addition(name,keys){
  const remaining=new Map(after[name]);
  for(const key of keys){
   assert.ok(!before[name].has(key)&&remaining.has(key),'Missing new '+name+' entry');
   remaining.delete(key);
  }
  assert.deepEqual(remaining,before[name],'Existing '+name+' changed during recovery');
 }
 const key=requestKey(businessId,actorId,id);
 const slots=['1500','1515'].map(time=>'staff_'+date+'_'+time);
 addition('appointments',[id]);
 addition('bookingRequests',[key]);
 addition('bookingLocks',slots);
 const visit=after.appointments.get(id);
 for(const [field,value] of Object.entries({id,businessId,customerUid:actorId,date,startMinute:900,
  endMinute:930,staffId:'staff',serviceId:'cut',durationMinutes:30,price:20,status:'confirmed',revision:1})){
  assert.equal(visit[field],value,'Unexpected recovery visit '+field);
 }
 checkStoredRequest(after.bookingRequests.get(key),receipt,date,900);
 for(const slot of slots){
  const lock=after.bookingLocks.get(slot);
  assert.equal(lock.businessId,businessId);
  assert.equal(lock.appointmentId,id);
 }
}

async function verifyRecovery({server,roots,users,winner,date,active}){
 assert.equal(active,0);
 assert.equal(server.address().address,'127.0.0.1');
 const {prepareCustomerRequest}=require('../sync/customer-contract.cjs');
 const user=users[winner.i],root=roots[winner.i%roots.length];
 const slot=Math.floor(winner.i/roots.length)%5;
 const time=String(9+Math.floor(slot/2)).padStart(2,'0')+':'+(slot%2?'30':'00');
 async function send(id,startTime){
  const body=prepareCustomerRequest({verified:true,uid:user.uid},root.id,{action:'create',
   appointmentId:id,expectedRevision:0,serviceId:'cut',staffId:'staff',date,startTime},id);
  const start=performance.now();
  const response=await fetch('http://127.0.0.1:'+server.address().port+'/booking',{
   method:'POST',headers:{'Content-Type':'application/json',Authorization:'Bearer '+user.token},
   body:JSON.stringify(body),redirect:'error',signal:AbortSignal.timeout(60000)});
  assert.equal(response.status,200);
  return {receipt:await response.json(),ms:performance.now()-start};
 }
 const before=await captureShop(root);
 assert.equal(before.appointments.size,5);
 assert.equal(before.bookingRequests.size,5);
 assert.equal(before.bookingLocks.size,10);
 const replay=await send('load-'+winner.i,time);
 assert.deepEqual(replay.receipt,winner.receipt);
 assert.deepEqual(await captureShop(root),before,'Replay changed stored state');
 const fresh=await send('post-burst-recovery','15:00');
 const after=await captureShop(root);
 assert.equal(after.appointments.size,6);
 assert.equal(after.bookingRequests.size,6);
 assert.equal(after.bookingLocks.size,12);
 checkRecovery(before,after,fresh.receipt,root.id,user.uid,date);
 console.log(JSON.stringify({recoveryReplayMs:replay.ms,recoveryNewBookingMs:fresh.ms}));
}
module.exports={reconcileShop,reconcileBurst,checkRecovery,verifyRecovery};
