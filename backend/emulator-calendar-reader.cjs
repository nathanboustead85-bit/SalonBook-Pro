"use strict";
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
  const root=db.collection("businesses").doc(businessId);
  return db.runTransaction(async tx=>{
   const catalogue=(await tx.get(root.collection("catalogue").doc("current"))).data();
   if(!catalogue||catalogue.business?.ownerUid!==businessId)throw Error("Unavailable");
   const collection=root.collection("appointments");
   const query=range===undefined?collection:collection.where("date",">=",range.from).where("date","<=",range.to);
   const rows=await tx.get(query.limit(501));
   return projectCalendar(businessId,rows.docs.map(d=>{const a=d.data();if(a.id!==d.id)throw Error("Invalid appointment");return a;}),catalogue);
  },{readOnly:true});
 };
}
module.exports={createCalendarReader};
