'use strict';
const {verifyOwnerReview}=require('./owner-review-history.cjs');
// Diagnostic only; trusted owner and environment IDs must be established separately.
async function readOwnerReview({runId,ownerId,environmentId,token,fetcher=globalThis.fetch}={}){
 if(![runId,ownerId,environmentId].every(n=>Number.isSafeInteger(n)&&n>0)||typeof token!=='string'||!token||/[\r\n]/.test(token))throw Error('Invalid review context');
 const url='https://api.github.com/repos/nathanboustead85-bit/SalonBook-Pro/actions/runs/'+runId+'/approvals';
 const response=await fetcher(url,{method:'GET',redirect:'error',cache:'no-store',headers:{Authorization:'Bearer '+token,Accept:'application/vnd.github+json','X-GitHub-Api-Version':'2022-11-28'},signal:AbortSignal.timeout(10000)});
 if(response.status!==200)throw Error('Review history unavailable');
 const history=await response.json();
 if(!verifyOwnerReview(history,{ownerId,environmentId}))throw Error('Owner review rejected');
 return {runId,ownerId,environmentId};
}
module.exports={readOwnerReview};
