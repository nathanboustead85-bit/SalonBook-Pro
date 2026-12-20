'use strict';
const {validateLoadPlan}=require('./load-readiness.cjs');
// Pure preflight: trusted infrastructure must supply independently verified evidence.
function recorded(obj,key){
 return Object.getOwnPropertyDescriptor(obj,key)?.value;
}
function verifyStaging(plan,evidence,protectedProjects){
 const stages=validateLoadPlan(plan);
 if(!Array.isArray(protectedProjects)||protectedProjects.length===0)throw Error('Protected project inventory required');
 // Each slot must be explicitly recorded, including on sparse inputs.
 for(let index=0;index<protectedProjects.length;index++){
  const id=recorded(protectedProjects,index);
  if(typeof id!=='string'||!id||/[\s\p{Cc}\p{Cf}]/u.test(id))throw Error('Protected project inventory required');
  if(id===plan.projectId)throw Error('Protected project');
 }
 if(!evidence||typeof evidence!=='object'||Array.isArray(evidence))throw Error('Project mismatch');
 for(const key of ['credentialProjectId','resourceProjectId','billingProjectId']){
  if(recorded(evidence,key)!==plan.projectId)throw Error('Project mismatch');
 }
 for(const key of ['syntheticDatasetVerified','leastPrivilegeVerified','productionAccessDenied','monitoringVerified','budgetAlertsVerified']){
  if(recorded(evidence,key)!==true)throw Error('Missing evidence: '+key);
 }
 return Object.freeze({projectId:plan.projectId,stages,preflightPassed:true,cloudExecutionAuthorized:false});
}
module.exports={verifyStaging};
