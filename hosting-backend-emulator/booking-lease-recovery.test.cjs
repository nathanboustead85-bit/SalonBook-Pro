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
