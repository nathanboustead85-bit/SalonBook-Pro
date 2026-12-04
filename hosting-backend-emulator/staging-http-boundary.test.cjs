const {test}=require('node:test'),a=require('node:assert/strict');
const {rehearse,entry}=require('./staging-http-boundary.cjs');
const req={method:'GET',url:'/api/business-setup?calendar=1',origin:'https://boustio-staging.web.app',authorization:'Bearer abc.def.ghi'};
const ok=async()=>({status:200,body:{synthetic:true,acceptingBookings:false,appointments:[]}});
test('public entry remains disabled',()=>a.equal(entry().status,503));
test('valid synthetic response is non-cacheable',async()=>{const r=await rehearse(req,ok);a.equal(r.status,200);a.equal(r.headers['Cache-Control'],'no-store');});
test('invalid requests never reach reader',async()=>{for(const [patch,status] of [[{method:'POST'},405],[{url:'/other'},404],[{origin:'https://foreign.example'},403],[{body:{}},400],[{authorization:'bad'},401]]){a.equal((await rehearse({...req,...patch},()=>{throw Error('unexpected reader')})).status,status);}});
test('reader errors and unsafe payloads fail closed',async()=>{for(const body of [{synthetic:false,acceptingBookings:false,appointments:[]},{synthetic:true,acceptingBookings:true,appointments:[]},{synthetic:true,acceptingBookings:false,appointments:[{privateNote:'secret'}]}])a.equal((await rehearse(req,async()=>({status:200,body}))).status,503);a.equal((await rehearse(req,async()=>{throw Error('secret')})).status,503);});
test('unauthorised response does not disclose backend details',async()=>{const r=await rehearse(req,async()=>({status:403,body:{secret:'private'}}));a.equal(r.status,403);a.equal(r.body.secret,undefined);});
