'use strict';
const {required}=require('./phase77-final-audit.cjs');
function inventory(records={}){
 if(!records||typeof records!=='object'||Array.isArray(records))throw Error('Invalid evidence inventory');
 for(const key of Object.keys(records))if(!required.includes(key))throw Error('Unknown gate');
 const gates=required.map(key=>{
 const r=Object.hasOwn(records,key)?records[key]:null;
 const documented=!!(r&&typeof r==='object'&&r.environment==='staging'&&typeof r.reference==='string'&&r.reference.trim()&&typeof r.reviewer==='string'&&r.reviewer.trim()&&typeof r.observedAt==='string'&&Number.isFinite(Date.parse(r.observedAt)));
 return Object.freeze({key,status:documented?'awaiting-independent-verification':'missing-evidence'});
 });
 return Object.freeze({gates:Object.freeze(gates),openGateCount:gates.length,productionAuthorized:false,paidStagingAuthorized:false});
}
module.exports={inventory};
