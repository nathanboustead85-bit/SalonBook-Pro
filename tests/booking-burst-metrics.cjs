'use strict';
const assert=require('node:assert/strict');
const {performance}=require('node:perf_hooks');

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
 return {i,status:response.status,receipt,ms:headers-start,receiptMs:end-headers,totalMs:end-start};
}

function observeBurst(server){
 let active=0,peak=0;
 const bridge=[];
 function observe(req,res){
  const start=performance.now();
  peak=Math.max(peak,++active);
  res.once('finish',()=>{
   bridge.push(performance.now()-start);
   active--;
  });
 }
 server.prependListener('request',observe);
 return (rows,count)=>{
  server.removeListener('request',observe);
  assert.equal(active,0,'Bridge responses still outstanding');
  assert.equal(bridge.length,count,'Incomplete bridge timings');
  assert.equal(rows.length,count,'Incomplete client timings');
  const accepted=rows.filter(r=>r.status===200);
  const conflicts=rows.filter(r=>r.status===400 && r.receipt?.category==='slot-conflict');
  assert.equal(accepted.length+conflicts.length,count,'Unexpected booking outcome');
  return {
   peakBridgeRequests:peak,bridgeToFinish:distribution(bridge),
   headersToReceipt:distribution(rows.map(r=>r.receiptMs)),
   fullReceipt:distribution(rows.map(r=>r.totalMs)),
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
module.exports={observeBurst,readReceipt,profileTransactions};
