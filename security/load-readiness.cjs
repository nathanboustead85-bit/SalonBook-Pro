'use strict';
const stages=Object.freeze([100,500,1000]);
function validateLoadPlan(p){
 if(!p||p.environment!=='isolated-staging'||p.syntheticOnly!==true||p.liveFeaturesEnabled!==false||p.approved!==true)throw Error('Unapproved environment');
 if(typeof p.projectId!=='string'||!/^boustio-staging-[a-z0-9-]+$/.test(p.projectId)||!Array.isArray(p.approvedProjectIds)||!p.approvedProjectIds.includes(p.projectId))throw Error('Project not allowlisted');
 for(const k of ['budgetGBP','maxP95Ms','maxErrorRate','maxDurationSeconds','maxConcurrentUsers'])if(!Number.isFinite(p[k])||p[k]<=0)throw Error('Invalid limit '+k);
 if(p.maxErrorRate>1||!stages.includes(p.maxConcurrentUsers))throw Error('Invalid load limits');
 return Object.freeze(stages.filter(n=>n<=p.maxConcurrentUsers));
}
function stopReason(m,p){
 for(const k of ['estimatedCostGBP','p95Ms','errorRate','elapsedSeconds','concurrentUsers','duplicateBookings','isolationFailures','quotaPressure'])if(!Number.isFinite(m?.[k])||m[k]<0)return 'missing or invalid telemetry';
 if(m.duplicateBookings||m.isolationFailures)return 'data integrity';
 if(m.quotaPressure>=0.8)return 'quota pressure';
 if(m.estimatedCostGBP>=p.budgetGBP)return 'budget';
 if(m.p95Ms>p.maxP95Ms||m.errorRate>p.maxErrorRate)return 'performance';
 if(m.elapsedSeconds>=p.maxDurationSeconds||m.concurrentUsers>Math.min(p.maxConcurrentUsers,1000))return 'load limit';
 return null;
}
module.exports={stages,validateLoadPlan,stopReason};
