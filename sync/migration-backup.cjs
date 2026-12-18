"use strict";
// Dry-run integrity prototype. Digest must be retained separately in trusted storage.
const {createHash}=require("node:crypto");
const digest=raw=>createHash("sha256").update(raw,"utf8").digest("hex");
// JSON.parse validates syntax but collapses duplicate names. Walk the valid
// input iteratively so each object has its own set of decoded property names.
function requireUniqueFields(raw){
 const objects=[];
 for(let i=0;i<raw.length;i++){
  if(raw[i]==='{')objects.push(null);
  else if(raw[i]==='}')objects.pop();
  else if(raw[i]==='"'){
   const start=i;
   while(raw[++i]!=='"'){
    if(raw[i]==='\\')i++;
   }
   const end=i+1;
   while(i+1<raw.length&&/\s/.test(raw[i+1]))i++;
   if(raw[i+1]!==':')continue;
   const key=JSON.parse(raw.slice(start,end));
   const names=objects[objects.length-1]??=new Set();
   if(names.has(key))throw Error("Ambiguous backup fields");
   names.add(key);
  }
 }
}
function validateBackup(raw,expectedDigest,businessId){
 if(typeof raw!=="string"||Buffer.byteLength(raw)>5000000||typeof expectedDigest!=="string"||digest(raw)!==expectedDigest)throw Error("Backup integrity failure");
 let data;
 try{data=JSON.parse(raw);}catch{throw Error("Invalid backup JSON");}
 requireUniqueFields(raw);
 if(!data||data.schemaVersion!==1||typeof businessId!=="string"||!/^[A-Za-z0-9_-]{1,128}$/.test(businessId)||data.businessId!==businessId||!Array.isArray(data.appointments)||!Array.isArray(data.customers))throw Error("Invalid backup scope or schema");
 return {appointmentCount:data.appointments.length,customerCount:data.customers.length,digest:expectedDigest};
}
module.exports={validateBackup};