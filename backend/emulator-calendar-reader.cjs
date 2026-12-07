"use strict";
const {projectCalendar}=require("./emulator-calendar-projection.cjs");
function createCalendarReader({db,auth}){
 if(process.env.GCLOUD_PROJECT!=="demo-boustio"||db?.projectId!=="demo-boustio"||auth?.app?.options?.projectId!=="demo-boustio"||!/^127\.0\.0\.1:\d+$/.test(process.env.FIRESTORE_EMULATOR_HOST||"")||!/^127\.0\.0\.1:\d+$/.test(process.env.FIREBASE_AUTH_EMULATOR_HOST||""))throw Error("Isolated emulator required");
 return async(authorization,businessId)=>{
  const match=/^Bearer ([^\s]+)$/.exec(authorization||"");
  if(!match)throw Error("Unauthenticated");
  const identity=await auth.verifyIdToken(match[1],true);
  if(!identity.uid||identity.uid!==businessId||!/^[A-Za-z0-9_-]{1,128}$/.test(businessId))throw Error("Denied");
  const root=db.collection("businesses").doc(businessId);
  return db.runTransaction(async tx=>{
   const catalogue=(await tx.get(root.collection("catalogue").doc("current"))).data();
   if(!catalogue||catalogue.business?.ownerUid!==businessId)throw Error("Unavailable");
   const rows=await tx.get(root.collection("appointments").limit(501));
   return projectCalendar(businessId,rows.docs.map(d=>{const a=d.data();if(a.id!==d.id)throw Error("Invalid appointment");return a;}),catalogue);
  },{readOnly:true});
 };
}
module.exports={createCalendarReader};
