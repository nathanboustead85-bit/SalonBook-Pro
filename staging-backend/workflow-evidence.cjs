'use strict';
// Input must come from authenticated GitHub API, not an owner-supplied JSON file.
function verifyWorkflowEvidence(run,jobs,{release,now}={}){
 const repo='nathanboustead85-bit/SalonBook-Pro';
 if(typeof release!=='string'||!/^[0-9a-f]{40}$/.test(release)||!Number.isSafeInteger(now))return false;
 const completed=Date.parse(run?.updated_at);
 if(run?.repository?.full_name!==repo||run?.head_repository?.full_name!==repo||run?.head_sha!==release||run?.head_branch!=='boustio-release-integration'||run?.path!=='.github/workflows/staging-backend-package.yml'||run?.event!=='push'||run?.status!=='completed'||run?.conclusion!=='success'||!Number.isSafeInteger(run?.id)||!Number.isFinite(completed)||completed>now||now-completed>86400000)return false;
 if(!Array.isArray(jobs)||jobs.length!==2)return false;
 const required={verify:['Verify release-bound owner approval evidence','Verify disabled handler and approval boundary','Verify employee authorization and business isolation'],'sdk-emulator':['Run real Firestore SDK against demo project only','Verify customer booking transaction to Android calendar','Run real Android Firebase Auth SDK against local emulator']};
 return Object.entries(required).every(([name,steps])=>{
  const matches=jobs.filter(j=>j.name===name);
  if(matches.length!==1)return false;
  const j=matches[0];
  return j.run_id===run.id&&j.head_sha===release&&j.run_attempt===run.run_attempt&&j.status==='completed'&&j.conclusion==='success'&&Array.isArray(j.steps)&&steps.every(s=>j.steps.filter(t=>t.name===s&&t.status==='completed'&&t.conclusion==='success').length===1);
 });
}
module.exports={verifyWorkflowEvidence};
