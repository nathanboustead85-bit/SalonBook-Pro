'use strict';
const {test}=require('node:test');const assert=require('node:assert/strict');
const {billingPreflight:f}=require('../security/phase78-billing-preflight.cjs');
const good={project:'boustio-staging',currency:'GBP',approvedBudget:10,configuredBudget:10,actualThresholds:[.5,.9,1],forecastAlert:true,deliveryVerified:true,deliveryReference:'synthetic-test-reference',independentStopVerified:true};
test('complete synthetic evidence never authorizes spending',()=>assert.deepEqual(f(good),{ready:true,errors:[],paidStagingAuthorized:false}));
for(const patch of [{project:'salonbook-pro-ad5ff'},{currency:'USD'},{approvedBudget:0},{configuredBudget:11},{configuredBudget:NaN},{actualThresholds:[1]},{forecastAlert:false},{deliveryVerified:false},{deliveryReference:''},{independentStopVerified:false}])test('reject '+JSON.stringify(patch),()=>{assert.equal(f({...good,...patch}).ready,false);assert.equal(f({...good,...patch}).paidStagingAuthorized,false)});
test('missing evidence fails closed',()=>assert.equal(f(null).ready,false));

test('every required field must be supplied directly without computing values',()=>{
 const reject=record=>{
  const report=f(record);
  assert.equal(report.ready,false);
  assert.equal(report.paidStagingAuthorized,false);
 };
 for(const field of Object.keys(good)){
  const inherited=Object.assign(Object.create(good),good);
  delete inherited[field];
  reject(inherited);
  reject(Object.defineProperty({...good},field,{get(){throw Error('Unexpected evidence getter')}}));
 }
 reject(Object.assign([],good));
 assert.equal(f(Object.assign(Object.create(null),good)).ready,true);
});

test('each spend threshold must be present in the recorded array',()=>{
 const inherited=[.5,.9,,];
 Object.setPrototypeOf(inherited,[.5,.9,1]);
 const computed=Object.defineProperty([.5,.9,1],2,{get(){throw Error('Unexpected threshold getter')}});
 for(const actualThresholds of [inherited,computed,Object.assign([.5,.9],{includes:()=>true})]){
  assert.equal(f({...good,actualThresholds}).ready,false);
 }
 assert.equal(f({...good,actualThresholds:[1,.5,.75,.9]}).ready,true);
});

test('delivery verification needs a visible single-line alert reference',()=>{
 for(const deliveryReference of ['\u200b','\u2060','alert\nsecond','\u202ealert']){
  const result=f({...good,deliveryReference});
  assert.equal(result.ready,false);
  assert.equal(result.paidStagingAuthorized,false);
  assert.deepEqual(result.errors,['Alert delivery evidence missing']);
 }
});
