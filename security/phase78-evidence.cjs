'use strict';
const {required}=require('./phase77-final-audit.cjs');
// Read only recorded values. Inherited or computed metadata is not evidence.
function field(record,key){
 return Object.getOwnPropertyDescriptor(record,key)?.value;
}
function hasDocumentation(record){
 if(!record||typeof record!=='object'||Array.isArray(record))return false;
 const reference=field(record,'reference'),reviewer=field(record,'reviewer');
 const observedAt=field(record,'observedAt');
 return field(record,'environment')==='staging'&&
   typeof reference==='string'&&reference.trim().length>0&&
   typeof reviewer==='string'&&reviewer.trim().length>0&&
   typeof observedAt==='string'&&Number.isFinite(Date.parse(observedAt));
}
function inventory(records={}){
 if(!records||typeof records!=='object'||Array.isArray(records))throw Error('Invalid evidence inventory');
 for(const key of Object.keys(records))if(!required.includes(key))throw Error('Unknown gate');
 const gates=required.map(key=>{
 const documented=hasDocumentation(field(records,key));
 return Object.freeze({key,status:documented?'awaiting-independent-verification':'missing-evidence'});
 });
 return Object.freeze({gates:Object.freeze(gates),openGateCount:gates.length,productionAuthorized:false,paidStagingAuthorized:false});
}
module.exports={inventory};
