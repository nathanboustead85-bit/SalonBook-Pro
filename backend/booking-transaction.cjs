"use strict";
const {plan,requestKey}=require("./booking-lock-contract.cjs");
// Internal adapter contract: all reads and writes must use one serializable transaction.
// prepare must derive authorization, revisions, availability and lock sets from trusted transaction reads.
async function executeBooking({store,businessId,actorId,key,fingerprint,prepare,receiptVersion}){
 if(typeof fingerprint!=="string"||!/^[a-f0-9]{64}$/.test(fingerprint))throw Error("Invalid request fingerprint");
 const scope=requestKey(businessId,actorId,key);
 return store.runTransaction(async tx=>{
 const previous=await tx.readRequest(businessId,scope);
 const command=await prepare(tx,{businessId,actorId,previous});
 if(!command||command.authorized!==true)throw Error("Denied");
 if(previous){if(receiptVersion===1&&previous.result?.receiptVersion!==1)throw Error("Legacy receipt unavailable");if(previous.fingerprint!==fingerprint)throw Error("Request key reused");return previous.result;}
 if(command.available!==true||command.revisionValid!==true)throw Error("Unavailable or stale");
 const {appointmentId,oldLocks,newLocks,record}=command;
 const locks=[...new Set([...oldLocks,...newLocks])];
 const occupancy=new Map();
 if(locks.length>1 && typeof tx.readLocks==="function"){
  const values=await tx.readLocks(businessId,locks);
  if(!Array.isArray(values)||values.length!==locks.length)throw Error("Incomplete lock read");
  locks.forEach((lock,i)=>occupancy.set(lock,values[i]));
 }else{
  for(const lock of locks)occupancy.set(lock,await tx.readLock(businessId,lock));
 }
 const changes=plan({appointmentId,oldLocks,newLocks,occupancy});
 for(const lock of changes.release)tx.releaseLock(businessId,lock);
 for(const lock of changes.acquire)tx.acquireLock(businessId,lock,appointmentId);
 tx.writeAppointment(businessId,appointmentId,record);
 const result=receiptVersion===1?{receiptVersion:1,appointmentId,accepted:true,status:"accepted",businessId,actorId,requestId:key,revision:record.revision}:{appointmentId,accepted:true};
 tx.writeRequest(businessId,scope,{fingerprint,result});
 return result;
 });
}
module.exports={executeBooking};
