'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const {createSlotQueue}=require('../backend/isolated-slot-queue.cjs');
const slot={action:'create',businessId:'one',staffId:'a',date:'2027-01-01',startTime:'09:00'};

test('same-slot contenders run their own work even after failure and release the queue',async()=>{
 const queue=createSlotQueue(),events=[];
 let release;
 const first=queue(slot,async waited=>{
  assert.equal(waited,false);
  await new Promise(resolve=>{release=resolve;});
  throw Error('rejected');
 });
 const second=queue({...slot,serviceId:'other'},async waited=>{events.push(2);return waited;});
 const third=queue(slot,async waited=>{events.push(3);return waited;});
 assert.deepEqual(events,[]);
 release();
 await assert.rejects(first,/rejected/);
 assert.deepEqual(await Promise.all([second,third]),[true,true]);
 assert.deepEqual(events,[2,3]);
 assert.equal(await queue(slot,async waited=>waited),false);
});

test('unrelated slots, independent handlers and non-create actions never wait for a create',async()=>{
 const queue=createSlotQueue();
 let release;
 const first=queue(slot,()=>new Promise(resolve=>{release=resolve;}));
 try{
  for(const change of [{businessId:'two'},{staffId:'b'},{startTime:'09:15'},
                       {date:'2027-01-02'},{action:'cancel'},{action:'reschedule'}]){
   assert.equal(await queue({...slot,...change},async waited=>waited),false);
  }
  assert.equal(await createSlotQueue()(slot,async waited=>waited),false);
 }finally{release();await first;}
});

test('a stalled predecessor cannot suppress the next transaction or its identity recheck',async t=>{
 t.mock.timers.enable({apis:['setTimeout']});
 const queue=createSlotQueue();
 let release,started=false;
 const first=queue(slot,()=>new Promise(resolve=>{release=resolve;}));
 const second=queue(slot,async waited=>{started=true;return waited;});
 t.mock.timers.tick(999);
 await Promise.resolve();
 assert.equal(started,false);
 t.mock.timers.tick(1);
 assert.equal(await second,true);
 release();
 await first;
 assert.equal(await queue(slot,async waited=>waited),false);
});

test('a timed-out contender finishing first cannot hide a still-running slot holder',async t=>{
 t.mock.timers.enable({apis:['setTimeout']});
 const queue=createSlotQueue();
 let release;
 const first=queue(slot,()=>new Promise(resolve=>{release=resolve;}));
 const second=queue(slot,async waited=>{
  assert.equal(waited,true);
  throw Error('Synthetic rejection');
 });
 t.mock.timers.tick(1000);
 await assert.rejects(second,/Synthetic rejection/);
 const starts=[];
 const third=queue(slot,async waited=>{starts.push('third');return waited;});
 try{
  t.mock.timers.tick(999);
  await Promise.resolve();
  assert.deepEqual(starts,[]);
 }finally{release();await first;}
 assert.equal(await third,true);
 assert.deepEqual(starts,['third']);
 assert.equal(await queue(slot,async waited=>waited),false);
});

test('an earlier holder finishing cannot release waiters while a timed-out contender is active',async t=>{
 t.mock.timers.enable({apis:['setTimeout']});
 const queue=createSlotQueue(),starts=[];
 let releaseFirst,releaseSecond;
 const first=queue(slot,()=>new Promise(resolve=>{releaseFirst=resolve;}));
 const second=queue(slot,async waited=>{
  assert.equal(waited,true);
  starts.push('second');
  await new Promise(resolve=>{releaseSecond=resolve;});
 });
 t.mock.timers.tick(1000);
 await new Promise(resolve=>setImmediate(resolve));
 const third=queue(slot,async waited=>{starts.push('third');return waited;});
 const fourth=queue(slot,async waited=>{starts.push('fourth');return waited;});
 releaseFirst();
 await first;
 await new Promise(resolve=>setImmediate(resolve));
 assert.deepEqual(starts,['second']);
 releaseSecond();
 await second;
 assert.deepEqual(await Promise.all([third,fourth]),[true,true]);
 assert.deepEqual(starts,['second','third','fourth']);
 assert.equal(await queue(slot,async waited=>waited),false);
});
