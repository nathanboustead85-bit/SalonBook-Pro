"use strict";
// Emulator-only adapter. Do not use for live data.
function createStore(db,serverTimestamp,{customerCreation=false}={}){
 if(!/^(127\.0\.0\.1|localhost):\d+$/.test(process.env.FIRESTORE_EMULATOR_HOST||"")||!db||db.projectId!=="demo-boustio"||typeof serverTimestamp!=="function")throw Error("Isolated emulator required");
 const ref=(b,c,k)=>{if(![b,k].every(x=>typeof x==="string"&&/^[A-Za-z0-9_-]{1,180}$/.test(x)))throw Error("Invalid path");return db.collection("businesses").doc(b).collection(c).doc(k);};
 function lockOwner(b,snapshot){
  if(!snapshot.exists)return null;
  const v=snapshot.data();
  if(!v||typeof v.appointmentId!=="string"||v.businessId!==b)throw Error("Invalid lock record");
  return v.appointmentId;
 }
 return {runTransaction:fn=>db.runTransaction(async t=>{
 const read=async(b,c,k)=>{const s=await t.get(ref(b,c,k));return s.exists?s.data():null;};
 // Keep this prefetch inside one transaction attempt, including on retries.
 let catalogue;
 const prefetched=new Map();
 return fn({
 readRequest:async(b,k)=>{
  if(!customerCreation)return read(b,"bookingRequests",k);
  const request=ref(b,"bookingRequests",k),current=ref(b,"catalogue","current");
  const rows=await t.getAll(request,current);
  if(rows.length!==2||rows[0].ref.path!==request.path||rows[1].ref.path!==current.path)
   throw Error("Unexpected customer booking context");
  catalogue={businessId:b,value:rows[1].exists?rows[1].data():null};
  return rows[0].exists?rows[0].data():null;
 },
 readLock:async(b,k)=>{
  const doc=ref(b,"bookingLocks",k);
  return lockOwner(b,prefetched.get(doc.path)??await t.get(doc));
 },
 readLocks:async(b,keys)=>{
  const refs=keys.map(k=>ref(b,"bookingLocks",k));
  const snapshots=refs.every(r=>prefetched.has(r.path))?refs.map(r=>prefetched.get(r.path)):await t.getAll(...refs);
  if(snapshots.length!==refs.length)throw Error("Incomplete lock read");
  return snapshots.map((snapshot,i)=>{
   if(snapshot.ref.path!==refs[i].path)throw Error("Unexpected lock path");
   return lockOwner(b,snapshot);
  });
 },
 readAppointment:async(b,k,keys)=>{
  if(!customerCreation||!keys?.length)return read(b,"appointments",k);
  const refs=[ref(b,"appointments",k),...keys.map(key=>ref(b,"bookingLocks",key))];
  const rows=await t.getAll(...refs);
  if(rows.length!==refs.length||refs.some((r,i)=>rows[i]?.ref?.path!==r.path))
   throw Error("Unexpected appointment and lock context");
  for(const row of rows.slice(1))prefetched.set(row.ref.path,row);
  return rows[0].exists?rows[0].data():null;
 },
 readCatalogue:async b=>catalogue?.businessId===b?catalogue.value:read(b,"catalogue","current"),
 releaseLock:(b,k)=>t.delete(ref(b,"bookingLocks",k)),
 acquireLock:(b,k,v)=>t.create(ref(b,"bookingLocks",k),{appointmentId:v,businessId:b,createdAt:serverTimestamp()}),
 writeAppointment:(b,k,v)=>t.set(ref(b,"appointments",k),{...v,businessId:b,updatedAt:serverTimestamp()}),
 writeRequest:(b,k,v)=>t.create(ref(b,"bookingRequests",k),{...v,createdAt:serverTimestamp()})
 });
 })};
}
module.exports={createStore};
