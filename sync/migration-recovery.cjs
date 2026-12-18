"use strict";
const {dryRun}=require("./migration-dry-run.cjs");
function recorded(record,keys){
 return record!==null&&typeof record==="object"&&!Array.isArray(record)&&
  keys.every(key=>Object.hasOwn(Object.getOwnPropertyDescriptor(record,key)??{},"value"));
}
// Read-only recovery rehearsal; no restoration or cutover writes.
function rehearseRecovery(identity,businessId,backup,checkpoint,currentSource){
 if(!recorded(checkpoint,["businessId","sourceRevision","digest","appointmentCount","customerCount"])||
    !recorded(currentSource,["revision","digest"])||
    checkpoint.businessId!==businessId||!Number.isSafeInteger(checkpoint.sourceRevision)||checkpoint.sourceRevision<0||
    currentSource.revision!==checkpoint.sourceRevision||currentSource.digest!==checkpoint.digest)throw Error("Source changed or invalid checkpoint");
 const report=dryRun(identity,backup,checkpoint.digest,businessId);
 if(!report.readyForReview||report.appointmentCount!==checkpoint.appointmentCount||report.customerCount!==checkpoint.customerCount)throw Error("Reconciliation failed");
 return Object.freeze({state:"rehearsal-passed",migrationAllowed:false,restoreAllowed:false,writes:0});
}

// Compare independently digested, normalized snapshots in memory. A matching
// count alone cannot detect a visit linked to a different, valid customer.
function compareRecoveredExport(identity,businessId,backup,checkpoint,currentSource,exported,exportDigest){
 rehearseRecovery(identity,businessId,backup,checkpoint,currentSource);
 const {isDeepStrictEqual}=require("node:util");
 const {validateBackup}=require("./migration-backup.cjs");
 try{
  validateBackup(exported,exportDigest,businessId);
 }catch(error){
  if(error.message==="Backup integrity failure")throw error;
  throw Error("Recovery export mismatch");
 }
 const source=JSON.parse(backup),target=JSON.parse(exported);
 // Only these two collections have an identity-based ordering contract.
 // Preserve all other exported fields exactly, including any additional arrays.
 const remainder=({customers,appointments,...other})=>other;
 if(!isDeepStrictEqual(remainder(source),remainder(target)))throw Error("Recovery export mismatch");
 for(const kind of ["customers","appointments"]){
  const remaining=new Map(source[kind].map(row=>[row.id,row]));
  for(const row of target[kind]){
   if(!row||!remaining.has(row.id)||!isDeepStrictEqual(remaining.get(row.id),row))
    throw Error("Recovery export mismatch");
   remaining.delete(row.id);
  }
  if(remaining.size)throw Error("Recovery export mismatch");
 }
 return Object.freeze({state:"export-matched",migrationAllowed:false,restoreAllowed:false,writes:0});
}
module.exports={rehearseRecovery,compareRecoveredExport};