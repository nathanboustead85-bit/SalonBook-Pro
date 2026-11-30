'use strict';
const {test}=require('node:test');const assert=require('node:assert/strict');
const {billingPreflight:f}=require('../security/phase78-billing-preflight.cjs');
const good={project:'boustio-staging',currency:'GBP',approvedBudget:10,configuredBudget:10,actualThresholds:[.5,.9,1],forecastAlert:true,deliveryVerified:true,deliveryReference:'synthetic-test-reference',independentStopVerified:true};
test('complete synthetic evidence never authorizes spending',()=>assert.deepEqual(f(good),{ready:true,errors:[],paidStagingAuthorized:false}));
for(const patch of [{project:'salonbook-pro-ad5ff'},{currency:'USD'},{approvedBudget:0},{configuredBudget:11},{configuredBudget:NaN},{actualThresholds:[1]},{forecastAlert:false},{deliveryVerified:false},{deliveryReference:''},{independentStopVerified:false}])test('reject '+JSON.stringify(patch),()=>{assert.equal(f({...good,...patch}).ready,false);assert.equal(f({...good,...patch}).paidStagingAuthorized,false)});
test('missing evidence fails closed',()=>assert.equal(f(null).ready,false));
