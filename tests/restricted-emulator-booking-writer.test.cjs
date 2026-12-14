const {test,after}=require("node:test");
const a=require("node:assert/strict");
const {initializeApp,deleteApp}=require("firebase-admin/app");
const {getAuth}=require("firebase-admin/auth");
const {getFirestore,FieldValue}=require("firebase-admin/firestore");
const {createRestrictedWriter}=require("../backend/restricted-emulator-booking-writer.cjs");
const host=process.env.FIREBASE_AUTH_EMULATOR_HOST;
if(process.env.GCLOUD_PROJECT!=="demo-boustio"||!/^127\.0\.0\.1:\d+$/.test(host||"")||!/^127\.0\.0\.1:\d+$/.test(process.env.FIRESTORE_EMULATOR_HOST||""))throw Error("Isolated emulators required");
const app=initializeApp({projectId:"demo-boustio"}),auth=getAuth(app),db=getFirestore(app);
after(()=>deleteApp(app));
test("restricted writer rejects invalid identity and non-create actions; retry preserves one appointment",async()=>{
 const password="TestOnly123!",email="restricted-writer@example.test";
 const user=await auth.createUser({email,password,emailVerified:true});
 const response=await fetch("http://"+host+"/identitytoolkit.googleapis.com/v1/accounts:signInWithPassword?key=fake-api-key",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({email,password,returnSecureToken:true})});
 a.ok(response.ok);
 const header="Bearer "+(await response.json()).idToken;
 const b=user.uid,root=db.collection("businesses").doc(b);
 const date=new Date(Date.now()+3*86400000).toISOString().slice(0,10);
 const day=["sunday","monday","tuesday","wednesday","thursday","friday","saturday"][new Date(date+"T12:00:00Z").getUTCDay()];
 await root.collection("catalogue").doc("current").set({schemaVersion:1,business:{ownerUid:b,published:true,acceptingBookings:true},services:[{id:"cut",name:"Cut",active:true,durationMinutes:30,price:20}],staff:[{id:"staff",name:"Staff",active:true,serviceIds:["cut"],weeklySchedule:{[day]:{open:"09:00",close:"17:00"}}}]});
 const write=createRestrictedWriter({db,auth,serverTimestamp:FieldValue.serverTimestamp});
 const draft={action:"create",businessId:b,appointmentId:"booking",requestId:"create",expectedRevision:0,serviceId:"cut",staffId:"staff",date,startTime:"09:00",actorId:b};
 await a.rejects(write("Bearer invalid",draft),/Unauthenticated/);
 await a.rejects(write(header,{...draft,actorId:"other"}),/Denied/);
 await a.rejects(write(header,{...draft,action:"cancel"}),/Create only/);
 a.equal((await root.collection("appointments").get()).size,0);
 await write(header,draft);
 await write(header,draft);
 a.equal((await root.collection("appointments").get()).size,1);
 a.equal((await root.collection("bookingRequests").get()).size,1);
});

test("concurrent customers contend for one slot while separate staff remain bookable",async()=>{
 const password="TestOnly123!";
 const login=async email=>{
  const u=await auth.createUser({email,password,emailVerified:true});
  const res=await fetch("http://"+host+"/identitytoolkit.googleapis.com/v1/accounts:signInWithPassword?key=fake-api-key",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({email,password,returnSecureToken:true})});
  a.ok(res.ok);return {uid:u.uid,header:"Bearer "+(await res.json()).idToken};
 };
 const owner=await login("stress-owner@example.test");
 const customers=await Promise.all(Array.from({length:8},(_,i)=>login("stress-customer-"+i+"@example.test")));
 const b=owner.uid,root=db.collection("businesses").doc(b);
 const date=new Date(Date.now()+3*86400000).toISOString().slice(0,10);
 const day=["sunday","monday","tuesday","wednesday","thursday","friday","saturday"][new Date(date+"T12:00:00Z").getUTCDay()];
 await root.collection("catalogue").doc("current").set({schemaVersion:1,business:{ownerUid:b,published:true,acceptingBookings:true},services:[{id:"cut",name:"Cut",active:true,durationMinutes:30,price:20}],staff:["staff","other"].map(id=>({id,name:id,active:true,serviceIds:["cut"],weeklySchedule:{[day]:{open:"09:00",close:"17:00"}}}))});
 const write=createRestrictedWriter({db,auth,serverTimestamp:FieldValue.serverTimestamp});
 const draft=(i,staffId="staff",startTime="09:00",suffix="")=>({action:"create",businessId:b,appointmentId:"booking-"+i+suffix,requestId:"request-"+i+suffix,expectedRevision:0,serviceId:"cut",staffId,date,startTime,actorId:customers[i].uid});
 const results=await Promise.allSettled(customers.map((u,i)=>write(u.header,draft(i))));
 const winners=results.map((v,i)=>v.status==="fulfilled"?i:-1).filter(i=>i>=0);
 a.equal(winners.length,1);
 const winner=winners[0];
 a.equal((await root.collection("appointments").get()).size,1);
 a.equal((await root.collection("bookingRequests").get()).size,1);
 const replay=await write(customers[winner].header,draft(winner));
 a.deepEqual(replay,results[winner].value);
 const parallel=await Promise.allSettled([write(customers[0].header,draft(0,"other","09:00","-other")),write(customers[1].header,draft(1,"staff","09:15","-overlap")),write(customers[2].header,draft(2,"staff","09:30","-adjacent"))]);
 a.equal(parallel[0].status,"fulfilled");a.equal(parallel[1].status,"rejected");a.equal(parallel[2].status,"fulfilled");
 const appointments=await root.collection("appointments").get();
 a.equal(appointments.size,3);
 a.equal((await root.collection("bookingRequests").get()).size,3);
 a.equal(appointments.docs.filter(d=>d.data().staffId==="staff").length,2);
 a.equal(appointments.docs.filter(d=>d.data().staffId==="other").length,1);
});

test("25, 50, 100, 250, 500 and 1000 concurrent requests across independent businesses preserve tenant isolation",async()=>{
 const {performance}=require("node:perf_hooks");
 const password="TestOnly123!";
 const login=async email=>{
  const u=await auth.createUser({email,password,emailVerified:true});
  const res=await fetch("http://"+host+"/identitytoolkit.googleapis.com/v1/accounts:signInWithPassword?key=fake-api-key",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({email,password,returnSecureToken:true})});
  a.ok(res.ok);return {uid:u.uid,header:"Bearer "+(await res.json()).idToken};
 };
 const date=new Date(Date.now()+3*86400000).toISOString().slice(0,10);
 const day=["sunday","monday","tuesday","wednesday","thursday","friday","saturday"][new Date(date+"T12:00:00Z").getUTCDay()];
 const write=createRestrictedWriter({db,auth,serverTimestamp:FieldValue.serverTimestamp});
 const customers=[];
 for(let i=0;i<1000;i+=5)customers.push(...await Promise.all(Array.from({length:5},(_,j)=>login("load-customer-"+(i+j)+"@example.test"))));
 const owners=await Promise.all(Array.from({length:5},(_,i)=>login("load-owner-"+i+"@example.test")));
 const roots=owners.map(u=>db.collection("businesses").doc(u.uid));
 await Promise.all(roots.map((root,i)=>root.collection("catalogue").doc("current").set({schemaVersion:1,business:{ownerUid:owners[i].uid,published:true,acceptingBookings:true},services:[{id:"cut",name:"Cut",active:true,durationMinutes:30,price:20}],staff:[{id:"staff",name:"Staff",active:true,serviceIds:["cut"],weeklySchedule:{[day]:{open:"09:00",close:"17:00"}}}]})));
 for(const [count,startTime,round] of [[25,"09:00","a"],[50,"10:00","b"],[100,"11:00","c"],[250,"12:00","d"],[500,"13:00","e"],[1000,"13:30","f"]]){
  const times=[];
  const drafts=customers.slice(0,count).map((u,i)=>({action:"create",businessId:owners[i%5].uid,appointmentId:"load-"+round+"-"+Math.floor(i/5),requestId:"load-"+round+"-"+Math.floor(i/5),expectedRevision:0,serviceId:"cut",staffId:"staff",date,startTime,actorId:u.uid}));
  const start=performance.now();
  const results=await Promise.allSettled(drafts.map(async(d,i)=>{const t=performance.now();try{return await write(customers[i].header,d);}finally{times.push(performance.now()-t);}}));
  times.sort((a,b)=>a-b);
  console.log(JSON.stringify({scenario:"isolated-booking-contention",count,elapsedMs:Math.round(performance.now()-start),p50Ms:Math.round(times[Math.ceil(count*.5)-1]),p95Ms:Math.round(times[Math.ceil(count*.95)-1]),accepted:results.filter(r=>r.status==="fulfilled").length,rejections:results.reduce((counts,r)=>{if(r.status==="rejected"){const k=String(r.reason?.code||r.reason?.message||"unknown");counts[k]=(counts[k]||0)+1;}return counts;},{})}));
  const rejected=results.filter(r=>r.status==="rejected");
  a.equal(rejected.length,count-5);
  a.ok(rejected.every(r=>r.reason?.message==="Occupied"||r.reason?.code==="BOOKING_BUSY"));
  a.equal(rejected.filter(r=>r.reason?.code==="BOOKING_BUSY").length,count===1000?360:0);
  for(let tenant=0;tenant<5;tenant++){
   const winners=results.map((r,i)=>r.status==="fulfilled"&&i%5===tenant?i:-1).filter(i=>i>=0);
   a.equal(winners.length,1);
   const i=winners[0],receipt=results[i].value;
   a.equal(receipt.businessId,owners[tenant].uid);a.equal(receipt.actorId,customers[i].uid);
   const record=(await roots[tenant].collection("appointments").doc(drafts[i].appointmentId).get()).data();
   a.equal(record.businessId,owners[tenant].uid);a.equal(record.customerUid,customers[i].uid);
   const expected=round==="a"?1:round==="b"?2:round==="c"?3:round==="d"?4:round==="e"?5:6;
   a.equal((await roots[tenant].collection("appointments").get()).size,expected);
   a.equal((await roots[tenant].collection("bookingRequests").get()).size,expected);
  }
 }
 // Same request volume, but distinct staff per business instead of one contested slot.
 for(const count of [250,500,1000]){
 await Promise.all(roots.map((root,i)=>root.collection("catalogue").doc("current").update({staff:Array.from({length:count/5},(_,j)=>({id:"staff-"+j,name:"Staff "+j,active:true,serviceIds:["cut"],weeklySchedule:{[day]:{open:"09:00",close:"17:00"}}}))})));
 const start=performance.now(),times=[];
 const distributed=await Promise.allSettled(customers.slice(0,count).map(async(u,i)=>{
  const t=performance.now();
  try{return await write(u.header,{action:"create",businessId:owners[i%5].uid,appointmentId:"distributed-"+count+"-"+i,requestId:"distributed-"+count+"-"+i,expectedRevision:0,serviceId:"cut",staffId:"staff-"+Math.floor(i/5),date,startTime:count===250?"14:00":count===500?"15:00":"16:00",actorId:u.uid});}
  finally{times.push(performance.now()-t);}
 }));
 times.sort((a,b)=>a-b);
 console.log(JSON.stringify({scenario:"isolated-booking-distributed",count,elapsedMs:Math.round(performance.now()-start),p50Ms:Math.round(times[Math.ceil(count*.5)-1]),p95Ms:Math.round(times[Math.ceil(count*.95)-1]),accepted:distributed.filter(r=>r.status==="fulfilled").length,rejections:distributed.reduce((counts,r)=>{if(r.status==="rejected"){const k=String(r.reason?.code||r.reason?.message||"unknown");counts[k]=(counts[k]||0)+1;}return counts;},{})}));
 a.equal(distributed.filter(r=>r.status==="fulfilled").length,count);
 for(const root of roots){a.equal((await root.collection("appointments").get()).size,count===250?56:count===500?156:356);a.equal((await root.collection("bookingRequests").get()).size,count===250?56:count===500?156:356);}

 }
 // Sustained sequence: repeated bursts using distinct dates and the same authenticated users.
 for(let wave=0;wave<10;wave++){
  const waveDate=new Date(Date.now()+(10+wave*7)*86400000).toISOString().slice(0,10);
  const started=performance.now();
  const results=await Promise.allSettled(customers.slice(0,100).map((u,i)=>write(u.header,{action:"create",businessId:owners[i%5].uid,appointmentId:"sustained-"+wave+"-"+i,requestId:"sustained-"+wave+"-"+i,expectedRevision:0,serviceId:"cut",staffId:"staff-"+Math.floor(i/5),date:waveDate,startTime:"10:00",actorId:u.uid})));
  console.log(JSON.stringify({scenario:"isolated-booking-sustained",wave:wave+1,count:100,elapsedMs:Math.round(performance.now()-started),accepted:results.filter(r=>r.status==="fulfilled").length}));
  a.equal(results.filter(r=>r.status==="fulfilled").length,100);
  for(let i=0;i<100;i++){a.equal(results[i].value.actorId,customers[i].uid);a.equal(results[i].value.businessId,owners[i%5].uid);}
  for(const root of roots){a.equal((await root.collection("appointments").get()).size,356+(wave+1)*20);a.equal((await root.collection("bookingRequests").get()).size,356+(wave+1)*20);}
 }

});

test("10480510 isolated probe lifecycle and conditional cleanup",async()=>{
  // The Admin emulator bypasses IAM. Test containment and version preconditions only.
  const {randomUUID}=require("node:crypto");
  const id=randomUUID();
  const synthetic=getFirestore(app,"boustio-synthetic");
  const ref=synthetic.collection("iamProbeFixtures").doc(id);
  const cleanup=async version=>ref.delete({lastUpdateTime:version});
  const created=await ref.create({id,stage:1});
  let owned=created.writeTime;
  try{
    await a.rejects(ref.create({id,stage:1}),e=>e.code===6);
    const updated=await ref.update({stage:2},{lastUpdateTime:owned});
    owned=updated.writeTime;
    a.equal((await ref.get()).get("stage"),2);
    // A cleanup operator must never delete an intervening version.
    if(!owned.isEqual(created.writeTime))
      await a.rejects(cleanup(created.writeTime),e=>e.code===9);
  }finally{
    await cleanup(owned);
  }
  a.equal((await ref.get()).exists,false);
});
