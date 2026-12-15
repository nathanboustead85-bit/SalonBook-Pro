'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const {withLease}=require('./booking-lease.cjs');

function fixture({expired=true,version='original',cleanupError}={}){
  let attempts=0;
  const deletes=[];
  const ref={
    async create(){
      attempts++;
      if(expired&&attempts===1)throw Object.assign(Error('occupied'),{code:6});
      return {writeTime:'ours'};
    },
    async get(){return {exists:true,updateTime:version,data:()=>({expiresAt:0})};},
    async delete({lastUpdateTime}){
      deletes.push(lastUpdateTime);
      if(cleanupError)throw Object.assign(Error('cleanup'),{code:cleanupError});
    }
  };
  const db={collection:()=>({doc:()=>ref})};
  return {deletes,attempts:()=>attempts,run:fn=>withLease(db,'sample',fn)};
}

test('expired lease cleanup failure stops before a second acquisition',async()=>{
  const f=fixture({cleanupError:14});
  await assert.rejects(f.run(()=>assert.fail('ran work')),/cleanup unavailable/);
  assert.equal(f.attempts(),1);
  assert.deepEqual(f.deletes,['original']);
});
test('missing version never permits an unconditional delete',async()=>{
  const f=fixture({version:null});
  await assert.rejects(f.run(()=>assert.fail('ran work')),/cleanup unavailable/);
  assert.deepEqual(f.deletes,[]);
});
test('lost cleanup race requires fresh acquisition and preserves replacement',async()=>{
  for(const cleanupError of [5,9,'FAILED_PRECONDITION','NOT_FOUND']){
    const f=fixture({cleanupError});
    let calls=0;
    assert.equal(await f.run(()=>++calls),1);
    assert.equal(f.attempts(),2);
    assert.deepEqual(f.deletes,['original','ours']);
  }
});
test('failed final cleanup preserves both success and original operation error',async()=>{
  const f=fixture({expired:false,cleanupError:14});
  assert.equal(await f.run(()=>42),42);
  await assert.rejects(f.run(()=>{throw Error('operation failed');}),/operation failed/);
  assert.deepEqual(f.deletes,['ours','ours']);
});

test('lease contention only confirms conflicts on a fresh read-only snapshot',async()=>{
  const {confirmConflict}=require('./confirm-conflict.cjs');
  const abort=Object.assign(Error('contention'),{code:10});
  let reads=0,writes=0;
  const ref={create:async()=>{throw abort;}};
  const db={
    collection:()=>({doc:()=>ref}),
    runTransaction:async(work,options)=>{
      assert.equal(options.readOnly,true);
      reads++;
      return work({get:async()=>true,create:()=>{writes++;}});
    }
  };
  const attempt=work=>withLease(db,'sample',()=>{writes++;},
    error=>confirmConflict(db,work,error));
  const conflict=await attempt(async(tx,checking)=>{
    assert.equal(checking,true);
    assert.equal(tx.create,undefined);
    assert.ok(await tx.get(ref));
    return {status:409};
  });
  assert.deepEqual(conflict,{status:409});
  for(const status of [200,201,403,503]){
    await assert.rejects(attempt(()=>({status})),error=>error===abort);
  }
  await assert.rejects(attempt(tx=>tx.create()),error=>error===abort);
  assert.equal(reads,6);
  assert.equal(writes,0);
  ref.create=async()=>{throw Object.assign(Error('unavailable'),{code:14});};
  await assert.rejects(attempt(()=>({status:409})),/unavailable/);
  assert.equal(reads,6);
});

test('an occupied lease reaching its deadline performs no writes or cleanup',async t=>{
  let clock=1000,checks=0;
  t.mock.method(Date,'now',()=>clock);
  const ref={
    create:async()=>{throw Object.assign(Error('occupied'),{code:6});},
    get:async()=>{clock+=8500;return {exists:true,data:()=>({expiresAt:31000})};},
    delete:async()=>assert.fail('active lease deleted')
  };
  const db={collection:()=>({doc:()=>ref})};
  const result=await withLease(db,'sample',()=>assert.fail('write attempted'),error=>{
    assert.match(error.message,/Busy booking emulator/);
    checks++;
    return {status:409};
  });
  assert.equal(result.status,409);
  assert.equal(checks,1);
});

test('a slow winner can release its lease before the final read-only conflict check',async t=>{
  let clock=1000,reads=0,creates=0;
  t.mock.method(Date,'now',()=>clock);
  const ref={
    create:async()=>{creates++;throw Object.assign(Error('occupied'),{code:6});},
    get:async()=>{
      if(++reads===1){clock+=8500;return {exists:true,data:()=>({expiresAt:31000})};}
      clock+=3000;
      return {exists:false};
    },
    delete:async()=>assert.fail('deleted another booking lease')
  };
  const db={collection:()=>({doc:()=>ref})};
  const result=await withLease(db,'sample',()=>assert.fail('attempted a write'),
    ()=>({status:reads===2?409:503}));
  assert.equal(result.status,409);
  assert.equal(creates,1);
  assert.equal(reads,2);
});
