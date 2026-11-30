'use strict';
const {auditReadiness,required}=require('./phase77-final-audit.cjs');
const statuses=Object.freeze(['verified','blocked','not-run']);
function buildLaunchReport(plan,env,records={}){
 if(!records||typeof records!=='object'||Array.isArray(records))throw Error('Invalid audit records');
 for(const key of Object.keys(records))if(!required.includes(key))throw Error('Unknown audit gate: '+key);
 const gates=required.map(key=>{
  const record=records[key];
  if(record===undefined)return Object.freeze({gate:key,status:'not-run',evidence:null});
  if(!record||typeof record!=='object'||Array.isArray(record)||!statuses.includes(record.status))throw Error('Invalid gate record: '+key);
  if(record.status==='verified'&&(!record.evidence||typeof record.evidence!=='string'||!record.evidence.trim()))throw Error('Verified gate missing evidence: '+key);
  if(record.evidence!==undefined&&record.evidence!==null&&(typeof record.evidence!=='string'||record.evidence.length>2048))throw Error('Invalid evidence reference');
  return Object.freeze({gate:key,status:record.status,evidence:record.evidence||null});
 });
 // Only externally verified evidence can be reported; this does not authenticate the claim.
 const checklist=auditReadiness(plan,env,Object.fromEntries(gates.filter(g=>g.status==='verified').map(g=>[g.gate,true])));
 return Object.freeze({section:'77.9',type:'non-authorizing-readiness-report',gates:Object.freeze(gates),verifiedCount:gates.filter(g=>g.status==='verified').length,remainingCount:gates.filter(g=>g.status!=='verified').length,blockers:checklist.blockers,releaseApproved:false,stagingCloudLoadApproved:false,liveBookingsEnabled:false,paymentsEnabled:false,messagingEnabled:false,deploymentAuthorized:false});
}
module.exports={buildLaunchReport};
