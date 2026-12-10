import {test} from "node:test";
import assert from "node:assert/strict";
import {createEmulatorBookingClient} from "../web/emulator-booking-client.mjs";
function receipt(body){const d=JSON.parse(body);return {receiptVersion:1,accepted:true,status:"accepted",appointmentId:d.appointmentId,businessId:d.businessId,actorId:d.actorId,requestId:d.requestId,revision:1};}
test("lost response retains exact booking and retry confirms once",async()=>{
 let calls=[],n=0,uid="customer";
 const client=createEmulatorBookingClient({origin:"http://127.0.0.1:8080",getIdentity:async()=>({uid,token:"token"}),makeId:()=>String(++n),fetchImpl:async(url,options)=>{
 calls.push(options.body);
 if(calls.length===1)throw Error("Connection lost");
 return {ok:true,json:async()=>({receipt:receipt(options.body)})};
 }});
 await assert.rejects(client.submit({businessId:"business",serviceId:"cut",staffId:"staff",date:"2027-01-01",startTime:"09:00"}),/Connection lost/);
 assert.equal(client.hasPending(),true);
 await assert.rejects(client.submit({}),/Resolve pending/);
 uid="other";await assert.rejects(client.retry(),/identity changed/);
 uid="customer";assert.deepEqual(await client.retry(),receipt(calls[0]));
 assert.equal(calls.length,2);assert.equal(calls[0],calls[1]);assert.equal(client.hasPending(),false);
});
test("rejects non-emulator origin",()=>assert.throws(()=>createEmulatorBookingClient({origin:"https://boustio.co.uk"}),/Loopback/));

const draft={businessId:"business",serviceId:"cut",staffId:"staff",date:"2027-01-01",startTime:"09:00"};
test("concurrent retry shares one in-flight request after interrupted connection",async()=>{
 let calls=0,n=0,release;
 const client=createEmulatorBookingClient({origin:"http://localhost:8080",getIdentity:async()=>({uid:"customer",token:"token"}),makeId:()=>String(++n),fetchImpl:async(url,options)=>{
  if(++calls===1)throw Error("offline");
  await new Promise(resolve=>{release=resolve;});
  return {ok:true,json:async()=>({receipt:receipt(options.body)})};
 }});
 await assert.rejects(client.submit(draft),/offline/);
 const first=client.retry(),second=client.retry();
 assert.equal(first,second);
 await Promise.resolve();
 assert.equal(calls,2);
 release();
 assert.equal((await first).accepted,true);
 assert.deepEqual(await second,await first);
 assert.equal(client.hasPending(),false);
});
test("HTTP rejection and malformed response preserve the original request for recovery",async()=>{
 let calls=[],n=0;
 const client=createEmulatorBookingClient({origin:"http://localhost:8080",getIdentity:async()=>({uid:"customer",token:"token"}),makeId:()=>String(++n),fetchImpl:async(url,options)=>{
  calls.push(options.body);
  if(calls.length===1)return {ok:false,status:503};
  if(calls.length===2)return {ok:true,json:async()=>({})};
  return {ok:true,json:async()=>({receipt:receipt(options.body)})};
 }});
 await assert.rejects(client.submit(draft),/503/);
 assert.equal(client.hasPending(),true);
 await assert.rejects(client.retry(),/Missing booking receipt/);
 assert.equal(client.hasPending(),true);
 await client.retry();
 assert.equal(new Set(calls).size,1);
 assert.equal(client.hasPending(),false);
});
test("expired authentication cannot send pending booking until identity is restored",async()=>{
 let identity={uid:"customer",token:"old"},calls=[],n=0;
 const client=createEmulatorBookingClient({origin:"http://localhost:8080",getIdentity:async()=>identity,makeId:()=>String(++n),fetchImpl:async(url,options)=>{
  calls.push(options);
  if(calls.length===1)throw Error("offline");
  return {ok:true,json:async()=>({receipt:receipt(options.body)})};
 }});
 await assert.rejects(client.submit(draft),/offline/);
 identity=null;
 await assert.rejects(client.retry(),/Authentication required/);
 assert.equal(calls.length,1);
 identity={uid:"customer",token:"refreshed"};
 await client.retry();
 assert.equal(calls[0].body,calls[1].body);
 assert.equal(calls[1].headers.Authorization,"Bearer refreshed");
});

test("competing submissions cannot receive the active booking confirmation",async()=>{
 let calls=[],n=0,release,started;
 const entered=new Promise(resolve=>{started=resolve;});
 const client=createEmulatorBookingClient({origin:"http://localhost:8080",getIdentity:async()=>({uid:"customer",token:"token"}),makeId:()=>String(++n),fetchImpl:async(url,options)=>{
  calls.push(JSON.parse(options.body));
  await new Promise(resolve=>{release=resolve;started();});
  return {ok:true,json:async()=>({receipt:receipt(options.body)})};
 }});
 const first=client.submit(draft);
 await entered;
 try{
  await assert.rejects(client.submit({...draft,startTime:"10:00"}),/Booking already pending/);
  await assert.rejects(client.submit(draft),/Booking already pending/);
  assert.equal(calls.length,1);
  assert.equal(calls[0].startTime,"09:00");
 }finally{release();}
 await first;
 assert.equal(client.hasPending(),false);
});

test("mismatched receipt fields retain the exact pending booking",async()=>{
 let n=0,calls=[],field=0;
 const invalid=[{actorId:"other"},{businessId:"other"},{appointmentId:"other"},{requestId:"other"},{revision:2},{accepted:false},{status:"rejected"},{receiptVersion:2}];
 const client=createEmulatorBookingClient({origin:"http://localhost:8080",getIdentity:async()=>({uid:"customer",token:"token"}),makeId:()=>String(++n),fetchImpl:async(url,options)=>{
  calls.push(options.body);
  const value={...receipt(options.body),...invalid[field++]};
  return {ok:true,json:async()=>({receipt:value})};
 }});
 await assert.rejects(client.submit(draft),/Invalid booking receipt/);
 for(let i=1;i<invalid.length;i++){assert.equal(client.hasPending(),true);await assert.rejects(client.retry(),/Invalid booking receipt/);}
 assert.equal(client.hasPending(),true);
 assert.deepEqual(await client.retry(),receipt(calls[0]));
 assert.equal(new Set(calls).size,1);
 assert.equal(client.hasPending(),false);
});
