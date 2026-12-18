"use strict";
const {validateBackup}=require("./migration-backup.cjs");
function validateRecords(raw,digest,businessId){
 const summary=validateBackup(raw,digest,businessId),data=JSON.parse(raw);
 const customers=new Set();
 for(const kind of ["customers","appointments"]){
 const seen=kind==="customers"?customers:new Set();
 for(const record of data[kind]){
 if(!record||typeof record.id!=="string"||!/^[A-Za-z0-9_-]{1,128}$/.test(record.id)||record.businessId!==businessId)throw Error("Invalid record identity");
 if(seen.has(record.id))throw Error("Duplicate record identity");
 // A walk-in can omit the link. An explicit link must resolve within this backup.
 if(kind==="appointments"&&Object.hasOwn(record,"customerId")&&!customers.has(record.customerId))
   throw Error("Invalid customer reference");
 seen.add(record.id);
 }
 }
 return summary;
}
module.exports={validateRecords};