(function(root){
"use strict";
function validateSelection(selection){
  if(!selection||typeof selection!=="object"||Array.isArray(selection))throw Error("Invalid selection");
  const {date,start,serviceId,staffId}=selection;
  if(![serviceId,staffId].every(v=>typeof v==="string"&&/^[A-Za-z0-9_-]{1,80}$/.test(v))||typeof date!=="string"||!/^20\d\d-\d\d-\d\d$/.test(date)||typeof start!=="string"||!/^([01]\d|2[0-3]):[0-5]\d$/.test(start))throw Error("Invalid selection");
  const day=new Date(date+"T00:00:00Z");
  if(!Number.isFinite(+day)||day.toISOString().slice(0,10)!==date)throw Error("Invalid selection");
  return {date,start,serviceId,staffId};
}
function createSubmission({approved,fetcher,origin,makeId}){
 let pending=null,busy=false;
 return async function submit(selection,token){
  if(approved!==true||origin!=="https://boustio-staging.web.app")throw Error("Staging unavailable");
  if(busy)throw Error("Submission pending");
  if(typeof token!=="string"||token.length>16393||! /^[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+$/.test(token))throw Error("Sign in required");
  const {date,start,serviceId,staffId}=validateSelection(selection);
  const key=JSON.stringify([date,start,serviceId,staffId]);
  if(pending&&pending.key!==key)throw Error("Resolve pending booking first");
  pending??={key,requestId:makeId()};
  busy=true;
  try{
   const response=await fetcher("/api/synthetic-booking",{method:"POST",headers:{"Content-Type":"application/json",Authorization:"Bearer "+token},credentials:"omit",redirect:"error",cache:"no-store",body:JSON.stringify({date,start,serviceId,staffId,requestId:pending.requestId})});
   if(!response.ok)throw Error("Booking not confirmed");
   const result=await response.json();
   if(!result||typeof result!=="object"||Array.isArray(result)||Object.keys(result).sort().join(",")!=="acceptingBookings,appointmentId,synthetic"||result.synthetic!==true||result.acceptingBookings!==false||typeof result.appointmentId!=="string"||!/^[a-f0-9]{64}$/.test(result.appointmentId))throw Error("Invalid confirmation");
   pending=null;
   return result.appointmentId;
  }finally{busy=false;}
 };
}
if(typeof module==="object")module.exports={createSubmission,validateSelection};
else root.BoustioStagingSubmission=Object.freeze({validateSelection,create:()=>createSubmission({approved:false,fetcher:root.fetch.bind(root),origin:root.location.origin,makeId:()=>root.crypto.randomUUID()})});
})(typeof window==="undefined"?null:window);
