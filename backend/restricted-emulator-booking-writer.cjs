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
 return async(authorization,body)=>{
  if(!body || body.action!=="create")throw Error("Create only");
  return handle(authorization,body);
 };
}
module.exports={createRestrictedWriter};
