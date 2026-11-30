'use strict';
const {test}=require('node:test'),a=require('node:assert/strict'),{evaluate}=require('../security/phase78-performance-evidence.cjs');
const fixture={environment:'isolated-staging',projectId:'boustio-staging',syntheticOnly:true,independentApproval:true,billingApproved:true,stopVerified:true,p95Ms:900,maxP95Ms:1000,errorRate:.001,maxErrorRate:.01,duplicateBookings:0,isolationFailures:0,concurrentUsers:500,recoveryVerified:true};
test('synthetic evidence never authorizes cloud execution',()=>a.deepEqual(evaluate(fixture),{passed:true,failures:[],cloudAuthorized:false}));
for(const patch of [{p95Ms:3755},{p95Ms:NaN},{duplicateBookings:1},{isolationFailures:1},{projectId:'salonbook-pro-ad5ff'},{billingApproved:false},{stopVerified:false},{recoveryVerified:false},{errorRate:.02},{concurrentUsers:2000}])test('reject '+JSON.stringify(patch),()=>a.equal(evaluate({...fixture,...patch}).passed,false));
