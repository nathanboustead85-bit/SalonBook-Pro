import {test} from "node:test";
import assert from "node:assert/strict";
import {createEmulatorBookingClient} from "../web/emulator-booking-client.mjs";
test("lost response retains exact booking and retry confirms once",async()=>{
 let calls=[],n=0,uid="customer";
 const client=createEmulatorBookingClient({origin:"http://127.0.0.1:8080",getIdentity:async()=>({uid,token:"token"}),makeId:()=>String(++n),fetchImpl:async(url,options)=>{
 calls.push(options.body);
 if(calls.length===1)throw Error("Connection lost");
 return {ok:true,json:async()=>({receipt:{confirmed:true}})};
 }});
 await assert.rejects(client.submit({businessId:"business",serviceId:"cut",staffId:"staff",date:"2027-01-01",startTime:"09:00"}),/Connection lost/);
 assert.equal(client.hasPending(),true);
 await assert.rejects(client.submit({}),/Resolve pending/);
 uid="other";await assert.rejects(client.retry(),/identity changed/);
 uid="customer";assert.deepEqual(await client.retry(),{confirmed:true});
 assert.equal(calls.length,2);assert.equal(calls[0],calls[1]);assert.equal(client.hasPending(),false);
});
test("rejects non-emulator origin",()=>assert.throws(()=>createEmulatorBookingClient({origin:"https://boustio.co.uk"}),/Loopback/));
