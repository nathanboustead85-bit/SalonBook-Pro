"use strict";
const {createHandler}=require("./integration-booking-handler.cjs");
// Never exported as a deployed function. Cloud IAM remains independently unverified.
function createRestrictedWriter({db,auth,serverTimestamp}){
 const local=/^127\.0\.0\.1:\d+$/;
 if(process.env.GCLOUD_PROJECT!=="demo-boustio" ||
 !local.test(process.env.FIRESTORE_EMULATOR_HOST||"") ||
 !local.test(process.env.FIREBASE_AUTH_EMULATOR_HOST||"") ||
 db?.projectId!=="demo-boustio" || auth?.app?.options?.projectId!=="demo-boustio")
 throw Error("Isolated emulators required");
 const handle=createHandler({db,auth,serverTimestamp,strictActor:true});
 const queues=new Map();
 return async(authorization,body)=>{
  if(!body || body.action!=="create")throw Error("Create only");
  // Emulator-local admission control only; database transactions remain authoritative.
  const fields=[body.businessId,body.staffId,body.date];
  if(!fields.every(v=>typeof v==="string"&&/^[A-Za-z0-9_-]{1,128}$/.test(v)))return handle(authorization,body);
  const key=JSON.stringify(fields);
  let q=queues.get(key);
  if(!q){q={tail:Promise.resolve(),count:0};queues.set(key,q);}
  if(q.count>=128){const e=Error("Booking temporarily busy");e.code="BOOKING_BUSY";throw e;}
  q.count++;
  const task=q.tail.then(()=>handle(authorization,body));
  q.tail=task.catch(()=>{});
  try{return await task;}finally{if(--q.count===0)queues.delete(key);}
 };
}
module.exports={createRestrictedWriter};
