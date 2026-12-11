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
 // Inject four conflicts on successive continuations, only in this isolated test server.
 const ownerCommand=require("../backend/integration-booking-handler.cjs").createHandler({db,auth,serverTimestamp:FieldValue.serverTimestamp,strictActor:true});
 const listener=server.listeners("request")[0];
 server.removeListener("request",listener);
 let injected=0;
 let lastConflict=0n;
 let restarted=false;
 server.on("request",async(req,res)=>{
  const url=new URL(req.url,"http://127.0.0.1");
  if(req.method==="POST"&&url.pathname==="/test/withdraw-access"){
   res.setHeader("Cache-Control","no-store");
   try{
    if(req.socket.remoteAddress!=="127.0.0.1")throw Error("Denied");
    const identity=await auth.verifyIdToken((req.headers.authorization||"").replace(/^Bearer /,""),true);
    if(identity.uid!==user.uid)throw Error("Denied");
    await auth.updateUser(user.uid,{disabled:true});
    console.log("SYNTHETIC_ACCESS_WITHDRAWN");
    res.writeHead(200);res.end("{}");
   }catch{res.writeHead(403);res.end("{}");}
   return;
  }
  if(req.method==="POST"&&url.pathname==="/test/owner-command"){
   res.setHeader("Cache-Control","no-store");res.setHeader("Content-Type","application/json");
   try{
    if(req.socket.remoteAddress!=="127.0.0.1")throw Error("Denied");
    let raw="";for await(const chunk of req){raw+=chunk;if(raw.length>16384)throw Error("Invalid request");}
    const body=JSON.parse(raw);
    if(body.businessId!==user.uid||body.actorId!==user.uid||!["cancel","reschedule"].includes(body.action))throw Error("Denied");
    const receipt=await ownerCommand(req.headers.authorization,body);
    res.end(JSON.stringify({receipt}));
   }catch{res.statusCode=403;res.end(JSON.stringify({error:"Command rejected"}));}
   return;
  }
  if(injected>0&&req.method==="GET"&&url.pathname==="/api/emulator/calendar"&&url.searchParams.get("consistent")==="1"&&!url.searchParams.has("afterId")){
   const elapsed=Number(process.hrtime.bigint()-lastConflict)/1e6;
   console.log("ANDROID_CALENDAR_RESTART "+injected+" "+Math.round(elapsed));
   restarted=true;
  }
  if(injected<4&&req.method==="GET"&&url.pathname==="/api/emulator/calendar"&&url.searchParams.has("snapshot")&&url.searchParams.has("afterId")&&/^Bearer [^\s]+$/.test(req.headers.authorization||"")){
   if(injected>0&&!restarted)throw Error("Continuation retried without restarting calendar");
   restarted=false;
   lastConflict=process.hrtime.bigint();
   injected++;
   console.log("ANDROID_CALENDAR_CONFLICT_INJECTED "+injected);
   res.writeHead(409,{"Content-Type":"application/json","Cache-Control":"no-store"});
   return res.end(JSON.stringify({error:"Calendar changed; restart refresh"}));
  }
  return listener(req,res);
 });
 server.listen(8766,"127.0.0.1",()=>console.log("Unified emulator ready"));
}
main().catch(e=>{console.error(e.message);process.exit(1);});
