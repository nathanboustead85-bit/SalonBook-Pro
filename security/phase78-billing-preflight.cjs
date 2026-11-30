'use strict';
// Local preflight only: never authorizes cloud spend.
function billingPreflight(e) {
 const errors=[];
 if(!e || typeof e!=='object') return {ready:false,errors:['Missing evidence'],paidStagingAuthorized:false};
 if(e.project!=='boustio-staging') errors.push('Wrong project');
 if(e.currency!=='GBP') errors.push('Currency not verified');
 if(!Number.isFinite(e.approvedBudget)||e.approvedBudget<=0) errors.push('Owner budget missing');
 if(!Number.isFinite(e.configuredBudget)||e.configuredBudget<=0||e.configuredBudget>e.approvedBudget) errors.push('Budget exceeds approval or missing');
 if(!Array.isArray(e.actualThresholds)||![0.5,0.9,1].every(t=>e.actualThresholds.includes(t))) errors.push('Actual spend alerts missing');
 if(e.forecastAlert!==true) errors.push('Forecast alert missing');
 if(e.deliveryVerified!==true||typeof e.deliveryReference!=='string'||!e.deliveryReference.trim()) errors.push('Alert delivery evidence missing');
 if(e.independentStopVerified!==true) errors.push('Independent stop not verified');
 return {ready:errors.length===0,errors,paidStagingAuthorized:false};
}
module.exports={billingPreflight};
