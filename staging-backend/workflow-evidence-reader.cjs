'use strict';
const {verifyWorkflowEvidence}=require('./workflow-evidence.cjs');
// Intended for a separately authorized read-only GitHub Actions job.
// No credentials are stored, no requests occur on import.
async function readWorkflowEvidence({runId,release,token,fetcher=globalThis.fetch,clock=Date.now}){
 if(!Number.isSafeInteger(runId)||runId<=0||typeof token!=='string'||!token||/[\r\n]/.test(token)||typeof release!=='string'||!/^[0-9a-f]{40}$/.test(release))throw Error('Invalid evidence request');
 const base='https://api.github.com/repos/nathanboustead85-bit/SalonBook-Pro/actions/runs/'+runId;
 async function get(url){
  const r=await fetcher(url,{method:'GET',redirect:'error',cache:'no-store',headers:{Authorization:'Bearer '+token,Accept:'application/vnd.github+json','X-GitHub-Api-Version':'2022-11-28'},signal:AbortSignal.timeout(10000)});
  if(r.status!==200)throw Error('Evidence unavailable');
  return r.json();
 }
 const run=await get(base);
 if(run.id!==runId||!Number.isSafeInteger(run.run_attempt)||run.run_attempt<=0)throw Error('Invalid workflow attempt');
 const result=await get(base+'/attempts/'+run.run_attempt+'/jobs?per_page=100');
 if(result.total_count!==2||!Array.isArray(result.jobs)||result.jobs.length!==2)throw Error('Unexpected job count');
 const latest=await get(base);
 if(latest.id!==runId||latest.run_attempt!==run.run_attempt||latest.updated_at!==run.updated_at)throw Error('Workflow changed during review');
 if(!verifyWorkflowEvidence(latest,result.jobs,{release,now:clock()}))throw Error('Workflow evidence rejected');
 return {runId,attempt:run.run_attempt,release,observedAt:new Date(clock()).toISOString()};
}
module.exports={readWorkflowEvidence};
