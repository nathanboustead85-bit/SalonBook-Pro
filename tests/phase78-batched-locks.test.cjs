'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const {createStore}=require('../backend/firestore-booking-store.cjs');
const {executeBooking}=require('../backend/booking-transaction.cjs');

function scenario(owners,alter=rows=>rows,options){
 const saved=process.env.FIRESTORE_EMULATOR_HOST;
 process.env.FIRESTORE_EMULATOR_HOST='127.0.0.1:8080';

 const reads=[],writes=[],singleReads=[];
 const snapshot=ref=>{
  const value=owners.get(ref.id);
  return {ref,exists:owners.has(ref.id),data:()=>value};
 };
 const tx={
  get:async ref=>{singleReads.push(ref.path);return snapshot(ref);},
  getAll:async(...refs)=>{
   reads.push(refs.map(ref=>ref.path));
   return alter(refs.map(snapshot));
  },
  create:ref=>writes.push(['create',ref.path]),
  set:ref=>writes.push(['set',ref.path]),
  delete:ref=>writes.push(['delete',ref.path])
 };
 const node=(path,id)=>({path,id,collection:k=>node(path+'/'+k,k),doc:k=>node(path+'/'+k,k)});
 let store;
 try{store=createStore({projectId:'demo-boustio',collection:k=>node(k,k),runTransaction:fn=>fn(tx)},()=>0,options);}finally{
  if(saved===undefined)delete process.env.FIRESTORE_EMULATOR_HOST;
  else process.env.FIRESTORE_EMULATOR_HOST=saved;
 }
 const run=()=>executeBooking({store,businessId:'shop',actorId:'owner',key:'move',fingerprint:'a'.repeat(64),
  prepare:async()=>({authorized:true,available:true,revisionValid:true,appointmentId:'visit',
   oldLocks:['first','shared'],newLocks:['shared','last'],record:{revision:2}})});
 return {reads,writes,run,store,singleReads};
}
const owned={businessId:'shop',appointmentId:'visit'};
const locks=()=>new Map([['first',owned],['shared',owned]]);

test('a move reads overlapping locks once before releasing and acquiring only changed slots',async()=>{
 const s=scenario(locks());
 await s.run();
 assert.deepEqual(s.reads,[['first','shared','last'].map(k=>'businesses/shop/bookingLocks/'+k)]);
 assert.deepEqual(s.writes.slice(0,2),[['delete','businesses/shop/bookingLocks/first'],['create','businesses/shop/bookingLocks/last']]);
 assert.equal(s.writes.length,4);
});

test('missing, misordered, foreign and occupied lock results prevent every write',async()=>{
 for(const [rows,alter,reason] of [
  [locks(),xs=>xs.slice(1),/Incomplete lock read/],
  [locks(),xs=>xs.reverse(),/Unexpected lock path/],
  [locks().set('shared',{...owned,businessId:'other'}),undefined,/Invalid lock record/],
  [locks().set('last',{...owned,appointmentId:'other'}),undefined,/Occupied/],
  [new Map(),undefined,/Existing lock mismatch/]
 ]){
  const s=scenario(rows,alter);
  await assert.rejects(s.run(),reason);
  assert.deepEqual(s.writes,[]);
 }
});

test('customer creation pairs request and catalogue reads only in the same business and transaction',async()=>{
 const rows=new Map([['request',{result:'receipt'}],['current',{revision:2}]]);
 const {store,reads}=scenario(rows,undefined,{customerCreation:true});
 await store.runTransaction(async tx=>{
  assert.deepEqual(await tx.readRequest('shop','request'),{result:'receipt'});
  rows.set('current',{revision:3});
  assert.deepEqual(await tx.readCatalogue('shop'),{revision:2});
  assert.deepEqual(await tx.readCatalogue('other'),{revision:3});
 });
 assert.deepEqual(reads,[['businesses/shop/bookingRequests/request','businesses/shop/catalogue/current']]);
 await store.runTransaction(async tx=>{
  assert.deepEqual(await tx.readCatalogue('shop'),{revision:3});
  assert.equal(await tx.readRequest('shop','new'),null);
  assert.deepEqual(await tx.readCatalogue('shop'),{revision:3});
 });
 rows.clear();
 await store.runTransaction(async tx=>{
  assert.equal(await tx.readRequest('shop','new'),null);
  rows.set('current',{revision:4});
  assert.equal(await tx.readCatalogue('shop'),null);
 });
});

test('incomplete or reordered customer context aborts before preparation',async()=>{
 for(const alter of [xs=>xs.slice(1),xs=>xs.reverse(),xs=>[xs[0],xs[0]]]){
  const {store,writes}=scenario(new Map(),alter,{customerCreation:true});
  await assert.rejects(store.runTransaction(tx=>tx.readRequest('shop','new')),/Unexpected customer booking context/);
  assert.deepEqual(writes,[]);
 }
});

test('customer appointment and lock reads share a snapshot only for the current transaction and business',async()=>{
 const rows=new Map([['first',owned]]);
 const {store,reads,singleReads}=scenario(rows,undefined,{customerCreation:true});
 await store.runTransaction(async tx=>{
  assert.equal(await tx.readAppointment('shop','new',['first','last']),null);
  rows.clear();
  assert.deepEqual(await tx.readLocks('shop',['first','last']),['visit',null]);
  assert.equal(await tx.readLock('shop','first'),'visit');
  assert.equal(await tx.readLock('other','first'),null);
 });
 assert.deepEqual(reads,[['businesses/shop/appointments/new','businesses/shop/bookingLocks/first','businesses/shop/bookingLocks/last']]);
 assert.deepEqual(singleReads,['businesses/other/bookingLocks/first']);
 await store.runTransaction(async tx=>{
  assert.deepEqual(await tx.readLocks('shop',['first','last']),[null,null]);
 });
 assert.equal(reads.length,2);
});

test('missing, reordered or foreign appointment lock snapshots cannot grant a free slot',async()=>{
 for(const alter of [xs=>xs.slice(0,1),xs=>xs.reverse(),xs=>[xs[0],xs[0]]]){
  const {store}=scenario(new Map(),alter,{customerCreation:true});
  await assert.rejects(store.runTransaction(tx=>tx.readAppointment('shop','new',['first'])),/Unexpected appointment and lock context/);
 }
 const {store}=scenario(new Map([['first',{...owned,businessId:'other'}]]),undefined,{customerCreation:true});
 await store.runTransaction(async tx=>{
  await tx.readAppointment('shop','new',['first']);
  await assert.rejects(tx.readLock('shop','first'),/Invalid lock record/);
 });
});

test('existing appointments remain visible and owner reads stay separate',async()=>{
 for(const customerCreation of [true,false]){
  const {store,reads}=scenario(new Map([['existing',{revision:3}]]),undefined,{customerCreation});
  await store.runTransaction(async tx=>{
   assert.deepEqual(await tx.readAppointment('shop','existing',['first']),{revision:3});
  });
  assert.equal(reads.length,customerCreation?1:0);
 }
});

test('stored duration protects partial slots while legacy visits retain their interval checks',()=>{
 const {existingLocks}=require('../backend/booking-lock-contract.cjs');
 const visit={staffId:'member',date:'2027-01-07',startMinute:540,endMinute:557};
 const keys=['member_2027-01-07_0900','member_2027-01-07_0915'];
 assert.deepEqual(existingLocks(visit),keys);
 assert.deepEqual(existingLocks({...visit,durationMinutes:17}),keys);
 for(const durationMinutes of [15,18,'17',null,undefined]){
  assert.throws(()=>existingLocks({...visit,durationMinutes}),/Invalid stored duration/);
 }
 assert.throws(()=>existingLocks({...visit,endMinute:540}),/Invalid interval/);
});

test('incomplete lock snapshots cannot be treated as free appointment times',async()=>{
 for(const corrupt of [ref=>({ref}),ref=>({ref,exists:0}),ref=>({ref,exists:true,data:()=>undefined})]){
  const s=scenario(locks(),rows=>[rows[0],rows[1],corrupt(rows[2].ref)]);
  await assert.rejects(s.run(),/Incomplete booking snapshot/);
  assert.deepEqual(s.writes,[]);
 }
});

test('an incomplete receipt, catalogue or appointment is never a new booking',async()=>{
 for(const target of ['bookingRequests','catalogue','appointments','bookingLocks']){
  const s=scenario(new Map(),rows=>rows.map(row=>
   row.ref.path.includes('/'+target+'/')?{ref:row.ref}:row
  ),{customerCreation:true});
  await assert.rejects(s.store.runTransaction(async tx=>{
   await tx.readRequest('shop','new');
   await tx.readAppointment('shop','visit',['first']);
   await tx.readLock('shop','first');
   tx.writeAppointment('shop','visit',{revision:0});
  }),/Incomplete booking snapshot/);
  assert.deepEqual(s.writes,[]);
 }
});

test('single reads distinguish an absent document from a missing document body',async()=>{
 const {store,writes}=scenario(new Map([['damaged',undefined]]));
 await store.runTransaction(async tx=>{
  for(const read of [tx.readRequest,tx.readLock,tx.readAppointment]){
   assert.equal(await read('shop','absent'),null);
   await assert.rejects(read('shop','damaged'),/Incomplete booking snapshot/);
  }
 });
 assert.deepEqual(writes,[]);
});
