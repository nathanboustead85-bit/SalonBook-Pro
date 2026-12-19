'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const {createMediaRecovery}=require('../../chat/media-recovery.cjs');

// All operations below are in-memory, including the deletion spy.
function fixture({now=7200000,createdAtMs=7100000,generation='42',timeCreated,pending=false}={}){
 const changes=[];
 const prefix='staging-chat/shop/thread/';
 const object=(path,time=3600000)=>({
  name:path,getMetadata:async()=>[{timeCreated:timeCreated===undefined?new Date(time).toISOString():timeCreated,generation}],
  delete:async()=>changes.push(path)
 });
 const orphan=prefix+'a'.repeat(32),linked=prefix+'b'.repeat(32);
 const messages=[{data:()=>({attachment:{storagePath:linked}})}];
 if(pending)messages.push({data:()=>({status:'pending'})});
 const bucket={getFiles:async()=>[[object(orphan),object(linked),object(prefix+'c'.repeat(32),3600001),
   object('staging-chat/shop/other/'+'d'.repeat(32))]]};
 const db={
  doc:()=>({get:async()=>({exists:true,data:()=>({businessId:'shop'})}),
   collection:()=>({get:async()=>messages,doc:()=>({})})}),
  runTransaction:fn=>fn({get:async()=>({exists:true,data:()=>({status:'pending',createdAtMs})}),
   update:()=>changes.push('update')})
 };
 const recovery=createMediaRecovery({db,bucket,businessId:'shop',clock:()=>now,enabled:true});
 return {recovery,changes,orphan};
}
const request={conversationId:'thread',actorUid:'user',requestId:'old'};
test('invalid ages and missing timestamps never expire pending media',async()=>{
 for(const olderThanMs of [NaN,null,'1',-1,0,Infinity,0.5]){
  const f=fixture();
  assert.equal((await f.recovery.expirePending({...request,olderThanMs})).ok,false);
  assert.deepEqual(f.changes,[]);
 }
 for(const change of [{now:NaN},{createdAtMs:NaN},{createdAtMs:-1}]){
  const f=fixture(change);
  assert.equal((await f.recovery.expirePending(request)).ok,false);
  assert.deepEqual(f.changes,[]);
 }
});
test('a dry run reports only unreferenced objects in this conversation at least an hour old',async()=>{
 const f=fixture();
 const result=await f.recovery.sweepOrphans({conversationId:'thread'});
 assert.deepEqual(result.candidates,[f.orphan]);
 assert.deepEqual(f.changes,[]);
});
test('ambiguous sweep options and an invalid clock never schedule cleanup',async()=>{
 for(const change of [{dryRun:null},{dryRun:0},{olderThanMs:NaN},{olderThanMs:'3600000'}]){
  const f=fixture();
  assert.equal((await f.recovery.sweepOrphans({conversationId:'thread',...change})).ok,false);
  assert.deepEqual(f.changes,[]);
 }
 const f=fixture({now:NaN});
 assert.equal((await f.recovery.sweepOrphans({conversationId:'thread'})).ok,false);
 assert.deepEqual(f.changes,[]);
});
test('missing or lossy generations cannot select the wrong object version',async()=>{
 for(const generation of [null,'0','9007199254740993','invalid']){
  const f=fixture({generation});
  const result=await f.recovery.sweepOrphans({conversationId:'thread',dryRun:false});
  assert.deepEqual(result.deleted,[]);
  assert.deepEqual(f.changes,[]);
  assert.deepEqual(result.errors,[{path:f.orphan,code:'INVALID_GENERATION'}]);
 }
});

test('a pending upload without its final path defers the entire conversation sweep',async()=>{
 for(const dryRun of [true,false]){
  const f=fixture({pending:true});
  const result=await f.recovery.sweepOrphans({conversationId:'thread',dryRun});
  assert.equal(result.deferred,'PENDING_UPLOAD');
  assert.deepEqual(result.candidates,[]);
  assert.deepEqual(result.deleted,[]);
  assert.deepEqual(f.changes,[]);
 }
});

test('ambiguous and impossible storage dates never qualify an object for cleanup',async()=>{
 for(const timeCreated of ['2024','2024-02-31T12:00:00.000Z','2024-01-01T00:00:00',2024,null]){
  const f=fixture({timeCreated,now:Date.UTC(2026,0,1)});
  const result=await f.recovery.sweepOrphans({conversationId:'thread',dryRun:false});
  assert.deepEqual(result.candidates,[]);
  assert.deepEqual(f.changes,[]);
 }
});
