'use strict';
const {required}=require('./phase77-final-audit.cjs');
const register=require('./phase51-consolidated-gates.json');
// Status comes only from the registered launch decisions, never from supplied observations.
const launchGates=Object.freeze(Object.entries(register.gates).map(([id,{status}])=>
 Object.freeze({id,status})));
const openLaunchGateCount=launchGates.filter(gate=>gate.status==='OPEN').length;
// Read only recorded values. Inherited or computed metadata is not evidence.
function field(record,key){
 return Object.getOwnPropertyDescriptor(record,key)?.value;
}
const identifier=value=>typeof value==='string'&&value.length>0&&!/[\s\p{Cc}\p{Cf}]/u.test(value);
function validObservation(value){
 if(typeof value!=='string')return false;
 const match=/^(\d{4}-\d{2}-\d{2})(?:T(?:[01]\d|2[0-3]):[0-5]\d(?::[0-5]\d(?:\.\d+)?)?(?:Z|[+-]\d{2}:\d{2}))?$/i.exec(value);
 if(!match||!Number.isFinite(Date.parse(value)))return false;
 // Date.parse normalizes some impossible days into the next month.
 // Check the recorded day separately so offsets may cross midnight.
 const day=new Date(match[1]+'T00:00:00Z');
 return Number.isFinite(day.getTime())&&day.toISOString().slice(0,10)===match[1];
}
// Human labels can contain spaces, but must be visible single-line evidence.
const label=value=>typeof value==='string'&&value.trim().length>0&&
 !/[\p{Cc}\p{Cf}\u2028\u2029]/u.test(value);
function hasDocumentation(record){
 if(!record||typeof record!=='object'||Array.isArray(record))return false;
 const reference=field(record,'reference'),reviewer=field(record,'reviewer');
 const observedAt=field(record,'observedAt');
 return field(record,'environment')==='staging'&&
   (!('projectId' in record)||field(record,'projectId')==='boustio-staging')&&
   label(reference)&&label(reviewer)&&
   validObservation(observedAt);
}
function inventory(records={}){
 if(!records||typeof records!=='object'||Array.isArray(records))throw Error('Invalid evidence inventory');
 for(const key of Object.keys(records))if(!required.includes(key))throw Error('Unknown gate');
 const supportingChecks=Object.freeze(required.map(key=>{
 const documented=hasDocumentation(field(records,key));
 return Object.freeze({key,status:documented?'awaiting-independent-verification':'missing-evidence'});
 }));
 return Object.freeze({launchGates,openLaunchGateCount,supportingChecks,
  // Legacy report readers use these names for the supporting checks.
  gates:supportingChecks,openGateCount:supportingChecks.length,
  productionAuthorized:false,paidStagingAuthorized:false});
}

// Date.parse truncates sub-millisecond precision. Compare the remaining
// decimal digits only when both instants fall in the same UTC millisecond.
function earlier(left,right,addToLeftMs=0){
 const delta=Date.parse(left)-Date.parse(right)+addToLeftMs;
 if(delta!==0)return delta<0;
 const remainder=value=>(/\.(\d+)/.exec(value)?.[1]??'').slice(3);
 const a=remainder(left),b=remainder(right),width=Math.max(a.length,b.length);
 return a.padEnd(width,'0')<b.padEnd(width,'0');
}

// Check a supplied rehearsal report only. No deployment or service probes.
function reviewRollback(record){
 const failures=[];
 const read=key=>record&&typeof record==='object'&&!Array.isArray(record)?field(record,key):undefined;
 if(!hasDocumentation(record))failures.push('documentation');
 if(read('projectId')!=='boustio-staging'||read('environment')!=='staging'||read('syntheticOnly')!==true)
  failures.push('scope');
 const releases=['Website','Backend'].map(component=>({
  target:read('target'+component),previous:read('previous'+component),observed:read('observed'+component)
 }));
 // Compare individual release IDs. Reject invisible differences instead of
 // stripping them and inferring a match with an observed deployment.
 if(releases.some(({target,previous,observed})=>
     !identifier(target)||!identifier(previous)||observed!==target)||
    releases.every(({target,previous})=>target===previous))failures.push('release');
 if(['websiteHealthy','backendHealthy','schemaCompatible'].some(key=>read(key)!==true))
  failures.push('health');
 const completed=read('completedAt'),observed=read('observedAt');
 const instant=value=>validObservation(value)&&value.length>10;
 const hasStart=record!==null&&typeof record==='object'&&'startedAt' in record;
 const started=read('startedAt');
 if(!instant(completed)||!instant(observed)||earlier(observed,completed)||
    (hasStart&&(!instant(started)||earlier(completed,started))))
  failures.push('time');
 return Object.freeze({status:failures.length?'incomplete':'awaiting-independent-verification',
  failures:Object.freeze(failures),deploymentAuthorized:false});
}
// Read-only reconciliation of a recorded emergency stop. A stop request or
// cancellation acknowledgement alone cannot show that every worker exited.
function reviewStop(record){
 const failures=[];
 const read=key=>record&&typeof record==='object'&&!Array.isArray(record)?field(record,key):undefined;
 const instant=value=>validObservation(value)&&value.length>10;
 if(!hasDocumentation(record))failures.push('documentation');
 if(read('environment')!=='staging'||read('projectId')!=='boustio-staging'||read('syntheticOnly')!==true)
  failures.push('scope');
 const run=read('runId'),requested=read('stopRequestedAt'),observed=read('observedAt');
 const ordered=instant(requested)&&instant(observed)&&!earlier(observed,requested);
 if(!ordered)failures.push('time');
 if(read('activeWorkers')!==0||read('inFlightRequests')!==0)failures.push('telemetry');
 const active=read('workersAtStop'),exits=read('exits');
 function reconciled(){
  if(!identifier(run)||!Array.isArray(active)||!active.length||
     !Array.isArray(exits)||exits.length!==active.length)return false;
  const pending=new Set();
  for(let i=0;i<active.length;i++){
   const id=field(active,i);
   if(!identifier(id)||pending.has(id))return false;
   pending.add(id);
  }
  for(let i=0;i<exits.length;i++){
   const exit=field(exits,i);
   if(!exit||typeof exit!=='object'||Array.isArray(exit)||field(exit,'runId')!==run||
      !pending.delete(field(exit,'workerId'))||field(exit,'state')!=='stopped')return false;
   const at=field(exit,'stoppedAt');
   if(!ordered||!instant(at)||earlier(at,requested)||earlier(observed,at))return false;
  }
  return pending.size===0;
 }
 if(!reconciled())failures.push('workers');
 return Object.freeze({status:failures.length?'incomplete':'awaiting-independent-verification',
  failures:Object.freeze(failures),cloudAuthorized:false});
}
// A report can omit the same worker from both its roster and its exits.
// Compare a separately retained snapshot of the workers at the stop request.
function reviewStopAgainstInventory(record,snapshot){
 const review=reviewStop(record);
 if(review.failures.length)return review;
 function matches(){
  if(!snapshot||typeof snapshot!=='object'||Array.isArray(snapshot))return false;
  for(const key of ['runId','environment','projectId','syntheticOnly']){
   if(field(snapshot,key)!==field(record,key))return false;
  }
  const reference=field(snapshot,'reference');
  if(!label(reference)||reference.trim()===field(record,'reference').trim())return false;
  const at=field(snapshot,'stopRequestedAt'),requested=field(record,'stopRequestedAt');
  if(!validObservation(at)||at.length<=10||earlier(at,requested)||earlier(requested,at))return false;
  const workers=field(snapshot,'workersAtStop'),reported=field(record,'workersAtStop');
  if(!Array.isArray(workers)||workers.length!==reported.length)return false;
  const remaining=new Set();
  for(let i=0;i<reported.length;i++)remaining.add(field(reported,i));
  for(let i=0;i<workers.length;i++)if(!remaining.delete(field(workers,i)))return false;
  return remaining.size===0;
 }
 return matches()?review:Object.freeze({status:'incomplete',
  failures:Object.freeze(['worker inventory']),cloudAuthorized:false});
}
// Use an independently supplied limit. Worker exits alone cannot establish
// when the independent observer confirmed zero requests in flight.
function reviewStopDeadline(record,maxConfirmationMs){
 const review=reviewStop(record);
 const failures=[...review.failures];
 if(!Number.isSafeInteger(maxConfirmationMs)||maxConfirmationMs<=0){
  failures.push('limit');
 }else if(!failures.length&&earlier(field(record,'stopRequestedAt'),field(record,'observedAt'),maxConfirmationMs)){
  failures.push('late-confirmation');
 }
 return Object.freeze({status:failures.length?'incomplete':review.status,
  failures:Object.freeze(failures),cloudAuthorized:false});
}
// Compare the report with a separately retained pre-rollback inventory.
// Distinct references cannot establish the provenance of either document.
function reviewRollbackAgainstInventory(record,plan){
 const review=reviewRollback(record);
 const failures=[...review.failures];
 function matches(){
  if(!hasDocumentation(record)||!plan||typeof plan!=='object'||Array.isArray(plan))return false;
  const reference=field(plan,'reference');
  if(!label(reference)||reference.trim()===field(record,'reference').trim())return false;
  if(field(plan,'environment')!=='staging'||field(plan,'projectId')!=='boustio-staging'||
     field(plan,'syntheticOnly')!==true)return false;
  // A release pair may recur across rehearsals. Do not mix labelled runs.
  if('runId' in record||'runId' in plan){
   const run=field(record,'runId');
   if(!identifier(run)||run!==field(plan,'runId'))return false;
  }
  const at=field(plan,'recordedAt'),completed=field(record,'completedAt');
  if(!validObservation(at)||at.length<=10||!validObservation(completed)||completed.length<=10||
     earlier(completed,at))return false;
  if('startedAt' in record){
   const started=field(record,'startedAt');
   if(!validObservation(started)||started.length<=10||earlier(started,at))return false;
  }
  return ['previousWebsite','previousBackend','targetWebsite','targetBackend'].every(key=>
   typeof field(plan,key)==='string'&&field(plan,key)===field(record,key));
 }
 if(!matches())failures.push('inventory');
 return Object.freeze({status:failures.length?'incomplete':review.status,
  failures:Object.freeze(failures),deploymentAuthorized:false});
}
// Read only the separately recorded objectives. The report cannot set its own limits.
function reviewRecoveryObjectives(report,plan){
 const failures=[];
 const read=(doc,key)=>doc&&typeof doc==='object'&&!Array.isArray(doc)?field(doc,key):undefined;
 const scoped=doc=>read(doc,'environment')==='staging'&&read(doc,'projectId')==='boustio-staging'&&
  read(doc,'syntheticOnly')===true;
 const run=read(report,'runId');
 if(!scoped(report)||!scoped(plan)||!identifier(run)||run!==read(plan,'runId'))
  failures.push('scope');
 const reference=read(plan,'reference');
 if(!hasDocumentation(report)||!label(reference)||
    reference.trim()===read(report,'reference').trim())failures.push('documentation');
 if(read(report,'exportMatched')!==true||read(report,'serviceHealthy')!==true)
  failures.push('recovery');
 const recorded=read(plan,'recordedAt'),point=read(report,'recoveryPointAt');
 const start=read(report,'interruptedAt'),end=read(report,'observedAt');
 const ordered=[recorded,point,start,end].every(v=>validObservation(v)&&v.length>10)&&
  earlier(recorded,start)&&!earlier(start,point)&&!earlier(end,start);
 if(!ordered)failures.push('time');
 const timeLimit=read(plan,'maxRecoveryMs'),lossLimit=read(plan,'maxDataLossMs');
 if(!Number.isSafeInteger(timeLimit)||timeLimit<0||!Number.isSafeInteger(lossLimit)||lossLimit<0){
  failures.push('limits');
 }else if(ordered){
  if(earlier(start,end,timeLimit))failures.push('recovery-time');
  if(earlier(point,start,lossLimit))failures.push('recovery-point');
 }
 return Object.freeze({status:failures.length?'incomplete':'awaiting-independent-verification',
  failures:Object.freeze(failures),restoreAuthorized:false,deploymentAuthorized:false});
}
module.exports={reviewRecoveryObjectives,inventory,reviewRollback,reviewRollbackAgainstInventory,reviewStop,reviewStopDeadline,reviewStopAgainstInventory};
