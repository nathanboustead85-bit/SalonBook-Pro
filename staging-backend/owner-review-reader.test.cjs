'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict');
const {readOwnerReview}=require('./owner-review-reader.cjs');
const context={runId:123,ownerId:456,environmentId:789,token:'fixture'};
const approved=[{state:'approved',user:{id:456},environments:[{id:789,name:'boustio-staging'}]}];
test('uses fixed authenticated read-only endpoint',async()=>{
 const result=await readOwnerReview({...context,fetcher:async(url,options)=>{
 assert.equal(url,'https://api.github.com/repos/nathanboustead85-bit/SalonBook-Pro/actions/runs/123/approvals');
 assert.equal(options.method,'GET');assert.equal(options.redirect,'error');assert.equal(options.headers.Authorization,'Bearer fixture');
 return {status:200,json:async()=>approved};
 }});
 assert.deepEqual(result,{runId:123,ownerId:456,environmentId:789});
});
test('rejects unavailable history',async()=>{for(const status of [401,403,404,429,500])await assert.rejects(readOwnerReview({...context,fetcher:async()=>({status})}),/unavailable/);});
test('rejects missing or unauthorized approvals',async()=>{for(const history of [[],null,[{...approved[0],user:{id:999}}],[...approved,...approved]])await assert.rejects(readOwnerReview({...context,fetcher:async()=>({status:200,json:async()=>history})}),/rejected/);});
test('invalid context never contacts API',async()=>{for(const change of [{runId:0},{ownerId:'456'},{environmentId:NaN},{token:''},{token:'a\nb'}])await assert.rejects(readOwnerReview({...context,...change,fetcher:()=>assert.fail('Unexpected request')}),/Invalid review context/);});
test('network or malformed response fails closed',async()=>{await assert.rejects(readOwnerReview({...context,fetcher:async()=>{throw Error('offline')}}),/offline/);await assert.rejects(readOwnerReview({...context,fetcher:async()=>({status:200,json:async()=>{throw Error('invalid JSON')}})}),/invalid JSON/);});
