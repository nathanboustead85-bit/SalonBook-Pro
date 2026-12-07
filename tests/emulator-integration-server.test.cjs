const {test,after}=require("node:test");
const a=require("node:assert/strict");
const {initializeApp,deleteApp}=require("firebase-admin/app");
const {getAuth}=require("firebase-admin/auth");
const {getFirestore,FieldValue}=require("firebase-admin/firestore");
const {createIntegrationServer}=require("../backend/emulator-integration-server.cjs");
const host=process.env.FIREBASE_AUTH_EMULATOR_HOST;
if(process.env.GCLOUD_PROJECT!=="demo-boustio"||!/^127\.0\.0\.1:\d+$/.test(host||"")||!/^127\.0\.0\.1:\d+$/.test(process.env.FIRESTORE_EMULATOR_HOST||""))throw Error("Isolated emulators required");
const app=initializeApp({projectId:"demo-boustio"}),auth=getAuth(app),db=getFirestore(app);
after(()=>deleteApp(app));
test("website HTTP transport authenticates and retries without duplicate appointments",async()=>{
 const password="TestOnly123!",email="unified-route@example.test";
 const user=await auth.createUser({email,password,emailVerified:true});
 const response=await fetch("http://"+host+"/identitytoolkit.googleapis.com/v1/accounts:signInWithPassword?key=fake-api-key",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({email,password,returnSecureToken:true})});
 a.ok(response.ok);
 const header="Bearer "+(await response.json()).idToken;
 const b=user.uid,root=db.collection("businesses").doc(b);
 const date=new Date(Date.now()+3*86400000).toISOString().slice(0,10);
 const day=["sunday","monday","tuesday","wednesday","thursday","friday","saturday"][new Date(date+"T12:00:00Z").getUTCDay()];
 await root.collection("catalogue").doc("current").set({schemaVersion:1,business:{ownerUid:b,published:true,acceptingBookings:true},services:[{id:"cut",name:"Cut",active:true,durationMinutes:30,price:20}],staff:[{id:"staff",name:"Staff",active:true,serviceIds:["cut"],weeklySchedule:{[day]:{open:"09:00",close:"17:00"}}}]});
 const server=createIntegrationServer({db,auth,serverTimestamp:FieldValue.serverTimestamp});
 await new Promise(resolve=>server.listen(0,"127.0.0.1",resolve));
 try{
 const url="http://127.0.0.1:"+server.address().port+"/api/emulator/bookings";
 const draft={action:"create",businessId:b,appointmentId:"booking",requestId:"create",expectedRevision:0,serviceId:"cut",staffId:"staff",date,startTime:"09:00",actorId:b};
 const post=(authorization,body)=>fetch(url,{method:"POST",headers:{"Content-Type":"application/json",authorization},body:JSON.stringify(body)});
 a.equal((await post("Bearer invalid",draft)).status,401);
 a.equal((await post(header,{...draft,actorId:"other"})).status,403);
 a.equal((await root.collection("appointments").get()).size,0);
 const calendar=()=>fetch(url.replace("/bookings","/calendar")+"?businessId="+b,{headers:{authorization:header}});
 a.deepEqual((await (await calendar()).json()).appointments,[]);
 a.equal((await post(header,draft)).status,200);
 a.equal((await post(header,draft)).status,200);
 a.equal((await root.collection("appointments").get()).size,1);
 a.equal((await root.collection("bookingRequests").get()).size,1);
 const result=await calendar();a.equal(result.status,200);
 a.deepEqual(await result.json(),{synthetic:true,acceptingBookings:false,appointments:[{id:"booking",date,start:"09:00",end:"09:30",service:"Cut",staff:"Staff",status:"confirmed",revision:1}]});
 }finally{await new Promise(resolve=>server.close(resolve));}
});
