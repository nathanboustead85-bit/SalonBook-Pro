'use strict';
const {evidenceLabel}=require('./evidence-label.cjs');
// Local preflight only: never authorizes cloud spend.
function billingPreflight(e) {
 const errors=[];
 const required=['project','currency','approvedBudget','configuredBudget','actualThresholds',
  'forecastAlert','deliveryVerified','deliveryReference','independentStopVerified'];
 if(!e||typeof e!=='object'||Array.isArray(e)||
    !required.every(key=>Object.hasOwn(Object.getOwnPropertyDescriptor(e,key)??{},'value'))) return {ready:false,errors:['Missing evidence'],paidStagingAuthorized:false};
 if(e.project!=='boustio-staging') errors.push('Wrong project');
 if(e.currency!=='GBP') errors.push('Currency not verified');
 if(!Number.isFinite(e.approvedBudget)||e.approvedBudget<=0) errors.push('Owner budget missing');
 if(!Number.isFinite(e.configuredBudget)||e.configuredBudget<=0||e.configuredBudget>e.approvedBudget) errors.push('Budget exceeds approval or missing');
 const thresholds=new Set();
 if(Array.isArray(e.actualThresholds)){
  for(const key of Object.keys(e.actualThresholds)){
   if(/^(0|[1-9][0-9]*)$/.test(key)&&Number(key)<e.actualThresholds.length)
    thresholds.add(Object.getOwnPropertyDescriptor(e.actualThresholds,key)?.value);
  }
 }
 if(![0.5,0.9,1].every(t=>thresholds.has(t))) errors.push('Actual spend alerts missing');
 if(e.forecastAlert!==true) errors.push('Forecast alert missing');
 if(e.deliveryVerified!==true||!evidenceLabel(e.deliveryReference)) errors.push('Alert delivery evidence missing');
 if(e.independentStopVerified!==true) errors.push('Independent stop not verified');
 return {ready:errors.length===0,errors,paidStagingAuthorized:false};
}
module.exports={billingPreflight};
