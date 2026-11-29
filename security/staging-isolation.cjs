'use strict';
const {validateLoadPlan}=require('./load-readiness.cjs');
// Pure preflight: trusted infrastructure must supply independently verified evidence.
function verifyStaging(plan,evidence,protectedProjects){
 const stages=validateLoadPlan(plan);
 if(!Array.isArray(protectedProjects)||protectedProjects.length===0||protectedProjects.some(x=>typeof x!=='string'||!x.trim()))throw Error('Protected project inventory required');
 if(protectedProjects.includes(plan.projectId))throw Error('Protected project');
 if(!evidence||evidence.credentialProjectId!==plan.projectId||evidence.resourceProjectId!==plan.projectId||evidence.billingProjectId!==plan.projectId)throw Error('Project mismatch');
 for(const key of ['syntheticDatasetVerified','leastPrivilegeVerified','productionAccessDenied','monitoringVerified','budgetAlertsVerified'])if(evidence[key]!==true)throw Error('Missing evidence: '+key);
 return Object.freeze({projectId:plan.projectId,stages,preflightPassed:true,cloudExecutionAuthorized:false});
}
module.exports={verifyStaging};
