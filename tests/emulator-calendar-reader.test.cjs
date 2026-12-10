const {test,after}=require("node:test");
const a=require("node:assert/strict");
const {initializeApp,deleteApp}=require("firebase-admin/app");
const {getAuth}=require("firebase-admin/auth");
const {getFirestore,FieldValue}=require("firebase-admin/firestore");
const {createRestrictedWriter}=require("../backend/restricted-emulator-booking-writer.cjs");
const {createCalendarReader}=require("../backend/emulator-calendar-reader.cjs");
const host=process.env.FIREBASE_AUTH_EMULATOR_HOST;
if(process.env.GCLOUD_PROJECT!=="demo-boustio"||!/^127\.0\.0\.1:\d+$/.test(host||"")||!/^127\.0\.0\.1:\d+$/.test(process.env.FIRESTORE_EMULATOR_HOST||""))throw Error("Isolated emulators required");
const app=initializeApp({projectId:"demo-boustio"}),auth=getAuth(app),db=getFirestore(app);
after(()=>deleteApp(app));
test("restricted writer rejects invalid identity and non-create actions; retry preserves one appointment",async()=>{
 const password="TestOnly123!",email="calendar-reader@example.test";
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
 const read=createCalendarReader({db,auth});
 await a.rejects(read("Bearer invalid",b));
 await a.rejects(read(header,"other"),/Denied/);
 const payload=await read(header,b);
 a.deepEqual(payload,{synthetic:true,acceptingBookings:false,appointments:[{id:"booking",date,start:"09:00",end:"09:30",service:"Cut",staff:"Staff",status:"confirmed",revision:1}]});
 a.equal((await root.collection("appointments").get()).size,1);
});

test("large synthetic calendar supports bounded date reads without leaking historical or foreign records",async()=>{
 const {performance}=require("node:perf_hooks");
 const password="TestOnly123!",email="large-calendar@example.test";
 const user=await auth.createUser({email,password,emailVerified:true});
 const response=await fetch("http://"+host+"/identitytoolkit.googleapis.com/v1/accounts:signInWithPassword?key=fake-api-key",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({email,password,returnSecureToken:true})});
 a.ok(response.ok);const header="Bearer "+(await response.json()).idToken;
 const b=user.uid,root=db.collection("businesses").doc(b);
 await root.collection("catalogue").doc("current").set({business:{ownerUid:b},services:[{id:"cut",name:"Cut"}],staff:[{id:"staff",name:"Staff"}]});
 for(let offset=0;offset<3000;offset+=400){
  const batch=db.batch();
  for(let i=offset;i<Math.min(offset+400,3000);i++){
   const id="large-"+i,date=new Date(Date.UTC(2027,0,1+Math.floor(i/10))).toISOString().slice(0,10);
   batch.set(root.collection("appointments").doc(id),{id,businessId:b,historical:false,status:"confirmed",revision:1,staffId:"staff",serviceId:"cut",date,startMinute:540+(i%10)*30,endMinute:570+(i%10)*30,customerUid:"synthetic-private"});
  }
  await batch.commit();
 }
 const read=createCalendarReader({db,auth});
 await a.rejects(read(header,b),/Invalid calendar/);
 await a.rejects(read(header,"other",{from:"2027-01-01",to:"2027-01-07"}),/Denied/);
 await a.rejects(read(header,b,{from:"2027-02-30",to:"2027-03-07"}),/Invalid calendar range/);
 await a.rejects(read(header,b,{from:"2027-01-01",to:"2027-03-01"}),/Invalid calendar range/);
 for(const [from,to,count] of [["2027-01-01","2027-01-01",10],["2027-01-01","2027-01-07",70],["2027-01-01","2027-01-31",310]]){
  const start=performance.now(),result=await read(header,b,{from,to});
  console.log(JSON.stringify({scenario:"large-calendar-range",total:3000,count,elapsedMs:Math.round(performance.now()-start)}));
  a.equal(result.appointments.length,count);
  a.ok(result.appointments.every(v=>v.date>=from&&v.date<=to&&!Object.hasOwn(v,"customerUid")));
  a.equal(new Set(result.appointments.map(v=>v.id)).size,count);
 }
 const seen=new Set();let after;let pages=0;
 do{
  const page=await read(header,b,{from:"2027-01-01",to:"2027-01-31",pageSize:37,after});
  pages++;a.ok(pages<=9);a.ok(page.appointments.length<=37);
  for(const item of page.appointments){a.ok(!seen.has(item.id));seen.add(item.id);}
  after=page.nextCursor||undefined;
 }while(after);
 a.equal(pages,9);a.equal(seen.size,310);
 await a.rejects(read(header,b,{from:"2027-01-01",to:"2027-01-31",pageSize:201}),/Invalid calendar page/);
 await a.rejects(read(header,b,{from:"2027-01-01",to:"2027-01-31",pageSize:37,after:{date:"2027-02-01",id:"large-1"}}),/Invalid calendar cursor/);
 const range={from:"2027-01-01",to:"2027-01-31",pageSize:37,consistent:true};
 const first=await read(header,b,range);
 a.match(first.snapshot,/^[a-f0-9]{64}$/);
 const continuation={...range,after:first.nextCursor,snapshot:first.snapshot};
 const second=await read(header,b,continuation);
 a.equal(second.snapshot,first.snapshot);
 const appointments=root.collection("appointments");
 const target=appointments.doc("large-100");
 const original=(await target.get()).data();
 for(const change of [{status:"cancelled",revision:2},{date:"2027-01-02",revision:2},{startMinute:600,endMinute:630,revision:2}]){
  await target.update(change);
  await a.rejects(read(header,b,continuation),/Calendar changed/);
  await target.set(original);
  a.equal((await read(header,b,continuation)).snapshot,first.snapshot);
 }
 const added=appointments.doc("snapshot-new");
 await added.set({...original,id:"snapshot-new"});
 await a.rejects(read(header,b,continuation),/Calendar changed/);
 await added.delete();
 const catalogue=root.collection("catalogue").doc("current");
 const originalCatalogue=(await catalogue.get()).data();
 await catalogue.update({services:[{id:"cut",name:"Updated cut"}]});
 await a.rejects(read(header,b,continuation),/Calendar changed/);
 await catalogue.set(originalCatalogue);
 a.equal((await read(header,b,continuation)).snapshot,first.snapshot);
 await a.rejects(read(header,b,{...continuation,snapshot:"invalid"}),/Invalid snapshot/);
 await a.rejects(read(header,"other",continuation),/Denied/);
 a.equal((await root.collection("appointments").count().get()).data().count,3000);
});
