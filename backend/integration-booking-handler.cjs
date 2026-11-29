"use strict";
const {authenticate}=require("./integration-auth.cjs");
const {prepareRequest}=require("../sync/android-request.cjs");
const {executeBooking}=require("./booking-transaction.cjs");
const {prepareCreation}=require("./trusted-owner-create.cjs");
const {prepareCancellation}=require("./trusted-owner-command.cjs");
const {prepareCustomerCreation}=require("./trusted-customer-create.cjs");
const {prepareReschedule}=require("./trusted-owner-reschedule.cjs");
const {createHash}=require("node:crypto");
// Isolated handler only; no production listener or deployment.
function createHandler({db,auth,serverTimestamp,strictActor=false,observeTiming}){
 const {createStore}=require("./firestore-booking-store.cjs");
 if(!/^127\.0\.0\.1:\d+$/.test(process.env.FIREBASE_AUTH_EMULATOR_HOST||"")||auth?.app?.options?.projectId!=="demo-boustio")throw Error("Isolated auth emulator required");
 const store=createStore(db,serverTimestamp);
 return async(authorization,body)=>{
 const start=performance.now();let authEnd,transactionStart;
 try{
 const identity=await authenticate(authorization,auth.verifyIdToken.bind(auth));
 authEnd=performance.now();
 if(!body||typeof body!=="object"||Array.isArray(body))throw Error("Invalid request");
 if(strictActor && body.actorId!==identity.uid)throw Error("Denied");
 const d=prepareRequest({verified:true,uid:identity.uid,businessId:body.businessId},body,body.requestId);
 let prepare;
 if(d.action==="create")prepare=identity.uid===d.businessId?prepareCreation(identity,d):prepareCustomerCreation(identity,d);
 else if(d.action==="cancel"&&identity.uid===d.businessId)prepare=prepareCancellation(identity,d);
 else if(d.action==="reschedule"&&identity.uid===d.businessId)prepare=prepareReschedule(identity,d);
 else throw Error("Denied");
 transactionStart=performance.now();
 return await executeBooking({store,businessId:d.businessId,actorId:identity.uid,key:d.requestId,receiptVersion:1,fingerprint:createHash("sha256").update(JSON.stringify(d)).digest("hex"),prepare});
 }finally{if(typeof observeTiming==="function"){const end=performance.now();try{observeTiming({totalMs:end-start,authMs:authEnd===undefined?null:authEnd-start,prepareMs:transactionStart===undefined?null:transactionStart-authEnd,transactionMs:transactionStart===undefined?null:end-transactionStart});}catch{ /* diagnostics must not alter booking outcome */ }}}
 };
}
module.exports={createHandler};
