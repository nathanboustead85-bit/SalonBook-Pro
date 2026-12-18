'use strict';
// Exercise the shop handler after authentication. No hosted endpoints or real identities.
const assert=require('node:assert/strict');
const {createHash,randomUUID}=require('node:crypto');
const {performance}=require('node:perf_hooks');
const {access}=require('./subscriber-shop.cjs');
const {startTrial}=require('../commercial/subscription-lifecycle.cjs');

const project='demo-boustio-backend';
const digest=s=>createHash('sha256').update(s).digest('hex');
const users=1000,stores=20,limit=20;
// Report anonymous per-store timings in fixture order. Keep identities out of logs.
function shopTimings(groups){
  assert.equal(groups.size,stores);
  return Array.from(groups.values(),values=>{
    assert.equal(values.length,users/stores);
    assert.ok(values.every(ms=>Number.isFinite(ms)&&ms>=0));
    const sorted=[...values].sort((a,b)=>a-b);
    const at=q=>Number(sorted[Math.ceil(q*sorted.length)-1].toFixed(2));
    return {count:sorted.length,p50Ms:at(.5),p95Ms:at(.95),maxMs:at(1)};
  });
}
function localOnly(){
  assert.equal(process.env.GCLOUD_PROJECT,project);
  assert.equal(process.env.FIRESTORE_EMULATOR_HOST,'127.0.0.1:8080');
  assert.equal(process.env.FIREBASE_AUTH_EMULATOR_HOST,'127.0.0.1:9099');
}
// Five separate businesses each receive two competing bookings and two shop reads.
async function mixedTraffic(sessions,history){
  localOnly();
  const monday=new Date();
  monday.setUTCDate(monday.getUTCDate()+14+(8-monday.getUTCDay())%7);
  const date=monday.toISOString().slice(0,10);
  async function request(token,path,body){
    const response=await fetch('http://127.0.0.1:5000/api/'+path,{
      method:body?'POST':'GET',redirect:'error',signal:AbortSignal.timeout(30000),
      headers:{'Content-Type':'application/json','X-Boustio-Synthetic':'emulator-test',Authorization:'Bearer '+token},
      body:body&&JSON.stringify(body)
    });
    assert.equal(response.headers.get('cache-control'),'no-store');
    return {status:response.status,data:await response.json()};
  }
  assert.equal(sessions.length,20);
  const groups=sessions.slice(0,5).map(({slug},i)=>{
    const contenders=[sessions[i],sessions[i+5]].map(({idToken},j)=>({
      token:idToken,input:{slug,service:'cut',staff:'stylist',date,start:'11:00',key:'attempt-'+j+'-'+i}
    }));
    return {slug,contenders,reader:sessions[i+10]};
  });
  const book=({token,input})=>request(token,'synthetic-booking',input);
  const start=performance.now();
  const results=await Promise.allSettled(groups.flatMap(({slug,contenders,reader},i)=>[
    ...contenders.map(book),history(sessions[i].idToken,slug,200),history(reader.idToken,slug,200)
  ]));
  const elapsedMs=Math.round(performance.now()-start);
  const failure=results.find(result=>result.status==='rejected');
  if(failure)throw failure.reason;
  for(const [i,{slug,contenders}] of groups.entries()){
    const [first,second,own,other]=results.slice(4*i,4*i+4).map(r=>r.value);
    const statuses=[first.status,second.status].sort();
    // Log only numeric outcomes on failure, never booking data or authentication.
    if(statuses[0]!==201||statuses[1]!==409)console.error('Competing booking HTTP statuses',...statuses);
    assert.deepEqual(statuses,[201,409]);
    assert.deepEqual(own.history.map(order=>order.id),[sessions[i].id]);
    assert.deepEqual(other.history.map(order=>order.id),[]);
    const winningIndex=first.status===201?0:1;
    const winner=contenders[winningIndex],loser=contenders[1-winningIndex];
    const id='synthetic-'+winner.input.key;
    assert.equal([first,second][winningIndex].data.id,id);
    assert.equal([first,second][1-winningIndex].data.id,undefined);
    const replay=await book(winner);
    assert.equal(replay.status,200);
    assert.equal(replay.data.id,id);
    const collision=await book({...winner,token:loser.token});
    assert.equal(collision.status,409);
    assert.equal(collision.data.id,undefined);
    for(const actor of contenders){
      const response=await request(actor.token,'customer-history?slug='+slug);
      assert.equal(response.status,200);
      assert.deepEqual(response.data.appointments.map(a=>[a.id,a.status,a.revision]),
        actor===winner?[[id,'confirmed',0]]:[]);
    }
  }
  // Separate from the timed workload. The same key can have only one creator.
  const {slug,idToken:token}=sessions[15];
  const input={slug,service:'cut',staff:'stylist',date,start:'13:00',key:'retry-one'};
  const repeat=()=>book({token,input});
  const pair=await Promise.all([repeat(),repeat()]);
  assert.deepEqual(pair.map(r=>r.status).sort(),[200,201]);
  const id='synthetic-'+input.key;
  assert.ok(pair.every(r=>r.data.id===id));
  const changed=await book({token,input:{...input,start:'14:00'}});
  assert.equal(changed.status,409);
  const manage=()=>request(token,'synthetic-manage',{slug,id,action:'cancel',revision:0});
  const cancellations=await Promise.all([manage(),manage()]);
  assert.ok(cancellations.every(r=>r.status===200&&r.data.revision===1));
  const stale=await repeat();
  assert.equal(stale.status,410);
  assert.deepEqual(stale.data,{synthetic:true,acceptingBookings:false,status:'cancelled'});
  const other=await book({token:sessions[16].idToken,input});
  assert.equal(other.status,409);
  assert.equal(other.data.status,undefined);
  const replacement=await book({token,input:{...input,key:'retry-two'}});
  assert.equal(replacement.status,201);
  assert.equal((await repeat()).status,410);
  const current=await request(token,'customer-history?slug='+slug);
  assert.equal(current.status,200);
  assert.deepEqual(current.data.appointments.map(a=>[a.id,a.status,a.revision]).sort(),
    [[id,'cancelled',1],['synthetic-retry-two','confirmed',0]]);
  return {sameKeyRace:true,cancelledReplayBlocked:true,elapsedMs,attempts:10,shopReads:10,confirmed:5,conflicts:5,replays:5,foreignRetries:5};
}
// One emulator password identity per shopper. No tokens, URLs or response bodies in test output.
// Client-side concurrency is distinct from server worker capacity.
// Classify only fixed labels. Never emit exceptions, request data or raw headers.
const timingFailures=new WeakMap();
function requireTiming(valid,phase){
  if(valid)return;
  const error=Object.assign(new Error('Invalid emulator timing'),{code:'INVALID_TIMING'});
  timingFailures.set(error,'TIMING_'+phase);
  throw error;
}
function readFailure(error){
  if(timingFailures.has(error))return timingFailures.get(error);
  if(error?.name==='TimeoutError')return 'TIMEOUT';
  if(error?.name==='SyntaxError')return 'JSON';
  const code=error?.cause?.code;
  if(['ECONNRESET','ECONNREFUSED','EPIPE','UND_ERR_SOCKET','UND_ERR_CONNECT_TIMEOUT'].includes(code))return code;
  if(error?.name==='TypeError')return 'TRANSPORT_OR_TYPE';
  if(error?.code==='ERR_ASSERTION'){
    if(error.expected===200&&Number.isInteger(error.actual)&&error.actual>=100&&error.actual<=599)
      return 'HTTP_'+error.actual;
    if(error.expected==='no-store')return 'CACHE';
    if(error.message==='Expected one HTTP dispatch')return 'DISPATCH';
    return 'RECEIPT';
  }
  if(error?.code==='INVALID_TIMING')return 'TIMING';
  return 'OTHER';
}
async function historySurge(sessions,history,samples=[],batch){
  assert.ok([100,200,500,users].includes(sessions.length));
  for(const field of ['uid','idToken','id']){
    assert.ok(sessions.every(s=>typeof s[field]==='string'&&s[field].length>0));
    assert.equal(new Set(sessions.map(s=>s[field])).size,sessions.length);
  }
  const shops=new Map();
  for(const {slug} of sessions)shops.set(slug,(shops.get(slug)||0)+1);
  assert.equal(shops.size,stores);
  assert.ok([...shops.values()].every(n=>n===sessions.length/stores));
  let active=0,clientPeak=0,requests=0;
  const start=performance.now();
  const results=await Promise.allSettled(sessions.map(async({slug,idToken,id,total})=>{
    const sent=performance.now();
    clientPeak=Math.max(clientPeak,++active);
    try{
      requests++;
      const body=await history(idToken,slug,200);
      const row=body.history?.[0];
      assert.ok(body.slug===slug&&Array.isArray(body.history)&&body.history.length===1&&
        row?.id===id&&row.total===total&&row.status==='pending'&&
        !Object.hasOwn(row,'customer')&&!Object.hasOwn(row,'costs'));
      const completed=performance.now();
      if(batch)batch.times.push(completed-batch.start);
      return completed-sent;
    }finally{active--;}
  }));
  const elapsedMs=Math.round(performance.now()-start);
  assert.equal(active,0);
  // Report aggregate failures only. Never print credentials or raw receipts.
  const failed=results.filter(r=>r.status!=='fulfilled');
  if(failed.length){
    const timeouts=failed.filter(r=>r.reason?.name==='TimeoutError').length;
    const error=new Error('History surge failures');
    error.code='HISTORY_READS_'+sessions.length+'_FAILED_'+failed.length+'_TIMEOUTS_'+timeouts;
    const counts=new Map();
    for(const failure of failed){
      const key=readFailure(failure.reason);
      counts.set(key,(counts.get(key)??0)+1);
    }
    for(const [key,n] of counts)error.code+='_'+key+'_'+n;
    throw error;
  }
  const times=results.map(r=>r.value).sort((a,b)=>a-b);
  samples.push(...times);
  return {sessions:sessions.length,businesses:shops.size,clientPeak,requests,elapsedMs,...latencySummary(times)};
}
function latencySummary(times){
  const at=q=>Number(times[Math.ceil(times.length*q)-1].toFixed(2));
  return {p50Ms:at(.5),p95Ms:at(.95),p99Ms:at(.99),maxMs:at(1)};
}
function timedHistory(history,samples){
  return async(token,slug,status)=>{
    // Validate each response before combining measurements across shoppers.
    let count=0,sample;
    const body=await history(token,slug,status,value=>{count++;sample=value;});
    requireTiming(count===1,'COUNT');
    requireTiming(sample&&timingFields.every(key=>Object.hasOwn(sample,key)&&
      Number.isFinite(sample[key])&&sample[key]>=0),'SAMPLE');
    samples.push(sample);
    return body;
  };
}
// Cross over the same 100 sessions between the two local emulator routes.
// Alternate inside each shop and reverse the extra shopper for adjacent shops.
async function compareEarlyRoutes(sessions,request){
  assert.equal(sessions.length,100);
  const shops=new Map(),assignment=new Map();
  for(const {slug,idToken} of sessions){
    if(!shops.has(slug))shops.set(slug,{index:shops.size,count:0});
    const group=shops.get(slug);
    assignment.set(idToken,(group.index+group.count++)%2);
  }
  const waves=[];
  for(const flip of [0,1]){
    const buckets=[[],[]];
    const reads=buckets.map((samples,route)=>timedHistory(
      (token,slug,status,capture)=>request(token,slug,status,capture,route===1),samples));
    const wave=await historySurge(sessions,(token,...args)=>reads[assignment.get(token)^flip](token,...args));
    function summarize(samples){
      assert.equal(samples.length,50);
      const elapsed=samples.map(s=>s.handler+s.outside).sort((a,b)=>a-b);
      return {count:samples.length,...latencySummary(elapsed),tail:slowestFivePercent(samples)};
    }
    waves.push({clientPeak:wave.clientPeak,requests:wave.requests,
      hosting:summarize(buckets[0]),functions:summarize(buckets[1])});
  }
  return waves;
}
async function sustainedHistory(sessions,history,measureTiming=false){
  const phases=[];
  const read=measureTiming?timedHistory(history,phases):history;
  assert.equal(sessions.length,users);
  for(const key of ['uid','idToken','id'])assert.equal(new Set(sessions.map(s=>s[key])).size,users);
  assert.equal(new Set(sessions.map(s=>s.slug)).size,stores);
  const waves=[],samples=[],start=performance.now();
  // All sessions are ready at the same origin. Later waves wait for earlier
  // reads, which their individual request latencies deliberately exclude.
  const batch={start,times:[]};
  for(let i=0;i<users;i+=100){
    const wave=await historySurge(sessions.slice(i,i+100),read,samples,batch);
    // Groups finish before the next one starts. A group breakdown must not
    // include timing samples from other groups, even when responses reorder.
    if(measureTiming)wave.slowestFivePercent=slowestFivePercent(phases.slice(i,i+100));
    waves.push(wave);
  }
  const elapsedMs=Math.round(performance.now()-start);
  assert.equal(samples.length,users);
  assert.equal(batch.times.length,users);
  // Compute percentiles over all individual requests, never over wave percentiles.
  return {sessions:users,clientPeak:Math.max(...waves.map(w=>w.clientPeak)),elapsedMs,waves,
    batchCompletion:latencySummary(batch.times.sort((a,b)=>a-b)),
    ...(measureTiming?{slowestFivePercent:slowestFivePercent(phases)}:{}),
    ...latencySummary(samples.sort((a,b)=>a-b))};
}
function historyTiming(header,elapsed){
  const match=/^handler;dur=([0-9]+(?:\.[0-9]+)?),\s*shop;dur=([0-9]+(?:\.[0-9]+)?)$/.exec(header);
  requireTiming(match&&Number.isFinite(elapsed),'HEADER');
  const handler=Number(match[1]),shop=Number(match[2]);
  requireTiming(shop<=handler,'SHOP');
  requireTiming(handler<=elapsed,'ELAPSED');
  // Includes queueing, local transport, response parsing and client scheduling.
  return {handler,shop,outside:elapsed-handler};
}
// Same-host emulator only. Split each request before computing percentiles.
function historyPhases(header,entered,sent,received,end){
  const timing=historyTiming(header,end-sent);
  requireTiming([sent,received,end].every(Number.isFinite)&&sent<=received&&received<=end,'CLIENT');
  requireTiming(typeof entered==='string'&&/^\d{13}\.\d{3}$/.test(entered),'ENTRY');
  const before=Number(entered)-sent;
  const after=received-Number(entered)-timing.handler;
  // Permit sub-millisecond timer rounding between Node processes.
  requireTiming(before>=-0.5,'BEFORE');
  requireTiming(after>=-0.5,'AFTER');
  return {...timing,beforeHandler:Math.max(0,before),afterHandlerToHeaders:Math.max(0,after),body:end-received};
}
// Keep timing state per request. Never copy URLs, headers, credentials or bodies.
async function withDispatchClock(run){
  const {channel}=require('node:diagnostics_channel');
  const context=new (require('node:async_hooks').AsyncLocalStorage)();
  const pending=new WeakMap();
  const created=channel('undici:request:create'),sending=channel('undici:client:sendHeaders');
  function associate({request}){
    const times=context.getStore();
    if(times)pending.set(request,times);
  }
  function mark({request}){
    pending.get(request)?.push(performance.timeOrigin+performance.now());
  }
  created.subscribe(associate);
  sending.subscribe(mark);
  try{
    return await run(async send=>{
      const times=[];
      const response=await context.run(times,send);
      assert.equal(times.length,1,'Expected one HTTP dispatch');
      return {response,dispatch:times[0]};
    });
  }finally{
    sending.unsubscribe(mark);
    created.unsubscribe(associate);
    context.disable();
  }
}
function dispatchPhases(sent,dispatch,entered){
  requireTiming([sent,dispatch,entered].every(Number.isFinite),'CLOCK');
  requireTiming(sent<=dispatch,'SEND');
  requireTiming(dispatch<=entered+0.5,'ARRIVAL');
  return {clientDispatch:dispatch-sent,dispatchToHandler:Math.max(0,entered-dispatch)};
}
// Rank by observed elapsed time once. Independent percentiles can describe
// different requests. Shop time is nested within handler time, so omit it here.
function slowestFivePercent(samples){
  const elapsed=s=>s.handler+s.outside;
  const tail=[...samples].sort((a,b)=>elapsed(b)-elapsed(a)).slice(0,Math.ceil(samples.length/20));
  const result={count:tail.length};
  let total=0;
  for(const field of ['clientDispatch','dispatchToHandler','handler','afterHandlerToHeaders','body']){
    const mean=tail.reduce((sum,s)=>sum+s[field],0)/tail.length;
    assert.ok(Number.isFinite(mean)&&mean>=0);
    result[field]=Number(mean.toFixed(2));
    total+=mean;
  }
  // Same-host phase boundaries can be clamped by sub-millisecond clock rounding.
  result.meanMs=Number(total.toFixed(2));
  return result;
}
const timingFields=['handler','shop','outside','beforeHandler','clientDispatch','dispatchToHandler','afterHandlerToHeaders','body'];
async function historyRamp(sessions,history,measureTiming=false,repeat=false){
  assert.equal(sessions.length,users);
  const steps=[];
  // Only issue the next group once every response passed ownership and amount checks.
  for(const size of repeat?[users]:[200,500,users]){
    const samples=[];
    const read=measureTiming?timedHistory(history,samples):history;
    const step=await historySurge(sessions.slice(0,size),read);
    if(measureTiming){
      assert.equal(samples.length,size);
      step.timing={count:size,slowestFivePercent:slowestFivePercent(samples)};
      for(const field of timingFields){
        step.timing[field]=latencySummary(samples.map(s=>s[field]).sort((a,b)=>a-b));
      }
    }
    steps.push(step);
  }
  return {steps};
}
// The subscriber storefront explicitly sends a null cursor for its first page.
// Each seeded shopper has just one pending order. Check the complete public shape.
function firstPageRead(request){
  return async(token,slug,status,capture)=>{
    const page=await request(token,slug,status,{action:'history',cursor:null},capture);
    const row=page.history?.[0];
    assert.ok(Number.isSafeInteger(row?.createdAt)&&row.createdAt>0);
    assert.deepEqual(page,{slug,name:slug,synthetic:true,acceptingOrders:false,nextCursor:null,
      history:[{id:row.id,total:row.total,status:'pending',method:'collection',
        createdAt:row.createdAt,resolvedAt:null,
        lines:[{id:'sample',name:'Sample',price:row.total,quantity:1}]}]});
    // historySurge independently compares the returned ID and total with the seed.
    return page;
  };
}
// Discard page two as if its reply was lost. Retry from the last accepted
// cursor after another customer and another shop each try the same cursor.
async function resumePages(request,reader,neighbour,otherSlug,ids){
  const page=(cursor,token=reader.idToken,slug=reader.slug,status=200)=>
    request(token,slug,status,{action:'history',cursor});
  const first=await page(null);
  assert.equal(first.history.length,25);
  const cursor=first.nextCursor;
  assert.equal(cursor,ids[24]);
  await page(cursor);
  assert.deepEqual(await page(cursor,neighbour.idToken,reader.slug,404),{error:'Unavailable'});
  assert.deepEqual(await page(cursor,reader.idToken,otherSlug,404),{error:'Unavailable'});
  const next=await page(cursor);
  assert.equal(next.history.length,25);
  assert.equal(next.nextCursor,ids[49]);
  const last=await page(next.nextCursor);
  assert.equal(last.nextCursor,null);
  const accepted=[first,next,last];
  const rows=accepted.flatMap(p=>p.history);
  assert.deepEqual(rows.map(r=>r.id),ids);
  for(const p of accepted){
    assert.equal(p.slug,reader.slug);
    assert.ok(p.synthetic===true&&p.acceptingOrders===false);
  }
  for(const row of rows){
    assert.ok(!Object.hasOwn(row,'customer')&&!Object.hasOwn(row,'costs')&&
      !Object.hasOwn(row.lines[0],'cost'));
    if(row.id===ids[0])assert.equal(row.total,700);
    else{
      assert.equal(row.total,500);
      assert.equal(row.returnCase.reason,'Damaged');
      assert.ok(!Object.hasOwn(row.returnCase,'actor')&&!Object.hasOwn(row.returnCase.selected[0],'cost'));
    }
  }
  return {orders:rows.length,pages:accepted.length};
}
async function measureRoutes(auth,shoppers,pagedReader){
  localOnly();
  const all=[];
  async function signIn({uid,shop,id,key,total}){
    const email=uid+'@example.test',password=randomUUID();
    await auth.createUser({uid,email,password,emailVerified:true});
    const response=await fetch('http://127.0.0.1:9099/identitytoolkit.googleapis.com/v1/accounts:signInWithPassword?key=demo-key',{
      method:'POST',redirect:'error',signal:AbortSignal.timeout(15000),
      headers:{'Content-Type':'application/json'},body:JSON.stringify({email,password,returnSecureToken:true})
    });
    assert.equal(response.status,200);
    const {idToken,localId}=await response.json();
    assert.ok(idToken&&localId===uid);
    return {uid,idToken,slug:shop.slug,id,key,total};
  }
  const loginStart=performance.now();
  for(let i=0;i<shoppers.length;i+=limit){
    all.push(...await Promise.all(shoppers.slice(i,i+limit).map(signIn)));
  }
  const setupMs=Math.round(performance.now()-loginStart);
  assert.equal(new Set(all.map(s=>s.uid)).size,users);
  const sessions=all.slice(0,stores);
  let requests=0;
  async function shopRequest(token,slug,status,request,capture,clock,direct=false){
    const url=direct?'http://127.0.0.1:5001/demo-boustio-backend/us-central1/previewApi/api/business-shop':
      'http://127.0.0.1:5000/api/business-shop';
    const sent=performance.now();
    requests++;
    const send=()=>fetch(url,{
      method:'POST',redirect:'error',signal:AbortSignal.timeout(30000),
      headers:{'Content-Type':'application/json','X-Boustio-Synthetic':'emulator-test',Authorization:'Bearer '+token,
        ...(capture?{'X-Boustio-Timings':'history'}:{})},
      body:JSON.stringify({...request,slug})
    });
    const {response,dispatch}=clock?await clock(send):{response:await send()};
    const received=performance.now();
    assert.equal(response.status,status);
    assert.equal(response.headers.get('cache-control'),'no-store');
    const body=await response.json();
    if(capture){
      try{
        const entered=response.headers.get('x-boustio-entered');
        const start=performance.timeOrigin+sent;
        const phases=historyPhases(response.headers.get('server-timing'),entered,start,
          performance.timeOrigin+received,performance.timeOrigin+performance.now());
        capture({...phases,...dispatchPhases(start,dispatch,Number(entered))});
      }catch(error){
        if(timingFailures.has(error))throw error;
        throw Object.assign(new Error('Invalid emulator timing'),{code:'INVALID_TIMING'});
      }
    }
    return body;
  }
  const history=(token,slug,status,capture)=>shopRequest(token,slug,status,{action:'history'},capture);
  assert.deepEqual(await history('invalid',sessions[0].slug,401),{error:'Unavailable'});
  const start=performance.now();
  const results=await Promise.allSettled(sessions.map(async({idToken,slug,id,total})=>{
    const result=await history(idToken,slug,200);
    assert.equal(result.slug,slug);
    assert.equal(result.history.length,1);
    assert.equal(result.history[0].id,id);
    assert.equal(result.history[0].total,total);
    assert.ok(!Object.hasOwn(result.history[0],'customer')&&!Object.hasOwn(result.history[0],'costs'));
  }));
  const elapsedMs=Math.round(performance.now()-start);
  const failure=results.find(result=>result.status==='rejected');
  if(failure)throw failure.reason;
  for(let i=0;i<sessions.length;i++){
    const other=sessions[(i+1)%sessions.length];
    const result=await history(sessions[i].idToken,other.slug,200);
    assert.equal(result.slug,other.slug);
    assert.ok(Array.isArray(result.history)&&result.history.length===0);
  }
  const mixed=await mixedTraffic(sessions,history);
  // Exercise the authenticated HTTP boundary separately from the timed handler sample.
  const recoveryStart=performance.now(),before=requests;
  const checks=await Promise.allSettled(sessions.map(async({slug,idToken,id,key,total},index)=>{
    const items=[{id:'sample',price:total,quantity:1}];
    const request={action:'checkOrder',method:'collection',items,key};
    const receipt={slug,name:slug,synthetic:true,acceptingOrders:false,id,total,status:'pending',method:'collection'};
    assert.deepEqual(await shopRequest(idToken,slug,200,request),receipt);
    assert.deepEqual(await shopRequest(idToken,slug,200,{...request,action:'checkout'}),receipt);
    assert.deepEqual(await shopRequest(idToken,slug,409,{...request,action:'checkout',method:'delivery'}),
      {error:'Unavailable'});
    const other=sessions[(index+1)%sessions.length];
    const missing=await shopRequest(other.idToken,slug,200,request);
    assert.equal(missing.found,false);
    assert.equal(missing.lookupId,digest(JSON.stringify([other.uid,key])));
    assert.notEqual(missing.lookupId,id);
    assert.deepEqual(Object.keys(missing).sort(),['acceptingOrders','found','lookupId','name','slug','synthetic']);
    const after=await history(idToken,slug,200);
    assert.deepEqual(after.history.map(order=>[order.id,order.total,order.status]),[[id,total,'pending']]);
  }));
  const rejected=checks.find(result=>result.status==='rejected');
  if(rejected)throw rejected.reason;
  const recovery={sessions:checks.length,requests:requests-before,elapsedMs:Math.round(performance.now()-recoveryStart)};
  // Repeat the original group after mixed traffic alongside the other 980 shoppers.
  const samples=[],groups=new Map(all.map(({slug})=>[slug,[]]));
  const waveStart=performance.now(),initial=requests;
  for(let i=0;i<all.length;i+=limit){
    await Promise.all(all.slice(i,i+limit).map(async({idToken,slug,id,total})=>{
      const started=performance.now();
      const result=await history(idToken,slug,200);
      const ms=performance.now()-started;
      samples.push(ms);
      groups.get(slug).push(ms);
      assert.equal(result.slug,slug);
      assert.equal(result.history.length,1);
      const row=result.history[0];
      assert.equal(row.id,id);
      assert.equal(row.total,total);
      assert.equal(row.status,'pending');
      assert.ok(!Object.hasOwn(row,'customer')&&!Object.hasOwn(row,'costs'));
    }));
  }
  const duration=performance.now()-waveStart;
  samples.sort((a,b)=>a-b);
  const at=q=>Number(samples[Math.ceil(samples.length*q)-1].toFixed(2));
  const authenticated={sessions:all.length,requests:requests-initial,batchSize:limit,setupMs,byShop:shopTimings(groups),
    elapsedMs:Math.round(duration),p50Ms:at(.5),p95Ms:at(.95),p99Ms:at(.99)};
  // Validate the direct Functions path before including it in timed comparisons.
  const direct=(token,slug,status)=>shopRequest(token,slug,status,{action:'history'},null,null,true);
  assert.deepEqual(await direct('invalid',sessions[0].slug,401),{error:'Unavailable'});
  const foreign=await direct(sessions[0].idToken,sessions[1].slug,200);
  assert.equal(foreign.slug,sessions[1].slug);
  assert.deepEqual(foreign.history,[]);
  const earlyRoutes=await withDispatchClock(clock=>compareEarlyRoutes(all.slice(0,100),
    (token,slug,status,capture,direct)=>shopRequest(token,slug,status,{action:'history'},capture,clock,direct)));
  const beforeSurge=requests;
  const sustained=await withDispatchClock(clock=>sustainedHistory(all,
    (token,slug,status,capture)=>shopRequest(token,slug,status,{action:'history'},capture,clock),true));
  sustained.requests=requests-beforeSurge;
  const surge=sustained.waves[0];
  async function timedRoute(useFunctions,repeat=false,paged=false){
    const before=requests;
    try{
      const result=await withDispatchClock(clock=>{
        const request=(token,slug,status,body,capture)=>shopRequest(token,slug,status,body,capture,clock,useFunctions);
        const read=paged?firstPageRead(request):(token,slug,status,capture)=>request(token,slug,status,{action:'history'},capture);
        return historyRamp(all,read,true,repeat);
      });
      result.requests=requests-before;
      return result;
    }catch(error){
      if(error.code?.startsWith('HISTORY_READS_')){
        error.code+=(useFunctions?'_FUNCTIONS':'_HOSTING')+(paged?'_FIRST_PAGE':repeat?'_REPEAT':'_RAMP');
      }
      throw error;
    }
  }
  // Reverse the order for the 1,000-session repeat to expose order and warm-up effects.
  const ramp=await timedRoute(false);
  const functionsRamp=await timedRoute(true);
  const functionsRepeat=await timedRoute(true,true);
  const hostingRepeat=await timedRoute(false,true);
  // Bracket Hosting with direct Functions reads of the same page. Keep the
  // authenticated users, timing headers and strict response checks identical.
  const pagedFunctions=await timedRoute(true,true,true);
  const pagedHosting=await timedRoute(false,true,true);
  // Same first page, shoppers and Hosting route as the burst. Bound only
  // client concurrency and measure the time to finish all ten waves.
  async function pacedPages(){
    const beforePaced=requests;
    const paced=await withDispatchClock(clock=>{
      const read=firstPageRead((token,slug,status,body,capture)=>
        shopRequest(token,slug,status,body,capture,clock));
      return sustainedHistory(all,read,true);
    });
    const {waves,...pagedPaced}=paced;
    pagedPaced.requests=requests-beforePaced;
    pagedPaced.waveCount=waves.length;
    return pagedPaced;
  }
  const pagedPaced=await pacedPages();
  // Counterbalance warm-up and run order. Collect independent samples and
  // never make elapsed time on a shared CI runner a pass/fail threshold.
  const pacedRepeat=await pacedPages();
  const burstRepeat=await timedRoute(false,true,true);
  const pagedFunctionsRepeat=await timedRoute(true,true,true);
  // Reuse one late session per shop without another sign-in. Check its own
  // receipt, then verify that switching storefronts reveals no order history.
  const tail=all.slice(-stores),postStart=performance.now(),priorRequests=requests;
  assert.equal(new Set(tail.map(session=>session.slug)).size,stores);
  await Promise.all(tail.map(async({idToken,slug,id,key,total},i)=>{
    const request={action:'checkOrder',method:'collection',key,items:[{id:'sample',price:total,quantity:1}]};
    assert.deepEqual(await shopRequest(idToken,slug,200,request),
      {slug,name:slug,synthetic:true,acceptingOrders:false,id,total,status:'pending',method:'collection'});
    const other=tail[(i+1)%tail.length].slug;
    assert.notEqual(other,slug);
    const foreign=await history(idToken,other,200);
    assert.equal(foreign.slug,other);
    assert.deepEqual(foreign.history,[]);
  }));
  const afterLoad={sessions:tail.length,requests:requests-priorRequests,elapsedMs:Math.round(performance.now()-postStart)};
  // Concentrate one wave on a single storefront. A neighbour's key must
  // behave like a missing order even when both customers bought here.
  const crowd=all.filter(session=>session.slug===all[0].slug);
  assert.equal(crowd.length,users/stores);
  assert.equal(new Set(crowd.map(session=>session.key)).size,crowd.length);
  const singleStart=performance.now(),baseline=requests;
  const lookup=(token,{slug,key,total})=>shopRequest(token,slug,200,{
    action:'checkOrder',key,method:'collection',items:[{id:'sample',price:total,quantity:1}]
  });
  await Promise.all(crowd.map(async session=>{
    const {idToken,slug,id,total}=session;
    assert.deepEqual(await lookup(idToken,session),
      {slug,name:slug,synthetic:true,acceptingOrders:false,id,total,status:'pending',method:'collection'});
  }));
  let missing=0;
  await Promise.all(crowd.map(async({uid,idToken,slug},index)=>{
    const neighbour=crowd[(index+1)%crowd.length];
    const lookupId=digest(JSON.stringify([uid,neighbour.key]));
    assert.deepEqual(await lookup(idToken,neighbour),
      {slug,name:slug,synthetic:true,acceptingOrders:false,found:false,lookupId});
    missing++;
  }));
  const singleShop={sessions:crowd.length,requests:requests-baseline,missing,elapsedMs:Math.round(performance.now()-singleStart)};
  const reader=await signIn(pagedReader);
  const priorPages=requests;
  const resumedPages=await resumePages(shopRequest,reader,sessions[0],sessions[1].slug,pagedReader.ids);
  resumedPages.requests=requests-priorPages;
  return {earlyRoutes,resumedPages,sessions:sessions.length,elapsedMs,crossShopChecks:sessions.length,mixed,recovery,authenticated,surge,sustained,ramp,functionsRamp,functionsRepeat,hostingRepeat,pagedHosting,pagedPaced,pacedRepeat,burstRepeat,pagedFunctions,pagedFunctionsRepeat,afterLoad,singleShop};
}
// Replay existing synthetic orders only. A retry must never reserve stock or write another order.
async function recoveryTraffic(db,shoppers,shops){
  const readOnly={
    collection:name=>db.collection(name),
    runTransaction:fn=>db.runTransaction(tx=>fn({get:ref=>tx.get(ref),getAll:(...refs)=>tx.getAll(...refs)}))
  };
  const times={lookup:[],retry:[],changed:[],foreign:[]};
  const modes=Object.keys(times);
  let cursor=0,active=0,peak=0;
  async function worker(){
    while(cursor<shoppers.length){
      const index=cursor++,user=shoppers[index];
      const {uid,key,id,total}=user;
      const actor={uid,firebase:{sign_in_provider:'password'}};
      for(let offset=0;offset<modes.length;offset++){
        // Rotate the first action so all four operations run concurrently.
        const mode=modes[(index+offset)%modes.length];
        const slug=mode==='foreign'?shops[(index+1)%shops.length].slug:user.shop.slug;
        const action=mode==='lookup'||mode==='foreign'?'checkOrder':'checkout';
        const items=[{id:'sample',quantity:mode==='changed'?2:1,price:total}];
        const start=performance.now();
        peak=Math.max(peak,++active);
        const {status,body}=await access(readOnly,{slug,action,key,items,method:'collection'},actor);
        active--;
        times[mode].push(performance.now()-start);
        if(mode==='changed'){
          assert.equal(status,409);
          continue;
        }
        assert.equal(status,200);
        const summary={slug,name:slug,synthetic:true,acceptingOrders:false};
        if(mode==='foreign'){
          assert.notEqual(slug,user.shop.slug);
          assert.deepEqual(body,{...summary,found:false,lookupId:id});
        }else{
          assert.deepEqual(body,{...summary,id,total,status:'pending',method:'collection'});
        }
      }
    }
  }
  const start=performance.now();
  const results=await Promise.allSettled(Array.from({length:limit},worker));
  const elapsed=performance.now()-start;
  const failure=results.find(r=>r.status==='rejected');
  if(failure)throw failure.reason;
  const operations={};
  for(const [mode,samples] of Object.entries(times)){
    samples.sort((a,b)=>a-b);
    assert.equal(samples.length,users);
    const at=q=>Number(samples[Math.ceil(q*samples.length)-1].toFixed(2));
    operations[mode]={count:samples.length,p50Ms:at(.5),p95Ms:at(.95),p99Ms:at(.99)};
  }
  return {users:shoppers.length,peak,elapsedMs:Math.round(elapsed),operations};
}
async function measure(db,auth){
  localOnly();
  const run=randomUUID(),now=Date.now();
  const shops=Array.from({length:stores},(_,index)=>{
    const owner='fixture-'+run+'-'+index,slug='test-'+digest(owner).slice(0,32);
    return {owner,slug,ref:db.collection('previewBusinesses').doc(slug)};
  });
  const shoppers=Array.from({length:users},(_,index)=>{
    const uid='customer-'+run+'-'+index;
    const key=randomUUID();
    return {uid,key,id:digest(JSON.stringify([uid,key])),shop:shops[index%stores],total:1000+index};
  });
  // Before provisioning, an unavailable shop must stop at the three access
  // documents. Do not read the shopper's receipt before checking access.
  let batches=0;
  const guarded={
    collection:name=>db.collection(name),
    runTransaction:callback=>db.runTransaction(tx=>callback({
      getAll:(...refs)=>{
        batches++;
        assert.deepEqual(refs.map(ref=>ref.id),[shops[0].slug,'subscription','shop']);
        return tx.getAll(...refs);
      },
      get:()=>assert.fail('Unexpected separate read for an unavailable storefront')
    }))
  };
  for(const action of ['checkOrder','history']){
    batches=0;
    const input=action==='history'?{}:{key:shoppers[0].key,method:'collection',
      items:[{id:'sample',quantity:1,price:1000}]};
    const unavailable=await access(guarded,{slug:shops[0].slug,action,...input},
      {uid:shoppers[0].uid,firebase:{sign_in_provider:'password'}});
    assert.deepEqual(unavailable,{status:403});
    assert.equal(batches,1);
  }
  // Create-only writes in the disposable demo project. Exclude fixture setup from timings.
  for(const {owner,slug,ref} of shops){
    const batch=db.batch(),privateData=ref.collection('privatePreview');
    batch.create(ref,{syntheticOwner:owner,
      services:[{id:'cut',active:true,name:'Cut',durationMinutes:30,price:25}],
      staff:[{id:'stylist',active:true,name:'Stylist',serviceIds:['cut']}],
      workingHours:{monday:{open:'09:00',close:'17:00'}},
      business:{slug,name:slug,published:true,acceptingBookings:false}});
    batch.create(privateData.doc('subscription'),startTrial(null,slug,now));
    batch.create(privateData.doc('shop'),{owner,business:slug,synthetic:true,listed:true,revision:0,products:[]});
    for(const user of shoppers.filter(u=>u.shop.slug===slug)){
      batch.create(ref.collection('practiceOrders').doc(user.id),{customer:user.uid,
        status:'pending',total:user.total,createdAt:now,method:'collection',
        signature:JSON.stringify(['collection',[['sample',1,user.total]]]),
        lines:[{id:'sample',name:'Sample',quantity:1,price:user.total}],costs:{internal:10}});
    }
    await batch.commit();
  }
  // The three baseline passes use the same users and concurrency. Fixture writes have already warmed
  // Firestore, so the first wave is not a measurement of a production cold start.
  async function sample(concurrency=limit){
    const times=[],initial=[];
    let cursor=0,active=0,peak=0;
    async function worker(){
      while(cursor<users){
        const index=cursor++,user=shoppers[index];
        const actor={uid:user.uid,firebase:{sign_in_provider:'password'}};
        // Include launch skew from the shared start for the simultaneous wave.
        const started=concurrency===users?start:performance.now();
        peak=Math.max(peak,++active);
        const {status,body}=await access(db,{slug:user.shop.slug,action:'history'},actor);
        const duration=performance.now()-started;
        times.push(duration);
        if(index<concurrency)initial.push(duration);
        active--;
        assert.equal(status,200);
        assert.equal(body.slug,user.shop.slug);
        assert.equal(body.synthetic,true);
        assert.equal(body.acceptingOrders,false);
        assert.equal(body.history.length,1);
        const [order]=body.history;
        assert.equal(order.id,user.id);
        assert.equal(order.total,user.total);
        assert.ok(!Object.hasOwn(order,'customer')&&!Object.hasOwn(order,'costs'));
      }
    }
    const start=performance.now();
    const results=await Promise.allSettled(Array.from({length:concurrency},worker));
    const elapsed=performance.now()-start;
    const failed=results.find(r=>r.status==='rejected');
    if(failed)throw failed.reason;
    assert.equal(times.length,users);
    assert.equal(peak,concurrency);
    assert.equal(initial.length,concurrency);
    initial.sort((a,b)=>a-b);
    times.sort((a,b)=>a-b);
    const quantile=q=>Number(times[Math.ceil(q*times.length)-1].toFixed(2));
    return {users,peak,initialWaveP95Ms:Number(initial[Math.ceil(concurrency*.95)-1].toFixed(2)),elapsedMs:Math.round(elapsed),
      readsPerSecond:Math.round(users*1000/elapsed),p50Ms:quantile(.5),p95Ms:quantile(.95),p99Ms:quantile(.99)};
  }
  const first=await sample();
  const repeats=[await sample(),await sample()];
  const recovery=await recoveryTraffic(db,shoppers,shops);
  // One wave of 1,000 handler calls. The Firestore SDK may queue RPCs internally.
  const burst=await sample(users);
  const afterBurst=await sample();
  for(let i=0;i<stores;i++){
    const other=shops[(i+1)%stores];
    const response=await access(db,{slug:other.slug,action:'history'},
      {uid:shoppers[i].uid,firebase:{sign_in_provider:'password'}});
    assert.equal(response.status,200);
    assert.deepEqual(response.body.history,[]);
  }
  // In a separate fixture, exercise ties across page boundaries without changing timed samples.
  const reader={uid:'paged-'+run,firebase:{sign_in_provider:'password'}};
  const historyPage=(shop,actor,cursor)=>access(db,{slug:shop.slug,action:'history',cursor},actor);
  const seed=db.batch();
  const ids=Array.from({length:51},(_,i)=>digest(run+'-page-'+i));
  for(const id of ids){
    seed.create(shops[0].ref.collection('practiceOrders').doc(id),{customer:reader.uid,
      status:'fulfilled',total:500,createdAt:now,lines:[{name:'Sample',quantity:1,price:500,cost:10}],
      returnCase:{kind:'return',status:'requested',requestedAt:now,actor:'internal-only',
        selected:[{name:'Sample',quantity:1,price:500,cost:10}],quantities:[1],amount:500,reason:'Damaged'}});
  }
  await seed.commit();
  const seen=[];
  let cursor=null;
  for(const size of [25,25,1]){
    const {body,status}=await historyPage(shops[0],reader,cursor);
    assert.equal(status,200);
    assert.equal(body.history.length,size);
    for(const receipt of body.history){
      assert.equal(receipt.lines[0].cost,undefined);
      assert.equal(receipt.returnCase.actor,undefined);
      assert.equal(receipt.returnCase.selected[0].cost,undefined);
      assert.equal(receipt.returnCase.selected[0].price,500);
      assert.equal(receipt.returnCase.reason,'Damaged');
    }
    seen.push(...body.history.map(o=>o.id));
    cursor=body.nextCursor;
    if(size===25){
      assert.equal(cursor,seen.at(-1));
      assert.equal((await historyPage(shops[1],reader,cursor)).status,404);
      assert.equal((await historyPage(shops[0],{...reader,uid:shoppers[0].uid},cursor)).status,404);
    }
  }
  assert.equal(cursor,null);
  assert.deepEqual(seen.sort(),ids.sort());
  const retry=await access(db,{slug:shops[0].slug,action:'requestReturn',id:ids[0],
    kind:'return',quantities:[1],reason:'Damaged'},reader);
  assert.equal(retry.status,200);
  assert.equal(retry.body.returnCase.actor,undefined);
  assert.equal(retry.body.returnCase.selected[0].cost,undefined);
  assert.deepEqual(retry.body.returnCase.quantities,[1]);
  const legacy=await access(db,{slug:shops[0].slug,action:'history'},reader);
  assert.equal(legacy.status,200);
  assert.equal(legacy.body.history.length,51);
  assert.ok(legacy.body.history.every(item=>!Object.hasOwn(item.returnCase,'actor')&&
    !Object.hasOwn(item.lines[0],'cost')&&!Object.hasOwn(item.returnCase.selected[0],'cost')));
  // A purchase committed after page one must not displace an older order on page two.
  const before=(await historyPage(shops[0],reader,null)).body;
  const previous=await historyPage(shops[0],reader,before.nextCursor);
  const lateId=digest(run+'-newer');
  const purchase=db.batch();
  purchase.create(shops[0].ref.collection('practiceOrders').doc(lateId),{
    customer:reader.uid,status:'pending',total:700,createdAt:now+1,
    lines:[{name:'New sample',quantity:1,price:700}]
  });
  await purchase.commit();
  const resumed=await historyPage(shops[0],reader,before.nextCursor);
  assert.deepEqual(resumed,previous);
  const last=(await historyPage(shops[0],reader,resumed.body.nextCursor)).body;
  assert.equal(last.nextCursor,null);
  const original=[...before.history,...resumed.body.history,...last.history].map(o=>o.id);
  assert.deepEqual(original.sort(),ids);
  const refreshed=(await historyPage(shops[0],reader,null)).body;
  assert.equal(refreshed.history.length,25);
  assert.equal(refreshed.history[0].id,lateId);
  assert.deepEqual(refreshed.history.slice(1),before.history.slice(0,-1));
  const routes=auth?await measureRoutes(auth,shoppers,{uid:reader.uid,shop:shops[0],ids:[lateId,...ids.slice().reverse()]}):undefined;
  return {pagedOrders:seen.length,stableAfterInsert:true,recovery,burst,afterBurst,routes,stores,crossShopChecks:stores,...first,repeats};
}
// Keep the owner-facing Actions summary independent of verbose emulator logs.
// Only fixed labels and checked, aggregate numbers may reach Markdown.
function historySummary({earlyRoutes,sustained}){
  assert.equal(earlyRoutes.length,2);
  assert.equal(sustained.waves.length,10);
  const lines=['### Shop history on local emulators','',
    'The same 100 shoppers swapped routes between the first two waves. Then 1,000 synthetic shoppers read in ten groups of 100. This does not verify production capacity.','',
    '| Route and wave | Reads | Request p95 (ms) | Slow reads | Mean dispatch to handler (ms) | Mean handler (ms) |',
    '|---|---:|---:|---:|---:|---:|'];
  function row(label,reads,p95,tail){
    assert.equal(tail.count,Math.ceil(reads/20));
    const values=[reads,p95,tail.count,tail.dispatchToHandler,tail.handler];
    assert.ok(values.every(n=>Number.isFinite(n)&&n>=0));
    lines.push('| '+label+' | '+values.join(' | ')+' |');
  }
  for(const [i,wave] of earlyRoutes.entries()){
    for(const key of ['hosting','functions']){
      const route=wave[key];
      assert.equal(route.count,50);
      row((key==='hosting'?'Hosting ':'Direct Functions ')+(i+1),route.count,route.p95Ms,route.tail);
    }
  }
  for(const [i,wave] of sustained.waves.entries()){
    assert.equal(wave.requests,100);
    row('Sustained '+(i+1),wave.requests,wave.p95Ms,wave.slowestFivePercent);
  }
  lines.push('','Slow reads are the slowest 5% in each row, rounded up. Request times exclude waiting for earlier groups.','');
  return lines.join('\n');
}
module.exports={historySummary,compareEarlyRoutes,measure,firstPageRead,shopTimings,historySurge,sustainedHistory,historyRamp,historyTiming,historyPhases,dispatchPhases,withDispatchClock};

if(require.main===module){
  localOnly();
  const {initializeApp,deleteApp}=require('firebase-admin/app');
  const {getFirestore}=require('firebase-admin/firestore');
  const app=initializeApp({projectId:project});
  const {getAuth}=require('firebase-admin/auth');
  measure(getFirestore(app),getAuth(app)).then(metrics=>console.log('SHOP_HISTORY_EMULATOR',JSON.stringify(metrics)))
    .finally(()=>deleteApp(app)).catch(error=>{console.error('Capacity check failed',error.name,error.code,error.stack?.split('\n').find(line=>line.includes('shop-history-capacity.cjs:')));process.exitCode=1;});
}
