"use strict";
const {validateRecords}=require("./migration-records.cjs");
const {locks}=require("../backend/booking-lock-contract.cjs");
// Normalized dry-run records only. No database writes.
function detectConflicts(raw,digest,businessId){
 const summary=validateRecords(raw,digest,businessId),data=JSON.parse(raw),occupied=new Map(),conflicts=new Set();
 for(const r of data.appointments){
 if(!["confirmed","cancelled","completed"].includes(r.status))throw Error("Invalid appointment status");
 if(r.status!=="confirmed"){
  // Historical times need not align to today's booking grid or occupy slots.
  const {date,startMinute,endMinute}=r;
  const day=typeof date==="string"&&/^\d{4}-\d{2}-\d{2}$/.test(date)&&new Date(date+"T12:00:00Z");
  if(!day||!Number.isFinite(day.getTime())||day.toISOString().slice(0,10)!==date||
     !Number.isInteger(startMinute)||!Number.isInteger(endMinute)||
     startMinute<0||endMinute>1440||startMinute>=endMinute)
    throw Error("Invalid historical appointment");
  continue;
 }
 for(const key of locks(r.staffId,r.date,r.startMinute,r.endMinute)){
 if(occupied.has(key)){conflicts.add(occupied.get(key));conflicts.add(r.id);}
 else occupied.set(key,r.id);
 }
 }
 return {...summary,conflictCount:conflicts.size,readyForReview:conflicts.size===0};
}
module.exports={detectConflicts};