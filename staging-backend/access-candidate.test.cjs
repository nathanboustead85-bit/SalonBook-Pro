const {test}=require('node:test');const assert=require('node:assert/strict');const {prepare,activationEnabled}=require('./access-candidate.cjs');
const req={method:'GET',path:'/api/business-setup?calendar=1',authorization:'Bearer user.test.token'};
test('separate credentials, no arbitrary forwarded headers',async()=>{
 const result=await prepare({...req,headers:{'X-Other':'bad'}},async()=>true,async a=>{assert.equal(a,'synthetic-audience');return 'service.test.token';},'synthetic-audience');
 assert.deepEqual(result.headers,{Authorization:req.authorization,'X-Serverless-Authorization':'Bearer service.test.token'});assert.equal(result.redirect,'error');assert.equal(activationEnabled,false);
});
test('reject invalid requests before service credential acquisition',async()=>{
 let calls=0;const issue=async()=>{calls++;return 'service.test.token';};
 for(const r of [{...req,method:'POST'},{...req,path:'/other'},{...req,serverlessAuthorization:'spoof'},{...req,authorization:'bad'},{...req,body:{}}])assert.equal(await prepare(r,async()=>true,issue,'synthetic'),null);
 assert.equal(await prepare(req,async()=>false,issue,'synthetic'),null);assert.equal(calls,0);
 assert.equal(await prepare(req,async()=>true,async()=>{throw Error('unavailable')},'synthetic'),null);
 assert.equal(await prepare(req,async()=>true,async()=> 'user.test.token','synthetic'),null);
});
