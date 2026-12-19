'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const {reconcileShop,checkRecovery}=require('./booking-burst-integrity.cjs');
const {requestKey,locks}=require('../backend/booking-lock-contract.cjs');
const doc=(id,value)=>({id,data:()=>value});

function fingerprint(receipt,date,startMinute){
 const {businessId,actorId,requestId,appointmentId}=receipt;
 const startTime=new Date(startMinute*60000).toISOString().slice(11,16);
 const request={businessId,actorId,requestId,appointmentId,action:'create',expectedRevision:0,
  serviceId:'cut',staffId:'staff',date,startTime};
 return require('node:crypto').createHash('sha256').update(JSON.stringify(request)).digest('hex');
}

function fixture(width=10){
 const shop=width-1,businessId='synthetic-shop',date='2027-01-07';
 const users=Array.from({length:width*10},(_,i)=>({uid:'customer-'+i}));
 const rows={shop,width,businessId,date,users,winners:new Map(),appointments:[],requests:[],locks:[]};
 for(let slot=0;slot<5;slot++){
  const i=shop+width*(slot+(slot%2)*5),actorId=users[i].uid,id='load-'+i;
  const startMinute=540+30*slot,endMinute=startMinute+30;
  rows.appointments.push(doc(id,{id,businessId,date,startMinute,endMinute,customerUid:actorId,
   status:'confirmed',revision:1,staffId:'staff',serviceId:'cut',durationMinutes:30,price:20}));
  const receipt={receiptVersion:1,appointmentId:id,accepted:true,status:'accepted',businessId,actorId,requestId:id,revision:1};
  rows.winners.set(i,receipt);
  rows.requests.push(doc(requestKey(businessId,actorId,id),{result:{...receipt},fingerprint:fingerprint(receipt,date,startMinute)}));
  for(const key of locks('staff',date,startMinute,endMinute))rows.locks.push(doc(key,{businessId,appointmentId:id}));
 }
 return rows;
}

test('burst reconciliation accepts either contender and arbitrary document order',()=>{
 for(const width of [10,50,100]){
  const rows=fixture(width);
  rows.locks.reverse();
  rows.appointments.reverse();
  reconcileShop(rows);
 }
});
test('equal receipt counts cannot hide wrong request scope, revision or client acknowledgement',()=>{
 for(const change of [r=>r.requests[1].id=r.requests[0].id,r=>r.requests[1].data().result.revision++,
  r=>r.winners.values().next().value.actorId='other']){
  const rows=fixture();change(rows);
  assert.throws(()=>reconcileShop(rows),assert.AssertionError);
 }
});
test('equal lock counts cannot hide wrong slot owners, foreign locks or missing intervals',()=>{
 for(const change of [r=>r.locks[1].id=r.locks[0].id,r=>r.locks[0].data().businessId='other',
  r=>r.locks[0].data().appointmentId=r.appointments[1].id,r=>r.appointments[0].data().endMinute++]){
  const rows=fixture();change(rows);
  assert.throws(()=>reconcileShop(rows),assert.AssertionError);
 }
});

function recovery(){
 const rows=fixture(),{businessId,date}=rows;
 const before={appointments:new Map(),bookingRequests:new Map(),bookingLocks:new Map()};
 for(const [collection,docs] of [[before.appointments,rows.appointments],
  [before.bookingRequests,rows.requests],[before.bookingLocks,rows.locks]]){
  for(const item of docs)collection.set(item.id,item.data());
 }
 const after=structuredClone(before);
 const id='post-burst-recovery',actorId='customer-9';
 const receipt={receiptVersion:1,appointmentId:id,accepted:true,status:'accepted',businessId,actorId,requestId:id,revision:1};
 after.appointments.set(id,{...rows.appointments[0].data(),id,startMinute:900,endMinute:930});
 const key=requestKey(businessId,actorId,id);
 after.bookingRequests.set(key,{result:{...receipt},fingerprint:fingerprint(receipt,date,900)});
 for(const lock of locks('staff',date,900,930))after.bookingLocks.set(lock,{appointmentId:id,businessId});
 return {after,key,check:()=>checkRecovery(before,after,receipt,businessId,actorId,date)};
}

test('post-burst booking adds exactly one complete visit without disturbing earlier wins',()=>{
 recovery().check();
 for(const change of [
  r=>r.after.appointments.get('load-9').revision++,
  r=>r.after.bookingRequests.get(r.key).result.actorId='other',
  r=>r.after.bookingLocks.get('staff_2027-01-07_1515').appointmentId='load-9',
  r=>r.after.appointments.get('post-burst-recovery').customerUid='other',
  r=>r.after.bookingLocks.set('extra',{})
 ]){
  const r=recovery();change(r);
  assert.throws(r.check,assert.AssertionError);
 }
});

test('a correct receipt with a missing or swapped replay fingerprint fails reconciliation',()=>{
 const rows=fixture();
 const first=rows.requests[0].data(),second=rows.requests[1].data();
 first.fingerprint=second.fingerprint;
 assert.throws(()=>reconcileShop(rows),/replay fingerprint/);
 const r=recovery();
 delete r.after.bookingRequests.get(r.key).fingerprint;
 assert.throws(r.check,/replay fingerprint/);
});
