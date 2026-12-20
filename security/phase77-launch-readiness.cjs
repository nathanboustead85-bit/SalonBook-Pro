'use strict';
const {evidenceLabel}=require('./evidence-label.cjs');
const {auditReadiness,required}=require('./phase77-final-audit.cjs');
const statuses=Object.freeze(['verified','blocked','not-run']);
function buildLaunchReport(plan,env,records={}){
 if(!records||typeof records!=='object'||Array.isArray(records))throw Error('Invalid audit records');
 for(const key of Object.keys(records))if(!required.includes(key))throw Error('Unknown audit gate: '+key);
 const gates=required.map(key=>{
  const record=Object.getOwnPropertyDescriptor(records,key)?.value;
  if(record===undefined)return Object.freeze({gate:key,status:'not-run',evidence:null});
  if(!record||typeof record!=='object'||Array.isArray(record))throw Error('Invalid gate record: '+key);
  const status=Object.getOwnPropertyDescriptor(record,'status')?.value;
  const evidence=Object.getOwnPropertyDescriptor(record,'evidence')?.value;
  if(!statuses.includes(status))throw Error('Invalid gate record: '+key);
  if(status==='verified'&&!evidenceLabel(evidence))throw Error('Verified gate missing evidence: '+key);
  if(evidence!==undefined&&evidence!==null&&(typeof evidence!=='string'||evidence.length>2048))throw Error('Invalid evidence reference');
  return Object.freeze({gate:key,status,evidence:evidence||null});
 });
 // Only externally verified evidence can be reported; this does not authenticate the claim.
 const checklist=auditReadiness(plan,env,Object.fromEntries(gates.filter(g=>g.status==='verified').map(g=>[g.gate,true])));
 return Object.freeze({section:'77.9',type:'non-authorizing-readiness-report',gates:Object.freeze(gates),verifiedCount:gates.filter(g=>g.status==='verified').length,remainingCount:gates.filter(g=>g.status!=='verified').length,blockers:checklist.blockers,releaseApproved:false,stagingCloudLoadApproved:false,liveBookingsEnabled:false,paymentsEnabled:false,messagingEnabled:false,deploymentAuthorized:false});
}
module.exports={buildLaunchReport};
