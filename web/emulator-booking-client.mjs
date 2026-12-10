// Independent emulator client. No production endpoints or persistent customer data.
export function createEmulatorBookingClient({getIdentity,fetchImpl=globalThis.fetch,origin=globalThis.location?.origin,makeId=()=>globalThis.crypto.randomUUID()}){
 const url=new URL(origin);
 if(url.protocol!=="http:"||!["127.0.0.1","localhost"].includes(url.hostname))throw Error("Loopback emulator required");
 let pending=null,active=null;
 async function send(){
  const identity=await getIdentity();
  if(!identity?.uid||!identity?.token)throw Error("Authentication required");
  if(pending.actorId!==identity.uid)throw Error("Booking identity changed");
  const response=await fetchImpl(new URL("/api/emulator/bookings",url),{method:"POST",headers:{"Content-Type":"application/json",Authorization:"Bearer "+identity.token},body:JSON.stringify(pending),cache:"no-store",redirect:"error"});
  if(!response.ok)throw Error("Booking not confirmed ("+response.status+")");
  const result=await response.json();
  if(!result?.receipt)throw Error("Missing booking receipt");
  const receipt=result.receipt;
  if(receipt.receiptVersion!==1||receipt.accepted!==true||receipt.status!=="accepted"||
     receipt.appointmentId!==pending.appointmentId||receipt.businessId!==pending.businessId||
     receipt.actorId!==pending.actorId||receipt.requestId!==pending.requestId||
     receipt.revision!==pending.expectedRevision+1)throw Error("Invalid booking receipt");
  pending=null;
  return result.receipt;
 }
 function run(){if(!active)active=send().finally(()=>{active=null;});return active;}
 return {
  async submit(draft){
   if(active)throw Error("Booking already pending");
   if(pending)throw Error("Resolve pending booking before starting another");
   const identity=await getIdentity();
   if(!identity?.uid||!identity?.token)throw Error("Authentication required");
   if(active||pending)throw Error("Booking already pending");
   pending=Object.freeze({action:"create",businessId:draft.businessId,serviceId:draft.serviceId,staffId:draft.staffId,date:draft.date,startTime:draft.startTime,actorId:identity.uid,appointmentId:makeId(),requestId:makeId(),expectedRevision:0});
   return run();
  },
  retry(){if(!pending)throw Error("No pending booking");return run();},
  hasPending(){return pending!==null;}
 };
}
