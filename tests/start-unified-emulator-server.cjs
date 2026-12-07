"use strict";
const {initializeApp}=require("firebase-admin/app");
const {getAuth}=require("firebase-admin/auth");
const {getFirestore,FieldValue}=require("firebase-admin/firestore");
const {createIntegrationServer}=require("../backend/emulator-integration-server.cjs");
async function main(){
 if(process.env.GCLOUD_PROJECT!=="demo-boustio"||!/^127\.0\.0\.1:\d+$/.test(process.env.FIREBASE_AUTH_EMULATOR_HOST||"")||!/^127\.0\.0\.1:\d+$/.test(process.env.FIRESTORE_EMULATOR_HOST||""))throw Error("Isolated emulators required");
 const app=initializeApp({projectId:"demo-boustio"}),auth=getAuth(app),db=getFirestore(app);
 const user=await auth.createUser({email:"unified-android@example.test",password:"SyntheticTest123!",emailVerified:true});
 const schedule=Object.fromEntries(["monday","tuesday","wednesday","thursday","friday","saturday","sunday"].map(d=>[d,{open:"09:00",close:"17:00"}]));
 await db.collection("businesses").doc(user.uid).collection("catalogue").doc("current").set({schemaVersion:1,business:{ownerUid:user.uid,published:true,acceptingBookings:true},services:[{id:"cut",name:"Cut",active:true,durationMinutes:30,price:20}],staff:[{id:"staff",name:"Staff",active:true,serviceIds:["cut"],weeklySchedule:schedule}]});
 const server=createIntegrationServer({db,auth,serverTimestamp:FieldValue.serverTimestamp});
 server.listen(8766,"127.0.0.1",()=>console.log("Unified emulator ready"));
}
main().catch(e=>{console.error(e.message);process.exit(1);});
