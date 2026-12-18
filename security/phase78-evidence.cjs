'use strict';
const {required}=require('./phase77-final-audit.cjs');
// Read only recorded values. Inherited or computed metadata is not evidence.
function field(record,key){
 return Object.getOwnPropertyDescriptor(record,key)?.value;
}
function validObservation(value){
 if(typeof value!=='string')return false;
 const match=/^(\d{4}-\d{2}-\d{2})(?:T(?:[01]\d|2[0-3]):[0-5]\d(?::[0-5]\d(?:\.\d+)?)?(?:Z|[+-]\d{2}:\d{2}))?$/i.exec(value);
 if(!match||!Number.isFinite(Date.parse(value)))return false;
 // Date.parse normalizes some impossible days into the next month.
 // Check the recorded day separately so offsets may cross midnight.
 const day=new Date(match[1]+'T00:00:00Z');
 return Number.isFinite(day.getTime())&&day.toISOString().slice(0,10)===match[1];
}
function hasDocumentation(record){
 if(!record||typeof record!=='object'||Array.isArray(record))return false;
 const reference=field(record,'reference'),reviewer=field(record,'reviewer');
 const observedAt=field(record,'observedAt');
 return field(record,'environment')==='staging'&&
   typeof reference==='string'&&reference.trim().length>0&&
   typeof reviewer==='string'&&reviewer.trim().length>0&&
   validObservation(observedAt);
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
