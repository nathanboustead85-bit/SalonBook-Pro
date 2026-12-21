'use strict';
const test=require('node:test'),a=require('node:assert/strict');
const {verify,leaseValid}=require('./job/caller.cjs');
const session='abcd1234abcd',ctx={session,execution:'s1-'+session+'-test',write:true};
const active={...ctx,project:'boustio-staging',database:'boustio-synthetic',state:'running',start:1,end:900001,at:1000,ownerAtMs:1000,observedMs:1000};
const fixture={session,valid:'a.a.a',expired:'b.b.b',revoked:'c.c.c',disabled:'d.d.d',foreign:'e.e.e',
 booking:{requestId:'s1-'+session,start:'09:00',date:'2027-02-01',staffId:'test-a',serviceId:'test-b'}};
function fake(){
 const events=[], calls=[];
 return {events,calls,clock:()=>1001,identity:async()=> 'platform.test.only',lease:async()=>active,
  report:v=>events.push(v),send:async(url,opt)=>{
   calls.push(url);
   a.equal(opt.redirect,'error');
   a.equal(opt.headers['X-Serverless-Authorization'],'Bearer platform.test.only');
   a.match(url,/^https:\/\/europe-west2-boustio-staging\.cloudfunctions\.net\/staging(Calendar|BookingWriter)\//);
   const status=opt.method==='GET'?(calls.length===1?200:401):(calls.length===9?409:200);
   return Response.json({acceptingBookings:false,...(status===200?
    {synthetic:true,...(opt.body?{appointmentId:'a'.repeat(64)}:{appointments:[]})}:{error:'Unavailable'})},{status});
  }};
}
test('one empty read, five denials, create, replay and conflict reserve 12 hops',async()=>{
 const io=fake();
 a.equal(await verify(ctx,io,fixture),12);
 a.equal(io.calls.length,9);
 a.deepEqual(io.events.map(e=>e.status),[200,401,401,401,401,401,200,200,409]);
 a.doesNotMatch(JSON.stringify(io.events),/Bearer|appointmentId|staffId/);
});
test('read-only never calls writer',async()=>{
 const io=fake();
 io.lease=async()=>({...active,write:false});
 a.equal(await verify({...ctx,write:false},io,fixture),6);
 a.ok(io.calls.every(url=>url.includes('stagingCalendar')));
});
test('wrong project, database, execution, stale or stopped lease fail closed',()=>{
 for (const patch of [{project:'DEV'},{database:'(default)'},{execution:'other'},{state:'stopped'},{at:2000},{end:900002},{write:false}])
  a.equal(leaseValid({...active,...patch},ctx,1001),false);
 a.equal(leaseValid(active,ctx,11000),false);
});
test('stop arriving during identity resolution prevents dispatch',async()=>{
 const io=fake();
 let n=0;
 io.lease=async()=>++n===1?active:{...active,state:'stopped'};
 await a.rejects(verify(ctx,io,fixture));a.equal(io.calls.length,0);
});
test('no retries or false passes on unavailable endpoint or nonempty fixture',async()=>{
 for (const response of [new Response('',{status:503}),Response.json({acceptingBookings:false,synthetic:true,appointments:[{}]})]){
  const io=fake();let n=0;
  io.send=async()=>{n++;return response};
  await a.rejects(verify(ctx,io,fixture));a.equal(n,1);
 }
});
test('unexpected response data stops the sequence without recording it',async()=>{
 const io=fake();
 io.send=async()=>Response.json({synthetic:true,acceptingBookings:false,appointments:[],extra:'unexpected'});
 await a.rejects(verify(ctx,io,fixture));a.deepEqual(io.events,[]);
});

test('last lease cannot extend phone consent or telemetry after controller loss',()=>{
 const last={...active,at:26000,observedMs:26000};
 a.equal(leaseValid(last,ctx,30999),true);
 a.equal(leaseValid(last,ctx,31000),false);
 a.equal(leaseValid({...last,observedMs:20000},ctx,30000),false);
 for(const patch of [{ownerAtMs:undefined},{observedMs:undefined},{ownerAtMs:26001},{observedMs:26001}])
  a.equal(leaseValid({...last,...patch},ctx,26001),false);
});
