'use strict';
const assert=require('node:assert/strict');
const {performance}=require('node:perf_hooks');

// The 100-client fixture has two requests per slot. Keep user indices
// stable so verification, receipts and reconciliation share the same IDs.
function dispatchOrder100(mode){
 assert.ok(mode==='original'||mode==='paired','Unknown booking dispatch order');
 return Array.from({length:100},(_,n)=>mode==='paired'?Math.floor(n/2)+50*(n%2):n);
}

function distribution(values){
 assert.ok(values.length && values.every(ms=>Number.isFinite(ms)&&ms>=0),'Missing or invalid timing');
 const sorted=[...values].sort((a,b)=>a-b);
 const at=p=>sorted[Math.ceil(sorted.length*p)-1];
 return {count:sorted.length,p50Ms:at(.5),p95Ms:at(.95),p99Ms:at(.99)};
}

// The legacy ms field ends at response headers. Measure receipt parsing separately.
async function readReceipt(i,response,start){
 const headers=performance.now();
 const receipt=await response.json();
 const end=performance.now();
 return {i,start,end,status:response.status,receipt,ms:headers-start,receiptMs:end-headers,totalMs:end-start};
}

// Both endpoints share the same monotonic clock in the loopback fixture.
function matchedTiming(rows,bridge){
 const remaining=new Map(bridge.map(r=>[r.index,r]));
 assert.equal(remaining.size,rows.length,'Duplicate bridge index');
 const samples=rows.map(({i,start,end,ms,receiptMs,totalMs})=>{
  // Match both latency measurements on each request before computing percentiles.
  assert.ok(Number.isFinite(ms) && ms>=0 && Number.isFinite(receiptMs) && receiptMs>=0 &&
    Math.abs(ms+receiptMs-totalMs)<1e-6,'Inconsistent receipt timing');
  const span=remaining.get(String(i));
  assert.ok(Number.isInteger(i)&&i>=0&&i<rows.length&&span,'Unmatched burst index');
  remaining.delete(String(i));
  const before=span.start-start,inside=span.end-span.start,after=end-span.end;
  assert.ok([before,inside,after].every(x=>Number.isFinite(x)&&x>=0) &&
    Math.abs(end-start-totalMs)<1e-6,'Inconsistent burst timing');
  const at=span.connectedAt;
  if(at!==undefined)assert.ok(Number.isFinite(at)&&at<=span.start,'Inconsistent connection timing');
  const connection=at!==undefined&&at>=start?{dispatch:at-start,request:span.start-at}:null;
  return {before,inside,after,totalMs,connection};
 });
 samples.sort((a,b)=>b.totalMs-a.totalMs);
 const tail=samples.slice(0,Math.ceil(samples.length*.05));
 // Keep the same slowest receipt group. Partial coverage would bias its averages.
 const slowestConnections=tail.every(r=>r.connection)?{
  count:tail.length,
  meanDispatchToConnectionMs:tail.reduce((sum,r)=>sum+r.connection.dispatch,0)/tail.length,
  meanConnectionToRequestMs:tail.reduce((sum,r)=>sum+r.connection.request,0)/tail.length
 }:null;
 const mean=key=>tail.reduce((sum,r)=>sum+r[key],0)/tail.length;
 return {
  slowestConnections,
  dispatchToBridge:distribution(samples.map(r=>r.before)),
  finishToReceipt:distribution(samples.map(r=>r.after)),
  slowestFivePercent:{count:tail.length,meanDispatchToBridgeMs:mean('before'),
   meanBridgeMs:mean('inside'),meanFinishToReceiptMs:mean('after'),meanTotalMs:mean('totalMs')}
 };
}

function observeBurst(server,now=()=>performance.now()){
 let active=0,peak=0;
 const bridge=[];
 const connections=new WeakMap();
 function connected(socket){connections.set(socket,now());}
 server.on('connection',connected);
 function observe(req,res){
  const start=now(),index=req.headers['x-burst-index'];
  const connectedAt=connections.get(req.socket);
  connections.delete(req.socket); // Only the first request owns this observation.
  peak=Math.max(peak,++active);
  res.once('finish',()=>{
   bridge.push({index,connectedAt,start,end:now()});
   active--;
  });
 }
 server.prependListener('request',observe);
 // Client and bridge share a Node event loop. Exclude setup and later recovery.
 const initial=performance.eventLoopUtilization();
 return (rows,count)=>{
  const loop=performance.eventLoopUtilization(initial);
  server.removeListener('request',observe);
  server.removeListener('connection',connected);
  assert.equal(active,0,'Bridge responses still outstanding');
  assert.equal(bridge.length,count,'Incomplete bridge timings');
  assert.equal(rows.length,count,'Incomplete client timings');
  const accepted=rows.filter(r=>r.status===200);
  const conflicts=rows.filter(r=>r.status===400 && r.receipt?.category==='slot-conflict');
  assert.equal(accepted.length+conflicts.length,count,'Unexpected booking outcome');
  return {
   sharedEventLoop:{activeMs:loop.active,idleMs:loop.idle,utilization:loop.utilization},
   peakBridgeRequests:peak,bridgeToFinish:distribution(bridge.map(r=>r.end-r.start)),
   headersToReceipt:distribution(rows.map(r=>r.receiptMs)),
   fullReceipt:distribution(rows.map(r=>r.totalMs)),
   matched:matchedTiming(rows,bridge),
   responseHeaders:distribution(rows.map(r=>r.ms)),
   acceptedFullReceipt:distribution(accepted.map(r=>r.totalMs)),
   conflictFullReceipt:distribution(conflicts.map(r=>r.totalMs))
  };
 };
}
// Test-only wrapper. The Firestore SDK still owns all retries and commit behaviour.
function profileTransactions(db){
 const samples=[];
 let recording=true;
 const profiled={
  projectId:db.projectId,
  collection:db.collection.bind(db),
  async runTransaction(fn,...options){
   if(!recording)return db.runTransaction(fn,...options);
   const start=performance.now();
   let attempts=0,callbacksMs=0;
   try{
    return await db.runTransaction(async tx=>{
     attempts++;
     const begin=performance.now();
     try{return await fn(tx);}
     finally{callbacksMs+=performance.now()-begin;}
    },...options);
   }finally{
    samples.push({attempts,callbacksMs,totalMs:performance.now()-start});
   }
  }
 };
 function finish(count){
  recording=false;
  assert.equal(samples.length,count,'Missing transaction observations');
  assert.ok(samples.every(row=>row.attempts>0),'Missing transaction callback');
  const slowest=[...samples].sort((a,b)=>b.totalMs-a.totalMs).slice(0,Math.ceil(count*.05));
  const retried=samples.filter(row=>row.attempts>1);
  return {
   attempts:samples.reduce((sum,row)=>sum+row.attempts,0),
   retried:retried.length,
   maxAttempts:Math.max(...samples.map(row=>row.attempts)),
   transactionMs:distribution(samples.map(row=>row.totalMs)),
   callbacksMs:distribution(samples.map(row=>row.callbacksMs)),
   outsideCallbacksMs:distribution(samples.map(row=>row.totalMs-row.callbacksMs)),
   slowestFivePercent:{count:slowest.length,retried:slowest.filter(row=>row.attempts>1).length,
    maxMs:slowest[0].totalMs,maxSampleAttempts:slowest[0].attempts}
  };
 }
 return {profiled,finish};
}
// The burst sends one request per synthetic user. Queued creates recheck identity.
function profileVerification(auth,uids){
 const firstByUser=new Map(uids.map(uid=>[uid,true]));
 assert.equal(firstByUser.size,uids.length,'Duplicate synthetic user');
 const initial=[],rechecks=[];
 let recording=true;
 const profiled={
  app:auth.app,
  async verifyIdToken(...args){
   if(!recording)return auth.verifyIdToken(...args);
   const start=performance.now();
   const identity=await auth.verifyIdToken(...args);
   const elapsed=performance.now()-start;
   assert.ok(firstByUser.has(identity.uid),'Unexpected verified user');
   const samples=firstByUser.get(identity.uid)?initial:rechecks;
   samples.push(elapsed);
   firstByUser.set(identity.uid,false);
   return identity;
  }
 };
 function finish(){
  recording=false;
  assert.equal(initial.length,firstByUser.size,'Missing initial verification');
  firstByUser.clear();
  return {initialMs:distribution(initial),recheckMs:rechecks.length?distribution(rechecks):null};
 }
 return {profiled,finish};
}
module.exports={dispatchOrder100,observeBurst,readReceipt,profileTransactions,profileVerification};
