'use strict';
// Evidence evaluation only; never dispatches load or authorizes spending.
function evaluate(e){
 const failures=[];
 const required=['environment','projectId','syntheticOnly','independentApproval','billingApproved',
  'stopVerified','p95Ms','maxP95Ms','errorRate','maxErrorRate','duplicateBookings','isolationFailures','concurrentUsers','recoveryVerified'];
 if(!e||typeof e!=='object'||Array.isArray(e)||
    !required.every(key=>Object.hasOwn(Object.getOwnPropertyDescriptor(e,key)??{},'value')))return {passed:false,failures:['missing evidence'],cloudAuthorized:false};
 if(e.environment!=='isolated-staging'||e.projectId!=='boustio-staging'||e.syntheticOnly!==true)failures.push('scope');
 if(e.independentApproval!==true||e.billingApproved!==true||e.stopVerified!==true)failures.push('approval');
 for(const k of ['p95Ms','maxP95Ms','errorRate','maxErrorRate','duplicateBookings','isolationFailures'])if(!Number.isFinite(e[k])||e[k]<0)failures.push(k);
 if(!(e.maxP95Ms>0)||!(e.p95Ms<=e.maxP95Ms))failures.push('latency');
 if(!(e.maxErrorRate>0&&e.maxErrorRate<=1)||!(e.errorRate<=e.maxErrorRate))failures.push('errors');
 if(e.duplicateBookings!==0||e.isolationFailures!==0)failures.push('integrity');
 if(![100,500,1000].includes(e.concurrentUsers)||e.recoveryVerified!==true)failures.push('coverage');
 return {passed:failures.length===0,failures,cloudAuthorized:false};
}
module.exports={evaluate};
