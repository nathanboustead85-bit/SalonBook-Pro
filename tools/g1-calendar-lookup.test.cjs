'use strict';
// Offline regression checks for the staging calendar's dependency on Auth.
const {test}=require('node:test');
const assert=require('node:assert/strict');
const {readCalendar}=require('../staging-backend/staging-calendar-service.cjs');
const {rehearse}=require('../staging-backend/staging-http-boundary.cjs');

for(const failure of [0,1,2]){
 test(['both revocation checks succeed','initial lookup denied','final lookup denied'][failure],async()=>{
  const projectId='boustio-staging',uid='fixture-owner';
  const request={method:'GET',url:'/api/business-setup?calendar=1',origin:'https://boustio-staging.web.app',
   authorization:'Bearer synthetic.fixture.only'};
  const calls=[];
  let count=0;
  const auth={app:{options:{projectId}},async verifyIdToken(_,revoked){
   calls.push(['verify',revoked]);
   if(++count===failure)throw Object.assign(new Error('private fixture detail'),{code:'auth/insufficient-permission'});
   return {uid,sub:uid,aud:projectId,iss:'https://securetoken.google.com/'+projectId,
    iat:50,exp:200,email_verified:true,firebase:{sign_in_provider:'password'}};
  }};
  const store={projectId,async readOwnerSnapshot(owner,slug){
   calls.push(['read',owner]);
   return {setup:{owner,completed:true},catalogue:{syntheticOwner:owner,business:{slug,acceptingBookings:false},
    services:[],staff:[]},rows:[]};
  }};
  const result=await rehearse(request,authorization=>readCalendar({...request,path:request.url,projectId},
   authorization,{auth,store,clock:()=>100}));
  assert.deepEqual(calls,failure===1?[['verify',true]]:[['verify',true],['read',uid],['verify',true]]);
  assert.equal(result.headers['Cache-Control'],'no-store');
  assert.equal(result.status,failure?401:200);
  assert.deepEqual(result.body,failure?{error:'Unavailable',acceptingBookings:false}:
   {synthetic:true,acceptingBookings:false,appointments:[]});
 });
}
