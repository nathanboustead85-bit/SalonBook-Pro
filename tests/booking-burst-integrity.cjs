'use strict';
// Read-only checks for the ten-contenders-per-business emulator fixtures.
const assert=require('node:assert/strict');
const {requestKey}=require('../backend/booking-lock-contract.cjs');

function reconcileShop({businessId,date,width,shop,users,winners,appointments,requests,locks}){
 assert.equal(appointments.length,5);
 assert.equal(requests.length,5);
 assert.equal(locks.length,10);
 const slots=new Set();
 const pending=new Map(requests.map(doc=>[doc.id,doc.data().result]));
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
  assert.deepEqual(pending.get(key),expected,'Unexpected stored receipt');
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
module.exports={reconcileShop,reconcileBurst};
