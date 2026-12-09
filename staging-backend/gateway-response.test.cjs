'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict');
const {sanitizeBookingResponse}=require('./gateway-response.cjs');
const valid={synthetic:true,appointmentId:'a'.repeat(64),acceptingBookings:false};
const response=(body,status=200)=>new Response(body,{status,headers:{'Content-Type':'application/json'}});
test('valid synthetic confirmation survives',async()=>assert.deepEqual(await sanitizeBookingResponse(response(JSON.stringify(valid))),{status:200,body:valid}));
test('invalid confirmations fail closed',async()=>{
 for(const body of [null,[],{...valid,synthetic:false},{...valid,acceptingBookings:true},{...valid,appointmentId:'invalid'},{...valid,secret:'private'}])assert.equal((await sanitizeBookingResponse(response(JSON.stringify(body)))).status,503);
});
test('malformed, oversized and non JSON responses fail closed',async()=>{
 for(const r of [response('{'),response('x'.repeat(4097)),response(Uint8Array.of(255)),new Response(JSON.stringify(valid))])assert.equal((await sanitizeBookingResponse(r)).status,503);
});
test('error responses never expose upstream details',async()=>{
 for(const status of [400,401,403,409,500,502])assert.deepEqual(await sanitizeBookingResponse(response('private upstream details',status)),{status:status>=500?503:status,body:{error:'Unavailable',acceptingBookings:false}});
});
