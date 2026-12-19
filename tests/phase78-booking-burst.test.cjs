'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const {EventEmitter}=require('node:events');
const {createServer}=require('node:http');
const {performance}=require('node:perf_hooks');
const {observeBurst,readReceipt,profileTransactions,profileVerification}=require('./booking-burst-metrics.cjs');

test('loopback burst reports receipt timings and excludes later recovery traffic',async t=>{
 const server=createServer((req,res)=>{
  const ok=req.url==='/ok';
  res.writeHead(ok?200:400,{'Content-Type':'application/json'});
  res.flushHeaders();
  setImmediate(()=>res.end(JSON.stringify(ok?{id:'synthetic-only'}:{category:'slot-conflict'})));
 });
 await new Promise((resolve,reject)=>server.once('error',reject).listen(0,'127.0.0.1',resolve));
 t.after(()=>server.close());
 const priorListeners=server.listenerCount('connection');
 const finish=observeBurst(server);
 async function send(path,i){
  const start=performance.now();
  const response=await fetch('http://127.0.0.1:'+server.address().port+path,{redirect:'error',headers:{'X-Burst-Index':String(i)}});
  return readReceipt(i,response,start);
 }
 const rows=await Promise.all(['/ok','/conflict'].map(send));
 const report=finish([...rows].reverse(),2);
 const {activeMs,idleMs,utilization}=report.sharedEventLoop;
 assert.ok(activeMs>0 && idleMs>=0 && utilization>=0 && utilization<=1);
 assert.ok(Math.abs(utilization-activeMs/(activeMs+idleMs))<1e-6);
 const tail=report.matched.slowestFivePercent;
 assert.equal(tail.count,1);
 assert.equal(server.listenerCount('connection'),priorListeners);
 const timing=report.matched.slowestConnections;
 assert.equal(timing.count,1);
 assert.ok(Math.abs(timing.meanDispatchToConnectionMs+timing.meanConnectionToRequestMs-tail.meanDispatchToBridgeMs)<1e-6);
 assert.ok(Math.abs(tail.meanDispatchToBridgeMs+tail.meanBridgeMs+tail.meanFinishToReceiptMs-tail.meanTotalMs)<1e-6);
 assert.ok(report.peakBridgeRequests>=1 && report.peakBridgeRequests<=2);
 assert.equal(report.bridgeToFinish.count,2);
 assert.equal(report.headersToReceipt.count,2);
 assert.equal(report.responseHeaders.count,2);
 assert.equal(report.responseHeaders.p95Ms,Math.max(...rows.map(r=>r.ms)));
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
 function measure(rows,indices=[0,1]){
  const times=[1,2,3,4];
  const server=new EventEmitter(),finish=observeBurst(server,()=>times.shift());
  const responses=rows.map(()=>new EventEmitter());
  responses.forEach((res,i)=>server.emit('request',{headers:{'x-burst-index':String(indices[i])}},res));
  for(const res of responses)res.emit('finish');
  return finish(rows,2);
 }
 const ok={i:0,start:0,end:5,status:200,ms:4,receiptMs:1,totalMs:5};
 const conflict={i:1,start:1,end:11,status:400,ms:8,receipt:{category:'slot-conflict'},receiptMs:2,totalMs:10};
 const report=measure([ok,conflict]);
 assert.equal(report.peakBridgeRequests,2);
 assert.deepEqual(report.matched.slowestFivePercent,{count:1,meanDispatchToBridgeMs:1,
  meanBridgeMs:2,meanFinishToReceiptMs:7,meanTotalMs:10});
 assert.throws(()=>measure([ok,conflict],[0,0]),/Duplicate bridge/);
 assert.throws(()=>measure([ok,conflict],[0,2]),/Unmatched burst/);
 assert.throws(()=>measure([ok,{...conflict,i:0}]),/Unmatched burst/);
 assert.throws(()=>measure([ok,{...conflict,start:3,end:13}]),/Inconsistent burst/);
 assert.throws(()=>measure([ok,{...conflict,ms:9}]),/Inconsistent receipt timing/);
 assert.throws(()=>measure([{...ok,receiptMs:6},conflict]),/Inconsistent receipt timing/);
 assert.throws(()=>measure([ok,{...conflict,ms:undefined}]),/Inconsistent receipt timing/);
 assert.throws(()=>measure([ok,{...conflict,ms:-1,receiptMs:11}]),/Inconsistent receipt timing/);
 assert.deepEqual(report.responseHeaders,{count:2,p50Ms:4,p95Ms:8,p99Ms:8});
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

test('slowest booking group uses matched stage averages for the same receipts',()=>{
 const server=new EventEmitter();
 let clock=0;
 const finish=observeBurst(server,()=>clock);
 const rows=[];
 for(let i=0;i<40;i++){
  const res=new EventEmitter(),start=clock;
  clock+=i===0?90:1;
  server.emit('request',{headers:{'x-burst-index':String(i)}},res);
  clock+=i===1?80:2;
  res.emit('finish');
  clock+=i===1?10:1;
  rows.push({i,start,end:clock,ms:clock-start-1,totalMs:clock-start,receiptMs:1,status:i?200:400,
   receipt:i?{}:{category:'slot-conflict'}});
 }
 const report=finish(rows.reverse(),40);
 assert.deepEqual(report.matched.slowestFivePercent,{count:2,meanDispatchToBridgeMs:45.5,
  meanBridgeMs:41,meanFinishToReceiptMs:5.5,meanTotalMs:92});
});

test('verification timings distinguish queued rechecks without retaining credentials in reports',async()=>{
 const app={options:{projectId:'demo-boustio'}};
 let calls=0;
 const auth={app,async verifyIdToken(value,checkRevoked){
  assert.equal(this,auth);
  assert.equal(checkRevoked,true);
  calls++;
  if(value==='bad')throw Error('Denied');
  return {uid:value};
 }};
 const {profiled,finish}=profileVerification(auth,['synthetic-A','synthetic-B']);
 assert.equal(profiled.app,app);
 await assert.rejects(profiled.verifyIdToken('bad',true),/Denied/);
 for(const uid of ['synthetic-A','synthetic-B','synthetic-A']){
  assert.deepEqual(await profiled.verifyIdToken(uid,true),{uid});
 }
 const report=finish();
 assert.equal(report.initialMs.count,2);
 assert.equal(report.recheckMs.count,1);
 assert.equal(JSON.stringify(report).includes('synthetic-'),false);
 await profiled.verifyIdToken('synthetic-A',true);
 assert.equal(calls,5);
 assert.equal(report.recheckMs.count,1);
});

test('verification report requires one initial result per synthetic user',async()=>{
 const auth={async verifyIdToken(uid){return {uid};}};
 assert.throws(()=>profileVerification(auth,['A','A']),/Duplicate/);
 const missing=profileVerification(auth,['A','B']);
 await missing.profiled.verifyIdToken('A',true);
 await missing.profiled.verifyIdToken('A',true);
 assert.throws(()=>missing.finish(),/Missing/);
 const unexpected=profileVerification(auth,['A']);
 await assert.rejects(unexpected.profiled.verifyIdToken('B',true),/Unexpected verified user/);
 const once=profileVerification(auth,['A']);
 await once.profiled.verifyIdToken('A',true);
 assert.equal(once.finish().recheckMs,null);
});

test('connection timings follow the slow receipts and exclude reused or earlier sockets',()=>{
 function measure(second,accepted){
  const server=new EventEmitter(),socket={},times=[1,2,3,accepted,6,7];
  const finish=observeBurst(server,()=>times.shift());
  function send(i,s){
   const res=new EventEmitter();
   server.emit('request',{socket:s,headers:{'x-burst-index':String(i)}},res);
   res.emit('finish');
  }
  server.emit('connection',socket);
  send(0,socket);
  const next=second==='fresh'?{}:socket;
  if(second==='fresh')server.emit('connection',next);
  else times.shift();
  send(1,next);
  return finish([{i:1,start:4,end:14,ms:9,receiptMs:1,totalMs:10,status:200},
   {i:0,start:0,end:4,ms:3,receiptMs:1,totalMs:4,status:400,receipt:{category:'slot-conflict'}}],2).matched;
 }
 assert.deepEqual(measure('fresh',5).slowestConnections,
  {count:1,meanDispatchToConnectionMs:1,meanConnectionToRequestMs:1});
 assert.equal(measure('reused').slowestConnections,null);
 assert.equal(measure('fresh',3.5).slowestConnections,null);
 assert.throws(()=>measure('fresh',7),/connection timing/);
});

test('paired dispatch preserves all 100 users and places both contenders for each slot together',()=>{
 const {dispatchOrder100}=require('./booking-burst-metrics.cjs');
 const original=Array.from({length:100},(_,i)=>i);
 assert.deepEqual(dispatchOrder100('original'),original);
 const paired=dispatchOrder100('paired');
 assert.deepEqual([...paired].sort((a,b)=>a-b),original);
 const slots=new Set();
 const slot=i=>[i%10,Math.floor(i/10)%5].join('/');
 for(let n=0;n<paired.length;n+=2){
  assert.equal(slot(paired[n]),slot(paired[n+1]));
  slots.add(slot(paired[n]));
 }
 assert.equal(slots.size,50);
 assert.throws(()=>dispatchOrder100('unknown'),/Unknown booking dispatch order/);
});
