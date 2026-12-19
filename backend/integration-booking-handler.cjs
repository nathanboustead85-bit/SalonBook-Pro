"use strict";
const {isDeepStrictEqual}=require("node:util");
const {authenticate}=require("./integration-auth.cjs");
const {prepareRequest}=require("../sync/android-request.cjs");
const {executeBooking}=require("./booking-transaction.cjs");
const {prepareCreation}=require("./trusted-owner-create.cjs");
const {prepareCancellation}=require("./trusted-owner-command.cjs");
const {prepareCustomerCreation}=require("./trusted-customer-create.cjs");
const {prepareReschedule}=require("./trusted-owner-reschedule.cjs");
const {createHash}=require("node:crypto");
// Isolated handler only; no production listener or deployment.
function createHandler({db,auth,serverTimestamp,strictActor=false}){
 const {createStore}=require("./firestore-booking-store.cjs");
 if(!/^127\.0\.0\.1:\d+$/.test(process.env.FIREBASE_AUTH_EMULATOR_HOST||"")||auth?.app?.options?.projectId!=="demo-boustio")throw Error("Isolated auth emulator required");
 const store=createStore(db,serverTimestamp);
 const customerStore=createStore(db,serverTimestamp,{customerCreation:true});
 const schedule=require("./isolated-slot-queue.cjs").createSlotQueue();
 return async(authorization,body)=>{
 const identity=await authenticate(authorization,auth.verifyIdToken.bind(auth));
 if(!body||typeof body!=="object"||Array.isArray(body))throw Error("Invalid request");
 if(strictActor && body.actorId!==identity.uid)throw Error("Denied");
 const d=prepareRequest({verified:true,uid:identity.uid,businessId:body.businessId},body,body.requestId);
 let prepare;
 if(d.action==="create")prepare=identity.uid===d.businessId?prepareCreation(identity,d):prepareCustomerCreation(identity,d);
 else if(d.action==="cancel"&&identity.uid===d.businessId)prepare=prepareCancellation(identity,d);
 else if(d.action==="reschedule"&&identity.uid===d.businessId)prepare=prepareReschedule(identity,d);
 else throw Error("Denied");
 return schedule(d,async waited=>{
  if(waited){
   const current=await authenticate(authorization,auth.verifyIdToken.bind(auth));
   if(current.uid!==identity.uid)throw Error("Denied");
  }
  const receipt=await executeBooking({store:d.action==="create"&&identity.uid!==d.businessId?customerStore:store,businessId:d.businessId,actorId:identity.uid,key:d.requestId,receiptVersion:1,fingerprint:createHash("sha256").update(JSON.stringify(d)).digest("hex"),prepare});
  // An acknowledgement describes the submitted change, even after later edits.
  // Never forward a stored result that disagrees with the verified command.
  const expected={receiptVersion:1,appointmentId:d.appointmentId,accepted:true,status:"accepted",
   businessId:d.businessId,actorId:identity.uid,requestId:d.requestId,revision:d.expectedRevision+1};
  if(!isDeepStrictEqual(receipt,expected))throw Error("Receipt mismatch");
  return receipt;
 });
 };
}
module.exports={createHandler};
