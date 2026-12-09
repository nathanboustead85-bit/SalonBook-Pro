'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict');
const {createGatewayTransport}=require('./gateway-transport.cjs');
const request={route:'booking',authorization:'Bearer customer.token.signature',rawBody:Buffer.from('{}')};
const audience='https://europe-west2-boustio-staging.cloudfunctions.net/stagingBookingWriter';
test('disabled gateway never accesses dependencies',async()=>{
 const send=createGatewayTransport({approved:false,getServiceToken:()=>assert.fail('token'),fetcher:()=>assert.fail('fetch')});
 await assert.rejects(send(request),/disabled/);
});
test('fixed destination and distinct credentials',async()=>{
 const body={synthetic:true,appointmentId:'a'.repeat(64),acceptingBookings:false};
 const response=new Response(JSON.stringify(body),{headers:{'Content-Type':'application/json'}});
 const send=createGatewayTransport({approved:true,getServiceToken:async a=>{assert.equal(a,audience);return 'server.token.signature';},fetcher:async(url,o)=>{
 assert.equal(url,audience+'/api/synthetic-booking');assert.equal(o.method,'POST');assert.equal(o.redirect,'error');assert.equal(o.cache,'no-store');assert.equal(o.headers.Authorization,request.authorization);assert.equal(o.headers['X-Serverless-Authorization'],'Bearer server.token.signature');assert.equal(o.headers.Origin,'https://boustio-staging.web.app');assert.equal(o.body,request.rawBody);assert.ok(o.signal);return response;
 }});
 assert.deepEqual(await send(request),{status:200,body});
});
test('invalid requests never obtain credentials',async()=>{
 const send=createGatewayTransport({approved:true,getServiceToken:()=>assert.fail('token'),fetcher:()=>assert.fail('fetch')});
 for(const change of [{route:'https://evil.example'},{route:'__proto__'},{authorization:'invalid'},{authorization:'Bearer a.b.c\n'},{rawBody:'{}'},{rawBody:Buffer.alloc(4097)}])await assert.rejects(send({...request,...change}),/Invalid gateway request/);
});
test('invalid or reused platform token never reaches network',async()=>{
 for(const token of [null,'invalid','customer.token.signature','a.b.c\n']){
 const send=createGatewayTransport({approved:true,getServiceToken:async()=>token,fetcher:()=>assert.fail('fetch')});
 await assert.rejects(send(request),/Invalid platform credential/);
 }
});
test('dependency failures propagate without retry',async()=>{
 let calls=0;
 const send=createGatewayTransport({approved:true,getServiceToken:async()=> 'server.token.signature',fetcher:async()=>{calls++;throw Error('offline');}});
 await assert.rejects(send(request),/offline/);assert.equal(calls,1);
});
