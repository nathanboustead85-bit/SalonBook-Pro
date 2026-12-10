"use strict";
const {createHash}=require("node:crypto");
const {projectCalendar}=require("./emulator-calendar-projection.cjs");
function createCalendarReader({db,auth}){
 if(process.env.GCLOUD_PROJECT!=="demo-boustio"||db?.projectId!=="demo-boustio"||auth?.app?.options?.projectId!=="demo-boustio"||!/^127\.0\.0\.1:\d+$/.test(process.env.FIRESTORE_EMULATOR_HOST||"")||!/^127\.0\.0\.1:\d+$/.test(process.env.FIREBASE_AUTH_EMULATOR_HOST||""))throw Error("Isolated emulator required");
 return async(authorization,businessId,range)=>{
  const match=/^Bearer ([^\s]+)$/.exec(authorization||"");
  if(!match)throw Error("Unauthenticated");
  const identity=await auth.verifyIdToken(match[1],true);
  if(!identity.uid||identity.uid!==businessId||!/^[A-Za-z0-9_-]{1,128}$/.test(businessId))throw Error("Denied");
  if(range!==undefined){
   const valid=d=>typeof d==="string"&&/^[0-9]{4}-[0-9]{2}-[0-9]{2}$/.test(d)&&Number.isFinite(Date.parse(d))&&new Date(d).toISOString().slice(0,10)===d;
   if(!range||!valid(range.from)||!valid(range.to)||range.from>range.to||Date.parse(range.to)-Date.parse(range.from)>31*86400000)throw Error("Invalid calendar range");
  }
  if(range?.pageSize!==undefined&&(!Number.isInteger(range.pageSize)||range.pageSize<1||range.pageSize>200))throw Error("Invalid calendar page");
  if(range?.after!==undefined&&(!range.pageSize||typeof range.after.id!=="string"||!/^[A-Za-z0-9_-]{1,128}$/.test(range.after.id)||typeof range.after.date!=="string"||range.after.date<range.from||range.after.date>range.to||!/^[0-9]{4}-[0-9]{2}-[0-9]{2}$/.test(range.after.date)||!Number.isFinite(Date.parse(range.after.date))||new Date(range.after.date).toISOString().slice(0,10)!==range.after.date))throw Error("Invalid calendar cursor");
  if(range?.snapshot!==undefined&&(!range.pageSize||typeof range.snapshot!=="string"||!/^[a-f0-9]{64}$/.test(range.snapshot)))throw Error("Invalid snapshot");
  const root=db.collection("businesses").doc(businessId);
  return db.runTransaction(async tx=>{
   const catalogue=(await tx.get(root.collection("catalogue").doc("current"))).data();
   if(!catalogue||catalogue.business?.ownerUid!==businessId)throw Error("Unavailable");
   const collection=root.collection("appointments");
   const query=range===undefined?collection:collection.where("date",">=",range.from).where("date","<=",range.to);
   if(range?.pageSize){
    let ordered=query.orderBy("date").orderBy("__name__");
    // Opt-in consistency contract: compare the entire bounded range within the same read transaction.
    let snapshot;
    if(range.consistent===true||range.snapshot!==undefined){
     const all=await tx.get(ordered.limit(5001));
     if(all.size>5000)throw Error("Calendar range too large");
     const hash=createHash("sha256");
     hash.update(JSON.stringify(catalogue));
     for(const doc of all.docs)hash.update(JSON.stringify([doc.id,doc.data()]));
     snapshot=hash.digest("hex");
     if(range.snapshot!==undefined&&range.snapshot!==snapshot)throw Error("Calendar changed");
    }
    if(range.after)ordered=ordered.startAfter(range.after.date,range.after.id);
    const rows=await tx.get(ordered.limit(range.pageSize+1));
    const docs=rows.docs.slice(0,range.pageSize);
    const payload=projectCalendar(businessId,docs.map(d=>{const a=d.data();if(a.id!==d.id)throw Error("Invalid appointment");return a;}),catalogue);
    const last=docs[docs.length-1];
    return {...payload,...(snapshot===undefined?{}:{snapshot}),nextCursor:rows.size>range.pageSize?{date:last.data().date,id:last.id}:null};
   }
   const rows=await tx.get(query.limit(501));
   return projectCalendar(businessId,rows.docs.map(d=>{const a=d.data();if(a.id!==d.id)throw Error("Invalid appointment");return a;}),catalogue);
  },{readOnly:true});
 };
}
module.exports={createCalendarReader};
