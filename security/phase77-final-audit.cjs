'use strict';
const {validateLoadPlan}=require('./load-readiness.cjs');
const {assertLocal}=require('./synthetic-dataset.cjs');
const required=Object.freeze(['independentSecurityReview','realStagingIAMReview','negativeFederationTests','documentLevelAccessDenial','productionAccessDenial','billingBudgetApproval','budgetAlertDelivery','realMonitoringAndStop','cloudWorkerCancellation','syntheticBackupRestore','deploymentRollback','githubIndependentRuntime','realStagingLoadGate','pilotOwnerApproval']);
function auditReadiness(plan,env,evidence={}){
 assertLocal(env);validateLoadPlan(plan);
 if(!evidence||typeof evidence!=='object'||Array.isArray(evidence))throw Error('Invalid evidence');
 const blockers=required.filter(k=>Object.getOwnPropertyDescriptor(evidence,k)?.value!==true);
 // This is a local evidence checklist only. A self-attestation never authorizes release.
 return Object.freeze({localSafetyAuditPassed:true,blockers:Object.freeze(blockers),launchApproved:false,cloudExecutionAuthorized:false,liveBookingsEnabled:false,paymentsEnabled:false,messagingEnabled:false,deploymentAuthorized:false});
}
module.exports={auditReadiness,required};
