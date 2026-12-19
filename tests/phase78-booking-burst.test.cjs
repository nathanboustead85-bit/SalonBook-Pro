'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const {EventEmitter}=require('node:events');
const {createServer}=require('node:http');
const {performance}=require('node:perf_hooks');
const {observeBurst,readReceipt,profileTransactions}=require('./booking-burst-metrics.cjs');

test('loopback burst reports receipt timings and excludes later recovery traffic',async t=>{
 const server=createServer((req,res)=>{
  const ok=req.url==='/ok';
  res.writeHead(ok?200:400,{'Content-Type':'application/json'});
  res.flushHeaders();
  setImmediate(()=>res.end(JSON.stringify(ok?{id:'synthetic-only'}:{category:'slot-conflict'})));
 });
 await new Promise((resolve,reject)=>server.once('error',reject).listen(0,'127.0.0.1',resolve));
 t.after(()=>server.close());
 const finish=observeBurst(server);
 async function send(path,i){
  const start=performance.now();
  const response=await fetch('http://127.0.0.1:'+server.address().port+path,{redirect:'error'});
  return readReceipt(i,response,start);
 }
 const rows=await Promise.all(['/ok','/conflict'].map(send));
 const report=finish(rows,2);
 assert.ok(report.peakBridgeRequests>=1 && report.peakBridgeRequests<=2);
 assert.equal(report.bridgeToFinish.count,2);
 assert.equal(report.headersToReceipt.count,2);
 assert.equal(report.acceptedFullReceipt.p95Ms,rows[0].totalMs);
 assert.equal(report.conflictFullReceipt.p95Ms,rows[1].totalMs);
 assert.equal(report.fullReceipt.p99Ms,Math.max(...rows.map(r=>r.totalMs)));
 for(const row of rows)assert.ok(row.totalMs>=row.ms && row.receiptMs>=0);
 assert.ok(!JSON.stringify(report).includes('synthetic-only'));
 assert.equal(server.listenerCount('request'),1);
 await send('/ok',2);
 assert.equal(report.fullReceipt.count,2);
});

test('burst metrics distinguish overlap and reject missing responses and unrelated rejections',()=>{
 function measure(rows){
  const server=new EventEmitter(),finish=observeBurst(server);
  const responses=rows.map(()=>new EventEmitter());
  for(const res of responses)server.emit('request',{},res);
  for(const res of responses)res.emit('finish');
  return finish(rows,2);
 }
 const ok={status:200,receiptMs:1,totalMs:5};
 const conflict={status:400,receipt:{category:'slot-conflict'},receiptMs:2,totalMs:10};
 const report=measure([ok,conflict]);
 assert.equal(report.peakBridgeRequests,2);
 assert.equal(report.fullReceipt.p50Ms,5);
 assert.equal(report.fullReceipt.p95Ms,10);
 assert.throws(()=>measure([ok]),/Incomplete bridge/);
 assert.throws(()=>measure([ok,{...conflict,receipt:{category:'other-rejection'}}]),/Unexpected booking/);
 assert.throws(()=>measure([ok,{...conflict,totalMs:NaN}]),/invalid timing/);
});

test('transaction profile preserves SDK retry decisions, errors and recovery boundaries',async()=>{
 const conflict=Error('Occupied');
 const options={maxAttempts:2};
 const db={projectId:'demo-boustio',collection(){return this.projectId;},
  async runTransaction(fn,config){
   assert.equal(config,options);
   if(this.retry)await fn(1);
   return fn(2);
  }};
 const {profiled,finish}=profileTransactions(db);
 assert.equal(profiled.collection(),'demo-boustio');
 db.retry=true;
 const seen=[];
 assert.equal(await profiled.runTransaction(n=>{seen.push(n);return n;},options),2);
 assert.deepEqual(seen,[1,2]);
 db.retry=false;
 await assert.rejects(profiled.runTransaction(()=>{throw conflict;},options),err=>err===conflict);
 const report=finish(2);
 assert.equal(report.attempts,3);
 assert.equal(report.maxAttempts,2);
 assert.equal(report.retried,1);
 assert.equal(report.transactionMs.count,2);
 assert.equal(report.slowestFivePercent.count,1);
 assert.ok(!JSON.stringify(report).includes('Occupied'));
 await profiled.runTransaction(()=>true,options);
 assert.deepEqual(finish(2),report);
});

test('transaction profile rejects incomplete observations',async()=>{
 const {profiled,finish}=profileTransactions({collection(){},runTransaction:async()=>null});
 await profiled.runTransaction(()=>true);
 assert.throws(()=>finish(2),/Missing transaction observations/);
 assert.throws(()=>finish(1),/Missing transaction callback/);
});
