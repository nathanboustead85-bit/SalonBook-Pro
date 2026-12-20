'use strict';
// Evidence evaluation only; never dispatches load or authorizes spending.
const {stages,quotaStopThreshold}=require('./load-readiness.cjs');
const stopLimits=[
 ['estimatedCostGBP','budgetGBP','budget'],
 ['elapsedSeconds','maxDurationSeconds','duration']
];
// Optional samples are simultaneous user counts at individual observations.
// Never add separate waves together or substitute total requests for users.
function validConcurrency(e){
 if(!stages.includes(e.concurrentUsers))return false;
 if('maxConcurrentUsers' in e){
  const cap=Object.getOwnPropertyDescriptor(e,'maxConcurrentUsers')?.value;
  if(!stages.includes(cap)||e.concurrentUsers>cap)return false;
 }
 if(!('concurrencySamples' in e))return true;
 const samples=Object.getOwnPropertyDescriptor(e,'concurrencySamples')?.value;
 if(!Array.isArray(samples))return false;
 let peak=0;
 for(let i=0;i<samples.length;i++){
  const users=Object.getOwnPropertyDescriptor(samples,i)?.value;
  if(!Number.isSafeInteger(users)||users<0||users>e.concurrentUsers)return false;
  peak=Math.max(peak,users);
 }
 return peak===e.concurrentUsers;
}
// Keep p95-only summaries readable. Additional measurements must describe
// the same ordered latency distribution, without applying the p95 cap to p99.
function validReceipt(e){
 const read=(obj,key)=>Object.getOwnPropertyDescriptor(obj,key)?.value;
 const end=read(e,'timingEnd');
 if('timingEnd' in e&&end!=='responseHeaders'&&end!=='fullReceipt')return false;
 if(!('fullReceipt' in e))return end!=='responseHeaders';
 // Legacy burst summaries put header percentiles at the top level.
 // Compare the same percentile across the same completed client cohort.
 const receipt=read(e,'fullReceipt');
 if(!receipt||typeof receipt!=='object'||Array.isArray(receipt))return false;
 const count=read(receipt,'count');
 if(!Number.isSafeInteger(count)||!Number.isSafeInteger(e.concurrentUsers)||count<e.concurrentUsers)return false;
 let previous=0;
 for(const key of ['p50Ms','p95Ms','p99Ms']){
  const value=read(receipt,key);
  if(!Number.isFinite(value)||value<previous)return false;
  if(key==='p95Ms'&&value>e.maxP95Ms)return false;
  if(key in e&&(end==='fullReceipt'?value!==read(e,key):value<read(e,key)))return false;
  previous=value;
 }
 return true;
}
function validLatency(e){
 if(!Number.isFinite(e.p95Ms)||e.p95Ms<0||!Number.isFinite(e.maxP95Ms)||
    e.maxP95Ms<=0||e.p95Ms>e.maxP95Ms)return false;
 if('p50Ms' in e){
  const median=Object.getOwnPropertyDescriptor(e,'p50Ms')?.value;
  if(!Number.isFinite(median)||median<0||median>e.p95Ms)return false;
 }
 if('p99Ms' in e){
  const tail=Object.getOwnPropertyDescriptor(e,'p99Ms')?.value;
  if(!Number.isFinite(tail)||tail<e.p95Ms)return false;
 }
 return true;
}
function evaluate(e){
 const failures=[];
 const required=['environment','projectId','syntheticOnly','independentApproval','billingApproved',
  'stopVerified','p95Ms','maxP95Ms','errorRate','maxErrorRate','duplicateBookings','isolationFailures','concurrentUsers','recoveryVerified'];
 if(!e||typeof e!=='object'||Array.isArray(e)||
    !required.every(key=>Object.hasOwn(Object.getOwnPropertyDescriptor(e,key)??{},'value')))return {passed:false,failures:['missing evidence'],cloudAuthorized:false};
 if(e.environment!=='isolated-staging'||e.projectId!=='boustio-staging'||e.syntheticOnly!==true||
    ('liveFeaturesEnabled' in e&&Object.getOwnPropertyDescriptor(e,'liveFeaturesEnabled')?.value!==false))
  failures.push('scope');
 // Summary-only records remain non-authorizing. When quota telemetry is
 // attached, apply the same stop threshold as the load monitor.
 if('quotaPressure' in e){
  const pressure=Object.getOwnPropertyDescriptor(e,'quotaPressure')?.value;
  if(!Number.isFinite(pressure)||pressure<0||pressure>=quotaStopThreshold)failures.push('quota pressure');
 }
 // A reported reading needs its limit and vice versa. The monitor stops
 // at equality for both cost and duration, unlike its latency threshold.
 for(const [reading,limit,reason] of stopLimits){
  if(!(reading in e)&&!(limit in e))continue;
  const value=Object.getOwnPropertyDescriptor(e,reading)?.value;
  const cap=Object.getOwnPropertyDescriptor(e,limit)?.value;
  if(!Number.isFinite(value)||value<0||!Number.isFinite(cap)||cap<=0||value>=cap)
   failures.push(reason);
 }
 if(e.independentApproval!==true||e.billingApproved!==true||e.stopVerified!==true)failures.push('approval');
 // Summary-only fixtures remain non-authorizing. If a stop report is
 // supplied, it must describe this run and corroborate the summary flag.
 if('stopEvidence' in e){
  const report=Object.getOwnPropertyDescriptor(e,'stopEvidence')?.value;
  const run=Object.getOwnPropertyDescriptor(e,'runId')?.value;
  const {reviewStop,reviewStopAgainstInventory}=require('./phase78-evidence.cjs');
  const review='workerInventory' in e
   ?reviewStopAgainstInventory(report,Object.getOwnPropertyDescriptor(e,'workerInventory')?.value)
   :reviewStop(report);
  if(typeof run!=='string'||!report||typeof report!=='object'||
     Object.getOwnPropertyDescriptor(report,'runId')?.value!==run)
   failures.push('stop evidence');
  else if(review.failures.length)failures.push(review.failures.includes('worker inventory')?'worker inventory':'stop evidence');
 }else if('workerInventory' in e)failures.push('worker inventory');
 for(const k of ['p95Ms','maxP95Ms','errorRate','maxErrorRate','duplicateBookings','isolationFailures'])if(!Number.isFinite(e[k])||e[k]<0)failures.push(k);
 if(!validLatency(e)||!validReceipt(e))failures.push('latency');
 if(!Number.isFinite(e.errorRate)||!Number.isFinite(e.maxErrorRate)||!(e.maxErrorRate>0&&e.maxErrorRate<=1)||!(e.errorRate<=e.maxErrorRate))failures.push('errors');
 if(e.duplicateBookings!==0||e.isolationFailures!==0)failures.push('integrity');
 if(!validConcurrency(e)||e.recoveryVerified!==true)failures.push('coverage');
 return {passed:failures.length===0,failures,cloudAuthorized:false};
}

// Review a complete sequence without starting a load test or approving a gate.
function evaluateRamp(rows){
 return reviewRamp(rows);
}

// Require an external limit for a timed review. Never infer it from the evidence.
function evaluateRampWithStopDeadline(rows,maxConfirmationMs){
 if(!Number.isSafeInteger(maxConfirmationMs)||maxConfirmationMs<=0)
  return {passed:false,verifiedUsers:[],failures:['limit'],cloudAuthorized:false};
 return reviewRamp(rows,maxConfirmationMs);
}

function reviewRamp(rows,maxConfirmationMs){
 const verifiedUsers=[];
 const stopRuns=new Set();
 const result=failures=>({passed:failures.length===0,verifiedUsers,failures,cloudAuthorized:false});
 if(!Array.isArray(rows)||rows.length!==stages.length)return result(['coverage']);
 let limits,hasInventory;
 for(const [index,users] of stages.entries()){
  const row=Object.getOwnPropertyDescriptor(rows,index)?.value;
  const stage=evaluate(row);
  if(!stage.passed)return result(stage.failures);
  if(row.concurrentUsers!==users)return result(['coverage']);
  if(index===0)hasInventory='workerInventory' in row;
  else if(('workerInventory' in row)!==hasInventory)return result(['worker inventory']);
  const current=[row.maxP95Ms,row.maxErrorRate,row.maxConcurrentUsers,
   row.timingEnd,'fullReceipt' in row,'concurrencySamples' in row,'p50Ms' in row,'p99Ms' in row,...stopLimits.map(([,limit])=>row[limit])];
  if(!limits)limits=current;
  if(current.some((value,i)=>value!==limits[i]))return result(['limits']);
  // Each reported shutdown belongs to one stage, even if the report was copied.
  if('stopEvidence' in row){
   const runId=row.runId; // evaluate() required a matching own data property.
   if(stopRuns.has(runId))return result(['stop evidence']);
   stopRuns.add(runId);
  }
  if(maxConfirmationMs!==undefined){
   // evaluate() already checked the run ID, exit records and idle telemetry if supplied.
   const report=Object.getOwnPropertyDescriptor(row,'stopEvidence')?.value;
   if(!report)return result(['stop evidence']);
   const review=require('./phase78-evidence.cjs').reviewStopDeadline(report,maxConfirmationMs);
   if(review.failures.length)return result(review.failures);
  }
  verifiedUsers.push(users);
 }
 return result([]);
}
module.exports={evaluate,evaluateRamp,evaluateRampWithStopDeadline};
