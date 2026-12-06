(function(root){
"use strict";
function createSubmission({approved,fetcher,origin,makeId}){
 let pending=null,busy=false;
 return async function submit(selection,token){
  if(approved!==true||origin!=="https://boustio-staging.web.app")throw Error("Staging unavailable");
  if(busy)throw Error("Submission pending");
  if(typeof token!=="string"||! /^[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+$/.test(token))throw Error("Sign in required");
  const {date,start,serviceId,staffId}=selection;
  const key=JSON.stringify([date,start,serviceId,staffId]);
  if(pending&&pending.key!==key)throw Error("Resolve pending booking first");
  pending??={key,requestId:makeId()};
  busy=true;
  try{
   const response=await fetcher("/api/synthetic-booking",{method:"POST",headers:{"Content-Type":"application/json",Authorization:"Bearer "+token},credentials:"omit",redirect:"error",cache:"no-store",body:JSON.stringify({date,start,serviceId,staffId,requestId:pending.requestId})});
   if(!response.ok)throw Error("Booking not confirmed");
   const result=await response.json();
   if(result.synthetic!==true||result.acceptingBookings!==false||typeof result.appointmentId!=="string"||!/^[a-f0-9]{64}$/.test(result.appointmentId))throw Error("Invalid confirmation");
   pending=null;
   return result.appointmentId;
  }finally{busy=false;}
 };
}
if(typeof module==="object")module.exports={createSubmission};
else root.BoustioStagingSubmission=Object.freeze({create:()=>createSubmission({approved:false,fetcher:root.fetch.bind(root),origin:root.location.origin,makeId:()=>root.crypto.randomUUID()})});
})(typeof window==="undefined"?null:window);
