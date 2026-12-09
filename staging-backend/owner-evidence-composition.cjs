'use strict';
const {assessOwnerEvidence}=require('./owner-approval-evidence.cjs');
const {readWorkflowEvidence}=require('./workflow-evidence-reader.cjs');
// Diagnostic only. Other evidence and owner identity still require authentication.
async function assessWorkflowBoundOwnerEvidence(e,approval,{release,runId,token,clock=Date.now,fetcher=globalThis.fetch}={}){
 const missing=assessOwnerEvidence(e,approval,{release,now:clock()});
 if(missing.length)return missing;
 try{
  const verified=await readWorkflowEvidence({runId,release,token,clock,fetcher});
  const expected='https://github.com/nathanboustead85-bit/SalonBook-Pro/actions/runs/'+verified.runId+'/attempts/'+verified.attempt;
  if(e.checks.automatedRegression.reference!==expected)return ['Authenticated workflow reference mismatch'];
  return ['Other technical evidence and owner identity authentication outstanding'];
 }catch{return ['Authenticated workflow evidence unavailable or rejected'];}
}
module.exports={assessWorkflowBoundOwnerEvidence};
