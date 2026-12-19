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
module.exports={observeBurst,readReceipt};
