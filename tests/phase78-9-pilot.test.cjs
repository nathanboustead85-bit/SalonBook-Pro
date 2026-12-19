'use strict';
const {test}=require('node:test'),a=require('node:assert/strict'),{required,assess}=require('../security/phase78-pilot.cjs');
const all=Object.fromEntries(required.map(k=>[k,true]));
test('default pilot blocked',()=>a.equal(assess().missing.length,required.length));
test('completed checklist never authorizes pilot',()=>a.deepEqual(assess(all),{missing:[],checklistComplete:true,pilotAuthorized:false,productionAuthorized:false}));
for(const k of required)test('missing '+k+' blocks checklist',()=>a.equal(assess({...all,[k]:false}).checklistComplete,false));
test('inherited approvals rejected',()=>a.equal(assess(Object.create(all)).checklistComplete,false));

test('computed restore or rollback completion cannot satisfy the pilot checklist',()=>{
 for(const key of ['restore','rollback']){
  const records=Object.defineProperty({...all},key,{get(){return true}});
  a.deepEqual(assess(records).missing,[key]);
 }
 a.equal(assess(Object.assign([],all)).checklistComplete,false);
});

test('pilot checklist cannot infer scope, stop criteria or fallback from general readiness',()=>{
 const original={security:true,billing:true,monitoring:true,restore:true,rollback:true,
  runtime:true,load:true,ownerConsent:true,businessConsent:true,support:true,
  privacy:true,bookingAcceptance:true};
 const outstanding=['pilotScope','stopCriteria','manualFallback'];
 const before=assess(original);
 a.equal(before.checklistComplete,false);
 for(const key of outstanding){
  a.ok(before.missing.includes(key));
  const item={...all};
  delete item[key];
  a.deepEqual(assess(item).missing,[key]);
  const derived=Object.defineProperty(item,key,{get(){throw Error('Computed decision');}});
  a.deepEqual(assess(derived).missing,[key]);
 }
 a.equal(before.pilotAuthorized,false);
 a.equal(before.productionAuthorized,false);
});
