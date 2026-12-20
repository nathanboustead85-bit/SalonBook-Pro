'use strict';
const quotaStopThreshold=0.8;
const stages=Object.freeze([100,500,1000]);
const limits=['budgetGBP','maxP95Ms','maxErrorRate','maxDurationSeconds','maxConcurrentUsers'];
function explicit(obj,key){
 return obj!=null && Object.hasOwn(Object.getOwnPropertyDescriptor(obj,key)??{},'value');
}
function validateLimits(p){
 for(const k of limits)if(!explicit(p,k)||!Number.isFinite(p[k])||p[k]<=0)throw Error('Invalid limit '+k);
 if(p.maxErrorRate>1||!stages.includes(p.maxConcurrentUsers))throw Error('Invalid load limits');
}
function approvedProject(ids,projectId){
 if(!Array.isArray(ids))return false;
 for(let i=0;i<ids.length;i++){
  if(explicit(ids,i)&&ids[i]===projectId)return true;
 }
 return false;
}
function validateScope(p){
 for(const k of ['environment','syntheticOnly','liveFeaturesEnabled','approved','projectId','approvedProjectIds']){
  if(!explicit(p,k))throw Error('Missing explicit load plan field '+k);
 }
 if(!p||p.environment!=='isolated-staging'||p.syntheticOnly!==true||p.liveFeaturesEnabled!==false||p.approved!==true)throw Error('Unapproved environment');
 if(typeof p.projectId!=='string'||!/^boustio-staging-[a-z0-9-]+$/.test(p.projectId)||!approvedProject(p.approvedProjectIds,p.projectId))throw Error('Project not allowlisted');
}
function validateLoadPlan(p){
 validateScope(p);
 validateLimits(p);
 return Object.freeze(stages.filter(n=>n<=p.maxConcurrentUsers));
}
function stopReason(m,p){
 for(const k of ['estimatedCostGBP','p95Ms','errorRate','elapsedSeconds','concurrentUsers','duplicateBookings','isolationFailures','quotaPressure'])if(!explicit(m,k)||!Number.isFinite(m[k])||m[k]<0)return 'missing or invalid telemetry';
 if(!Number.isSafeInteger(m.concurrentUsers))return 'missing or invalid telemetry';
 if(m.duplicateBookings||m.isolationFailures)return 'data integrity';
 if(m.quotaPressure>=quotaStopThreshold)return 'quota pressure';
 // A broken plan cannot raise the absolute ceiling or mask its stop reason.
 if(m.concurrentUsers>stages.at(-1))return 'load limit';
 try{validateLimits(p);}catch{return 'invalid load limits';}
 try{validateScope(p);}catch{return 'invalid load plan';}
 if(m.estimatedCostGBP>=p.budgetGBP)return 'budget';
 if(m.p95Ms>p.maxP95Ms||m.errorRate>p.maxErrorRate)return 'performance';
 if(m.elapsedSeconds>=p.maxDurationSeconds||m.concurrentUsers>p.maxConcurrentUsers)return 'load limit';
 return null;
}
module.exports={stages,quotaStopThreshold,validateLoadPlan,stopReason};
