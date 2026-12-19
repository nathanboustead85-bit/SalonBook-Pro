"use strict";
// Local scheduling hint for the emulator only. Every request still runs its
// own authorised Firestore transaction, including timeout and overflow cases.
function createSlotQueue(){
 const slots=new Map();
 let pending=0;
 return async function schedule(d,run){
  if(d.action!=="create"||pending>=1000)return run(false);
  const key=JSON.stringify([d.businessId,d.staffId,d.date,d.startTime]);
  let slot=slots.get(key);
  const waited=Boolean(slot);
  pending++;
  if(!slot){
   slot={active:1,waiting:new Set()};
   slots.set(key,slot);
  }else{
   await new Promise(resolve=>{
    // Reserve the slot before waking a waiter. A timeout admits one
    // more transaction but never removes a holder still in progress.
    const admit=()=>{
     if(!slot.waiting.delete(admit))return;
     clearTimeout(timer);
     slot.active++;
     resolve();
    };
    const timer=setTimeout(admit,1000);
    slot.waiting.add(admit);
   });
  }
  try{
   return await run(waited);
  }finally{
   pending--;
   if(--slot.active===0){
    const next=slot.waiting.values().next().value;
    if(next)next();
    else slots.delete(key);
   }
  }
 };
}
module.exports={createSlotQueue};
