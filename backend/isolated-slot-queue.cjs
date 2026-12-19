"use strict";
// Local scheduling hint for the emulator only. Every request still runs its
// own authorised Firestore transaction, including timeout and overflow cases.
function createSlotQueue(){
 const tails=new Map();
 let pending=0;
 return async function schedule(d,run){
  if(d.action!=="create"||pending>=1000)return run(false);
  const key=JSON.stringify([d.businessId,d.staffId,d.date,d.startTime]);
  const prior=tails.get(key);
  let release;
  const done=new Promise(resolve=>{release=resolve;});
  tails.set(key,done);
  pending++;
  try{
   if(prior){
    let timer;
    try{
     await Promise.race([prior,new Promise(resolve=>{timer=setTimeout(resolve,1000);})]);
    }finally{clearTimeout(timer);}
   }
   return await run(Boolean(prior));
  }finally{
   pending--;
   if(tails.get(key)===done)tails.delete(key);
   release();
  }
 };
}
module.exports={createSlotQueue};
