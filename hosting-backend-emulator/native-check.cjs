const assert=require('node:assert/strict');
const {spawnSync}=require('node:child_process');
const {initializeApp}=require('firebase-admin/app');
const {getAuth}=require('firebase-admin/auth');
async function verifyInterruptedUndo(db,scenario){
 assert.equal(process.env.GCLOUD_PROJECT,'demo-boustio-backend');
 assert.equal(process.env.FIRESTORE_EMULATOR_HOST,'127.0.0.1:8080');
 const previous=process.env.FUNCTIONS_EMULATOR;
 process.env.FUNCTIONS_EMULATOR='true';
 try{
  const {processImport}=require('./smart-import.cjs');
  const {startTrial}=require('../commercial/subscription-lifecycle.cjs');
  const uid='undo-boundary-'+require('node:crypto').randomUUID();
  const slug='test-'+require('node:crypto').createHash('sha256').update(uid).digest('hex').slice(0,32);
  const business=db.collection('previewBusinesses').doc(slug);
  await business.create({syntheticOwner:uid,business:{slug,acceptingBookings:false,published:true},
   workingHours:{monday:{open:'09:00',close:'18:00'}},
   staff:[{id:'a',active:true,name:'May',serviceIds:['s']}],
   services:[{id:'s',active:true,name:'Cut',durationMinutes:30}]});
  await business.collection('privatePreview').doc('subscription').create(startTrial(null,slug,Date.now()));
  const rows=['2030-04-08','2030-04-15'].map((date,i)=>({date,start:'10:00',staff:'May',service:'Cut',
   name:i?'Sample Second':'Sample First',email:'sample'+i+'@example.test'}));
  const preview=await processImport(db,uid,{slug,action:'preview',rows});
  assert.equal(preview.status,200);
  const token=preview.body.token;
  const approval=await processImport(db,uid,{slug,action:'approve',rows,token});
  assert.equal(approval.body.approved,true);
  const snapshot=async()=>{
   const state={};
   for(const key of ['appointments','importContacts','bookingLocks','practiceImports','importRecovery']){
    const docs=await business.collection(key).get();
    state[key]=Object.fromEntries(docs.docs.map(doc=>[doc.id,doc.data()]));
   }
   return state;
  };
  const before=await snapshot();
  for(const key of ['appointments','importContacts','bookingLocks'])assert.equal(Object.keys(before[key]).length,2);
  const undo=store=>processImport(store,uid,{slug,action:'undo',token});
  // Abort after all writes were staged, before Firestore can commit them.
  const interrupted={collection:key=>db.collection(key),runTransaction:work=>db.runTransaction(async tx=>{
   assert.equal((await work(tx)).body.undone,true);
   throw new Error('Synthetic undo interruption');
  })};
  await assert.rejects(undo(interrupted),/Synthetic undo interruption/);
  assert.deepEqual(await snapshot(),before);
  if(scenario==='shared'){
   // A separate file adds a visit for the same customer during disconnection.
   const later=[{...rows[0],email:rows[0].email.toUpperCase(),start:'11:00'}];
   const submit=(action,extra={})=>processImport(db,uid,{slug,rows:later,action,...extra});
   const mismatch=await submit('preview',{rows:[{...later[0],name:'Different Person'}]});
   assert.deepEqual(mismatch.body.issues,[{row:2,issue:'Email matches another name'}]);
   assert.equal(Object.hasOwn(mismatch.body,'token'),false);
   assert.deepEqual(await snapshot(),before);
   const next=await submit('preview');
   assert.equal(next.body.customers,0);
   assert.equal(next.body.appointments,1);
   const second=next.body.token;
   assert.ok(second&&second!==token);
   const result=await submit('approve',{token:second});
   assert.equal(result.body.approved,true);
   assert.equal(result.body.customers,0);
   const linked=await snapshot();
   assert.deepEqual(linked.importContacts,before.importContacts);
   const firstVisit=Object.values(before.appointments).find(a=>a.date===later[0].date);
   const added=Object.values(linked.appointments).filter(a=>a.batch===second);
   assert.equal(added.length,1);
   assert.equal(added[0].owner,firstVisit.owner);
   assert.equal(added[0].start,'11:00');
   assert.equal((await undo(db)).status,409);
   assert.equal((await submit('recover')).body.approved,true);
   assert.deepEqual(await snapshot(),linked);
   const removeLater=()=>processImport(db,uid,{slug,action:'undo',token:second});
   assert.equal((await removeLater()).body.undone,true);
   const remaining=await snapshot();
   assert.deepEqual(remaining.appointments,before.appointments);
   assert.deepEqual(remaining.importContacts,before.importContacts);
   assert.deepEqual(remaining.practiceImports[token],before.practiceImports[token]);
   assert.equal((await removeLater()).body.undone,true);
   assert.equal((await submit('recover')).status,409);
   assert.deepEqual(await snapshot(),remaining);
   assert.equal((await undo(db)).body.undone,true);
   const cleared=await snapshot();
   assert.deepEqual(cleared.appointments,{});
   assert.deepEqual(cleared.importContacts,{});
   console.log('Smart Import kept shared contacts until the dependent batch was undone');
   return;
  }
  if(scenario==='move'){
   // An owner moves the second visit onto the first day while the caller
   // is disconnected. Undo must re-read both days before deleting anything.
   await business.collection('memberships').doc(uid).create({
    uid,business:slug,synthetic:true,active:true,role:'OWNER'
   });
   const id=Object.keys(before.appointments).find(key=>before.appointments[key].date===rows[1].date);
   assert.ok(id);
   const move={slug,id,action:'reschedule',revision:0,date:rows[0].date,start:'11:00'};
   const {manage}=require('./transactions.cjs');
   assert.deepEqual(await manage(move,uid,{uid,business:slug}),{status:200,revision:1});
   const edited=await snapshot();
   assert.deepEqual(edited.appointments,{...before.appointments,
    [id]:{...before.appointments[id],date:move.date,start:move.start,end:'11:30',revision:1}});
   for(const [day,lock] of Object.entries(before.bookingLocks)){
    assert.equal(edited.bookingLocks[day].revision,lock.revision+1);
   }
   for(const key of ['practiceImports','importContacts','importRecovery']){
    assert.deepEqual(edited[key],before[key]);
   }
   for(let attempt=0;attempt<2;attempt++){
    assert.equal((await undo(db)).status,409);
    assert.deepEqual(await snapshot(),edited);
   }
   console.log('Smart Import rejected both undo retries after a cross-day edit and preserved the full batch');
   return;
  }
  assert.equal((await undo(db)).body.undone,true);
  const after=await snapshot();
  assert.deepEqual(after.appointments,{});
  assert.deepEqual(after.importContacts,{});
  assert.deepEqual(after.importRecovery,before.importRecovery);
  for(const [day,lock] of Object.entries(before.bookingLocks)){
   assert.equal(after.bookingLocks[day].revision,lock.revision+1);
  }
  assert.equal(after.practiceImports[token].undoneBy,uid);
  assert.ok(Number.isSafeInteger(after.practiceImports[token].undoneAt));
  assert.equal((await undo(db)).body.undone,true);
  assert.deepEqual(await snapshot(),after);
  console.log('Smart Import undo interruption preserved both days and retry advanced each day once');
 }finally{
  if(previous===undefined)delete process.env.FUNCTIONS_EMULATOR;
  else process.env.FUNCTIONS_EMULATOR=previous;
 }
}
(async()=>{
 assert.equal(process.env.FIREBASE_AUTH_EMULATOR_HOST,'127.0.0.1:9099');
 assert.equal(process.env.FIRESTORE_EMULATOR_HOST,'127.0.0.1:8080');
 initializeApp({projectId:'demo-boustio-backend'});
 const auth=getAuth();
 const email='native-business@example.test',password='Synthetic-test-123!';
 const business=await auth.createUser({email,password});
 await auth.setCustomUserClaims(business.uid,{previewBusiness:'kody-blends'});
 const db=require('firebase-admin/firestore').getFirestore();
 await db.collection('previewBusinesses').doc('kody-blends').collection('memberships').doc(business.uid).set({uid:business.uid,business:'kody-blends',synthetic:true,active:true,role:'OWNER'});
 async function sign(action,body){
  const r=await fetch('http://127.0.0.1:9099/identitytoolkit.googleapis.com/v1/accounts:'+action+'?key=demo-key',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({...body,returnSecureToken:true})});
  assert.equal(r.status,200);return r.json();
 }
 const b=await sign('signInWithPassword',{email,password}),c=await sign('signUp',{});
 // Exercise the disabled staging policy with identities verified by the isolated Auth emulator.
 const verified=await auth.verifyIdToken(b.idToken,true);
 const customer=await auth.verifyIdToken(c.idToken,true);
 assert.equal(verified.previewBusiness,'kody-blends');
 const now=Date.now();
 const session={projectId:'boustio-staging',uid:verified.uid,business:verified.previewBusiness,verified:true,revoked:false,expiresAt:verified.exp*1000};
 const membership={projectId:'boustio-staging',uid:verified.uid,business:'kody-blends',active:true,role:'EMPLOYEE',grants:['CREATE']};
 const request={projectId:'boustio-staging',origin:'https://boustio-staging.web.app',method:'POST',contentType:'application/json',path:'/api/business-booking',body:{slug:'kody-blends',service:'haircut',staff:'staff-1',date:'2027-01-04',start:'09:00',key:'fixture-1',customer:customer.uid}};
 const policy=require('./staging-permissions.cjs'),data=require('./staging-data.cjs');
 const snapshot={projectId:'boustio-staging',businesses:[{slug:'kody-blends',synthetic:true,acceptingBookings:false}],memberships:[{business:'kody-blends',uid:verified.uid,role:'EMPLOYEE',active:true,grants:['CREATE'],synthetic:true}],customers:[{business:'kody-blends',uid:customer.uid,synthetic:true}],appointments:[]};
 assert.equal(data.validate(snapshot),true);
 assert.equal(policy.evaluate(request,session,membership,now),200);
 assert.equal(policy.evaluate(request,session,{...membership,active:false},now),403);
 assert.equal(policy.evaluate(request,session,{...membership,grants:[]},now),403);
 assert.equal(policy.disabledEntry().status,503);
 console.log('Verified emulator identities and disabled staging policy preflight passed');
 const monday=new Date();monday.setUTCDate(monday.getUTCDate()+14+(8-monday.getUTCDay())%7);
 // Separate password sessions for the isolated website-to-Android setup check.
 async function setupSession(email){
  await sign('signUp',{email,password});
  return sign('signInWithPassword',{email,password});
 }
 const setupOwner=await setupSession('setup-owner@example.test');
 const setupOther=await setupSession('setup-other@example.test');
 assert.notEqual(setupOwner.localId,setupOther.localId);
 const result=spawnSync('gradle',['--no-daemon',':app:testIsolatedDebugUnitTest','--tests','com.salonbook.pro.SharedBookingRuntimeTest','--rerun-tasks'],{stdio:'inherit',env:{...process.env,BOUSTIO_SHARED_RUNTIME:'1',BOUSTIO_SETUP_OWNER_TOKEN:setupOwner.idToken,BOUSTIO_SETUP_OTHER_TOKEN:setupOther.idToken,BOUSTIO_TEST_BUSINESS_TOKEN:b.idToken,BOUSTIO_TEST_CUSTOMER_TOKEN:c.idToken,BOUSTIO_TEST_CUSTOMER_UID:c.localId,BOUSTIO_TEST_DATE:monday.toISOString().slice(0,10)}});
 assert.equal(result.status,0);
 // Check the stored state independently of both calendar projections.
 const nativeVisits=db.collection('previewBusinesses').doc('kody-blends').collection('appointments');
 const targetDay=new Date(monday);
 targetDay.setUTCDate(targetDay.getUTCDate()+14);
 for(const [key,when,revision] of [['native-membership',targetDay,1],['native-reuse',monday,0]]){
  const visit=(await nativeVisits.doc('synthetic-'+key).get()).data();
  assert.equal(visit.synthetic,true);
  assert.equal(visit.owner,c.localId);
  assert.equal(visit.date,when.toISOString().slice(0,10));
  assert.equal(visit.start,'09:00');
  assert.equal(visit.revision,revision);
  assert.equal(visit.status,'confirmed');
 }
 // Check the emulator directly after both successful responses were discarded.
 // Count matching appointments as well as checking the expected document ID.
 const lostDay=targetDay.toISOString().slice(0,10);
 const onDay=await nativeVisits.where('date','==',lostDay).get();
 const matching=onDay.docs.filter(doc=>{
  const visit=doc.data();
  return visit.owner===c.localId&&visit.start==='14:00';
 });
 assert.equal(matching.length,1);
 assert.equal(matching[0].id,'synthetic-native-lost-response');
 const recoveredVisit=matching[0].data();
 assert.equal(recoveredVisit.synthetic,true);
 assert.equal(recoveredVisit.staffId,'kb-staff-001');
 assert.equal(recoveredVisit.serviceId,'kb-service-001');
 assert.equal(recoveredVisit.status,'cancelled');
 assert.equal(recoveredVisit.revision,1);
 console.log('Lost booking and cancellation replies verified against one stored emulator appointment');
 const atTime=(snapshot,start)=>snapshot.docs.filter(doc=>{
  const visit=doc.data();
  return visit.owner===c.localId && visit.start===start && visit.status==='confirmed';
 });
 const source=await nativeVisits.where('date','==',monday.toISOString().slice(0,10)).get();
 const movedRows=atTime(onDay,'15:00');
 const reusedRows=atTime(source,'14:00');
 assert.deepEqual(movedRows.map(doc=>doc.id),['synthetic-lost-cross-day']);
 assert.deepEqual(reusedRows.map(doc=>doc.id),['synthetic-freed-after-move']);
 assert.equal(movedRows[0].data().revision,1);
 assert.equal(reusedRows[0].data().revision,0);
 assert.equal((await nativeVisits.doc('synthetic-occupied-after-move').get()).exists,false);
 console.log('Lost cross-day reschedule verified in storage with one destination and one reused source');
 const cancelledMove=onDay.docs.filter(doc=>doc.id==='synthetic-cancel-during-move');
 assert.equal(cancelledMove.length,1);
 const last=cancelledMove[0].data();
 assert.equal(last.owner,c.localId);
 assert.equal(last.start,'11:00');
 assert.equal(last.status,'cancelled');
 assert.equal(last.revision,2);
 const reusedAfterCancel=atTime(onDay,'11:00');
 assert.deepEqual(reusedAfterCancel.map(doc=>doc.id),['synthetic-reuse-after-cancel']);
 assert.equal(reusedAfterCancel[0].data().revision,0);
 assert.equal(atTime(onDay,'10:00').length,0);
 console.log('Website cancellation during Android response loss and single replacement verified');
 const reconnectDay=new Date(monday);
 reconnectDay.setUTCDate(reconnectDay.getUTCDate()+21);
 const reconnectRows=await nativeVisits.where('date','==',reconnectDay.toISOString().slice(0,10)).get();
 // Check the whole professional's diary before filtering by customer.
 // Two different customers must not hold overlapping confirmed slots.
 function checkDiary(rows){
  const active=rows.filter(row=>row.staffId==='kb-staff-001'&&row.status!=='cancelled');
  const time=/^(?:[01]\d|2[0-3]):[0-5]\d$/;
  for(const row of active){
   assert.ok(row.status==='confirmed'&&time.test(row.start)&&time.test(row.end)&&row.start<row.end);
  }
  active.sort((a,b)=>a.start.localeCompare(b.start));
  for(let i=1;i<active.length;i++){
   assert.ok(active[i-1].end<=active[i].start,'Overlapping recovered appointments');
  }
 }
 const sample={staffId:'kb-staff-001',status:'confirmed',start:'14:00',end:'14:30',owner:'first'};
 const second={...sample,owner:'second',start:'14:15',end:'14:45'};
 assert.throws(()=>checkDiary([second,sample]),/Overlapping recovered appointments/);
 checkDiary([sample,{...second,start:'14:30'},{...second,status:'cancelled'},{...second,staffId:'other'}]);
 checkDiary(reconnectRows.docs.map(doc=>doc.data()));
 const recoveredSlots=reconnectRows.docs.filter(doc=>doc.data().owner===c.localId)
   .map(doc=>[doc.id,doc.data().start,doc.data().status,doc.data().revision])
   .sort(([a],[b])=>a.localeCompare(b));
 assert.deepEqual(recoveredSlots,[
  ['synthetic-offline-cancel','14:00','cancelled',1],
  ['synthetic-offline-create','11:00','confirmed',1],
  ['synthetic-offline-rebook','14:00','confirmed',0],
  ['synthetic-offline-reuse','09:00','confirmed',0]
 ]);
 console.log('Verified same-slot replacement and no overlapping visits across customers');
 console.log('Lost Android create receipt reconciled after website move and slot reuse');
 const switchDay=new Date(monday);
 switchDay.setUTCDate(switchDay.getUTCDate()+28);
 const sameDay=await nativeVisits.where('date','==',switchDay.toISOString().slice(0,10)).get();
 const switched=sameDay.docs.filter(doc=>doc.data().owner===c.localId);
 assert.deepEqual(switched.map(doc=>[doc.id,doc.data().status,doc.data().revision,doc.data().start]).sort(([a],[b])=>a.localeCompare(b)),
   [['synthetic-account-switch','cancelled',1,'10:00'],['synthetic-signed-out-edit','confirmed',1,'15:00']]);
 console.log('Verified website change during sign-out and only the latest Android calendar published');
 const otherSlug='test-'+require('node:crypto').createHash('sha256').update(setupOther.localId).digest('hex').slice(0,32);
 const otherStudio=db.collection('previewBusinesses').doc(otherSlug);
 assert.equal((await otherStudio.get()).data().syntheticOwner,setupOther.localId);
 assert.equal((await otherStudio.collection('appointments').limit(1).get()).empty,true);
 console.log('Verified account switch and sign-out after Android booking changes with no cross-business writes');
 // Separate synthetic employee and date; retain every existing native test.
 const employee=await auth.createUser({email:'native-employee@example.test',password});
 await auth.setCustomUserClaims(employee.uid,{previewBusiness:'kody-blends'});
 const e=await sign('signInWithPassword',{email:'native-employee@example.test',password});
 const ref=db.collection('previewBusinesses').doc('kody-blends');
 const member=ref.collection('memberships').doc(employee.uid);
 const base={uid:employee.uid,business:'kody-blends',synthetic:true,active:true,role:'EMPLOYEE'};
 function verifyNativeEmployee(mode){
  const result=spawnSync('gradle',['--no-daemon',':app:testIsolatedDebugUnitTest','--tests','com.salonbook.pro.SharedBookingRuntimeTest.employeeReadLifecycle','--rerun-tasks'],{stdio:'inherit',env:{...process.env,BOUSTIO_EMPLOYEE_RUNTIME:'1',BOUSTIO_TEST_EMPLOYEE_TOKEN:e.idToken,BOUSTIO_TEST_DATE:monday.toISOString().slice(0,10),BOUSTIO_EMPLOYEE_MODE:mode}});
  assert.equal(result.status,0);
 }

 const day=new Date(monday);day.setUTCDate(day.getUTCDate()+7);
 const date=day.toISOString().slice(0,10);
 const catalogue=(await ref.get()).data();
 const service=catalogue.services.find(s=>s.active);
 const staff=catalogue.staff.find(s=>s.active&&s.serviceIds.includes(service.id));
 const input={slug:'kody-blends',service:service.id,staff:staff.id,date,start:'09:00',key:'employee-permission-test',customer:c.localId};
 const doc=ref.collection('appointments').doc('synthetic-'+input.key);
 async function post(route,body,status){
  const response=await fetch('http://127.0.0.1:5000/api/'+route,{method:'POST',headers:{Authorization:'Bearer '+e.idToken,'Content-Type':'application/json','X-Boustio-Synthetic':'emulator-test'},body:JSON.stringify(body)});
  assert.equal(response.status,status,route);
 }
 await post('business-booking',input,403);
 assert.equal((await doc.get()).exists,false);
 await member.set({...base,grants:[]});
 await post('business-booking',input,403);
 assert.equal((await doc.get()).exists,false);
 await member.set({...base,grants:['CREATE']});
 await post('business-booking',input,201);
 const original=(await doc.get()).data();
 const move={slug:input.slug,id:doc.id,action:'reschedule',revision:0,date,start:'15:00'};
 const cancel={slug:input.slug,id:doc.id,action:'cancel',revision:0};
 await post('business-manage',move,403);
 await post('business-manage',cancel,403);
 assert.deepEqual((await doc.get()).data(),original);
 await member.set({...base,grants:['AMEND']});
 await post('business-manage',move,200);
 const moved=(await doc.get()).data();
 assert.equal(moved.start,'15:00');assert.equal(moved.revision,1);
 await member.set({...base,active:false,grants:['CANCEL']});
 await post('business-manage',{...cancel,revision:1},403);
 assert.deepEqual((await doc.get()).data(),moved);
 await member.set({...base,grants:['CANCEL']});
 await post('business-manage',{...cancel,revision:1},200);
 const final=(await doc.get()).data();
 assert.equal(final.status,'cancelled');assert.equal(final.revision,2);assert.equal(final.owner,c.localId);
 async function read(route,slug,status,token=e.idToken){
  const query=new URLSearchParams({slug,...(route==='business-calendar'?{date}:{})});
  const response=await fetch('http://127.0.0.1:5000/api/'+route+'?'+query,{headers:{Authorization:'Bearer '+token,'X-Boustio-Synthetic':'emulator-test'}});
  assert.equal(response.status,status,route);
  const body=await response.json();
  if(status!==200)assert.deepEqual(body,{error:'Unavailable'});
  return body;
 }
 await read('business-calendar','kody-blends',403);
 await read('business-customers','kody-blends',403);
 await member.set({...base,grants:['READ_CALENDAR']});
 verifyNativeEmployee('calendar');
 assert.ok((await read('business-calendar','kody-blends',200)).appointments.some(a=>a.id===doc.id));
 await read('business-customers','kody-blends',403);
 await member.set({...base,grants:['READ_CUSTOMERS']});
 verifyNativeEmployee('customers');
 await read('business-calendar','kody-blends',403);
 assert.ok((await read('business-customers','kody-blends',200)).customers.some(a=>a.id===c.localId));
 await member.set({...base,grants:['READ_CALENDAR','READ_CUSTOMERS']});
 verifyNativeEmployee('both');
 for(const route of ['business-calendar','business-customers']){
  await read(route,'demo-boustio',403);
  await read(route,'kody-blends',200,b.idToken);
  await read(route,'kody-blends',403,c.idToken);
 }
 await member.set({...base,active:false,grants:['READ_CALENDAR','READ_CUSTOMERS']});
 verifyNativeEmployee('none');
 await read('business-calendar','kody-blends',403);
 await read('business-customers','kody-blends',403);
 await member.delete();
 await read('business-calendar','kody-blends',403);
 await read('business-customers','kody-blends',403);
 console.log('Employee calendar and customer directory runtime permissions passed');
 await post('business-manage',{...cancel,revision:2},403);
 assert.deepEqual((await doc.get()).data(),final);
 console.log('Employee permission lifecycle and rejected transaction integrity passed');
 const onboard=await sign('signUp',{email:'native-onboard-owner@example.test',password});
 const ownerLogin=await sign('signInWithPassword',{email:'native-onboard-owner@example.test',password});
 async function setup(body,login=ownerLogin){
  const r=await fetch('http://127.0.0.1:5000/api/business-setup',{method:'POST',headers:{Authorization:'Bearer '+login.idToken,'Content-Type':'application/json','X-Boustio-Synthetic':'emulator-test'},body:JSON.stringify(body)});
  assert.ok([200,201].includes(r.status));return r.json();
 }
 await setup({name:'Native test salon'});
 const completed=await setup({action:'complete',service:'Haircut',duration:30,hours:['09:00','17:00']});
 assert.match(completed.setup.slug,/^test-[a-f0-9]{32}$/);
 const alternate=await setupSession('native-onboard-alternate@example.test');
 const choice=await setup({name:'Alternate practice salon',paymentPreference:'square'},alternate);
 const separate=await setup({action:'complete',service:'Styling',duration:45,hours:['09:00','17:00']},alternate);
 assert.match(separate.setup.slug,/^test-[a-f0-9]{32}$/);
 assert.notEqual(completed.setup.slug,separate.setup.slug);
 assert.equal(choice.setup.paymentPreference,'square');
 const shopBuyer=await setupSession('native-shop-buyer@example.test');
 const archived=db.collection('previewBusinesses').doc(completed.setup.slug).collection('practiceImports');
 const archiveBatch=db.batch(),approvedAt=Date.now()-1000;
 const archiveRows=Array.from({length:51},(_,i)=>archived.doc('00000000-0000-4000-8000-'+String(i).padStart(12,'0')));
 const archiveSummary={slug:completed.setup.slug,synthetic:true,customers:1,appointments:0,issues:[]};
 archiveRows.forEach((doc,i)=>archiveBatch.create(doc,{uid:ownerLogin.localId,approvedAt,summary:archiveSummary,
   result:{...archiveSummary,approved:true},...(i===0?{undoneAt:approvedAt+1,undoneBy:ownerLogin.localId}:{})}));
 const originalArchive=await archiveBatch.commit();
 const native=spawnSync('gradle',['--no-daemon',':app:testIsolatedDebugUnitTest','--tests','com.salonbook.pro.OnboardedCalendarRuntimeTest','--rerun-tasks'],{stdio:'inherit',env:{...process.env,BOUSTIO_SHOP_BUYER:shopBuyer.idToken,BOUSTIO_ONBOARD_OWNER:ownerLogin.idToken,BOUSTIO_ALTERNATE_OWNER:alternate.idToken,BOUSTIO_ALTERNATE_SLUG:separate.setup.slug,BOUSTIO_ONBOARD_CUSTOMER:c.idToken,BOUSTIO_ONBOARD_SLUG:completed.setup.slug,BOUSTIO_TEST_DATE:date}});
 assert.equal(native.status,0);
 const checkedArchive=await db.getAll(...archiveRows);
 const cleanupArchive=db.batch();
 checkedArchive.forEach((doc,i)=>{
   assert.ok(doc.updateTime.isEqual(originalArchive[i].writeTime));
   cleanupArchive.delete(doc.ref,{lastUpdateTime:doc.updateTime});
 });
 await cleanupArchive.commit();
 console.log('Verified owner payment choice recovery across Android account switches and offline reads');
 console.log('Android import history preserved 51 tied receipts across paging and lost replies');
 // Verify the Android scenario ran even if the Gradle task skipped its test.
 const manualLedger=await db.collection('previewBusinesses').doc(completed.setup.slug).collection('manualReceipts').get();
 assert.equal(manualLedger.size,1);
 const manualRow=manualLedger.docs[0];
 const currentReceipt=manualRow.data();
 assert.equal(currentReceipt.active,true);
 assert.equal(currentReceipt.version,3);
 assert.equal(currentReceipt.source,manualRow.id);
 assert.equal(currentReceipt.amount,1350);
 assert.equal(currentReceipt.method,'bank');
 assert.equal(Object.hasOwn(currentReceipt,'reason'),false);
 const ledgerAudit=await manualRow.ref.collection('audit').get();
 assert.deepEqual(ledgerAudit.docs.map(edit=>edit.id).sort(),['1','2','3']);
 for(const edit of ledgerAudit.docs){
  const entry=edit.data();
  const replacement=edit.id==='3',voided=edit.id==='2';
  assert.equal(entry.actor,ownerLogin.localId);
  assert.equal(entry.amount,replacement?1350:1250);
  assert.equal(entry.method,replacement?'bank':'cash');
  assert.equal(entry.kind,'appointment');
  assert.equal(entry.source,manualRow.id);
  assert.equal(entry.version,Number(edit.id));
  assert.equal(entry.action,voided?'void':'record');
  assert.equal(entry.active,!voided);
  if(voided)assert.equal(entry.reason,'wrong_amount');
  else assert.equal(Object.hasOwn(entry,'reason'),false);
  if(replacement){
   const {actor,action,...receipt}=entry;
   assert.deepEqual(receipt,currentReceipt);
  }
 }
 console.log('Verified manual receipt replacement against three audit records after stale retries');
 const imported=db.collection('previewBusinesses').doc(separate.setup.slug);
 const approved=await imported.collection('practiceImports').where('kind','==','diary').get();
 assert.equal(approved.size,3);
 assert.equal((await imported.collection('practiceImports').get()).size,3);
 const pointers=await imported.collection('importRecovery').get();
 assert.equal(pointers.size,2);
 assert.deepEqual(approved.docs.map(doc=>doc.data().result.appointments).sort(),[0,1,1]);
 const visits=approved.docs.filter(doc=>doc.data().result.appointments===1).sort((a,b)=>a.data().approvedAt-b.data().approvedAt);
 assert.equal(visits[0].data().digest,visits[1].data().digest);
 assert.ok(visits[0].data().undoneAt<visits[1].data().approvedAt);
 for(const session of approved.docs){
  const receipt=session.data();
  const latest=receipt.result.appointments===1?visits[1].id:session.id;
  assert.equal(pointers.docs.find(doc=>doc.id===receipt.digest)?.data().session,latest);
  assert.equal(receipt.uid,alternate.localId);
  assert.equal(receipt.result.approved,true);
  assert.equal(receipt.result.customers,1);
  if(receipt.result.appointments===0)assert.deepEqual(receipt.result.skipped,[3]);
  assert.equal(receipt.undoneBy,alternate.localId);
  assert.ok(Number.isSafeInteger(receipt.undoneAt)&&receipt.undoneAt>=receipt.approvedAt);
 }
 for(const collection of ['appointments','importContacts']){
  assert.equal((await imported.collection(collection).limit(1).get()).empty,true);
 }
 console.log('Verified isolated website import, Android calendar recovery and guarded undo');
 console.log('Verified lost replies and retained the replacement diary after stale approval and undo retries');
 console.log('Verified Android staged contact recovery, duplicate skip and undo');
 await verifyInterruptedUndo(db,'retry');
 await verifyInterruptedUndo(db,'move');
 await verifyInterruptedUndo(db,'shared');
 const orders=await imported.collection('practiceOrders').get();
 assert.equal(orders.size,2);
 const cancelled=orders.docs.find(doc=>doc.data().status==='cancelled');
 const fulfilled=orders.docs.find(doc=>doc.data().status==='fulfilled');
 assert.ok(cancelled&&fulfilled);
 const order=cancelled.data();
 assert.equal(order.customer,shopBuyer.localId);
 assert.equal(order.total,1950);
 assert.equal(order.status,'cancelled');
 const inventory=(await imported.collection('privatePreview').doc('shop').get()).data();
 assert.equal(inventory.revision,9);
 assert.equal(inventory.products.length,1);
 assert.equal(inventory.products[0].id,'care');
 assert.equal(inventory.products[0].stock,3);
 const movementLog=await imported.collection('privatePreview').doc('shop').collection('stockMovements').get();
 const changesForOrder=movementLog.docs.map(doc=>doc.data()).filter(row=>row.orderId===cancelled.id)
   .sort((a,b)=>a.revision-b.revision);
 assert.deepEqual(changesForOrder.map(row=>[row.revision,row.reason]),[[3,'Reserved'],[4,'Restocked']]);
 assert.deepEqual(changesForOrder.map(row=>row.changes.map(c=>[c.id,c.before,c.after,c.quantity])),
   [[['care',4,2,2]],[['care',2,4,2]]]);
 assert.equal(changesForOrder[1].actor,alternate.localId);
 console.log('Verified Android stock after website sale price, reservation, retry and cancellation');
 console.log('Verified exactly one restock after lost cancellation reply, replay and conflicting fulfilment');
 assert.equal(fulfilled.data().customer,shopBuyer.localId);
 assert.equal(fulfilled.data().total,1950);
 const saleEvents=movementLog.docs.map(doc=>doc.data()).filter(row=>row.orderId===fulfilled.id)
   .sort((a,b)=>a.revision-b.revision);
 assert.deepEqual(saleEvents.map(row=>[row.revision,row.reason]),[[5,'Reserved'],[8,'Fulfilled'],[9,'Return received']]);
 assert.deepEqual(saleEvents.map(row=>row.changes.map(c=>[c.id,c.before,c.after,c.quantity])),
   [[['care',4,2,2]],[['care',2,2,2]],[['care',2,3,1]]]);
 assert.equal(saleEvents[1].actor,alternate.localId);
 assert.equal(saleEvents[2].actor,alternate.localId);
 const handoff=fulfilled.data();
 assert.equal(handoff.method,'collection');
 assert.ok(handoff.createdAt<=handoff.preparingAt&&handoff.preparingAt<=handoff.readyAt&&
   handoff.readyAt<=handoff.resolvedAt);
 const stageLog=await fulfilled.ref.collection('fulfilmentEvents').get();
 assert.deepEqual(stageLog.docs.map(doc=>doc.id).sort(),['preparing','ready']);
 for(const stage of stageLog.docs){
  assert.deepEqual(stage.data(),{actor:alternate.localId,at:handoff[stage.id+'At']});
 }
 assert.equal(saleEvents[1].at,handoff.resolvedAt);
 console.log('Verified Shop preparation and collection recovery with one event per stage');
 const returned=fulfilled.data().returnCase;
 assert.equal(returned.status,'approved');
 assert.equal(returned.kind,'return');
 assert.deepEqual(returned.quantities,[1]);
 assert.equal(returned.amount,975);
 assert.equal(returned.reason,'Changed mind');
 assert.ok(returned.requestedAt<=returned.reviewedAt&&returned.reviewedAt<=returned.restockedAt);
 assert.equal(Object.hasOwn(returned,'queuedAt'),false);
 const returnLog=await fulfilled.ref.collection('returnEvents').get();
 const eventsById=new Map(returnLog.docs.map(doc=>[doc.id,doc.data()]));
 assert.deepEqual([...eventsById.keys()].sort(),['decision','request','restockReturn']);
 const requested=eventsById.get('request');
 assert.equal(requested.actor,shopBuyer.localId);
 assert.equal(requested.at,returned.requestedAt);
 assert.deepEqual(requested.quantities,[1]);
 assert.equal(requested.amount,975);
 assert.deepEqual(eventsById.get('decision'),{actor:alternate.localId,at:returned.reviewedAt,
   kind:'return',status:'approved'});
 assert.deepEqual(eventsById.get('restockReturn'),{actor:alternate.localId,at:returned.restockedAt,
   action:'restockReturn',amount:975});
 console.log('Verified one partial Shop return after lost replies with no refund queued');
 const saleKey=require('node:crypto').createHash('sha256').update(separate.setup.slug+':order:'+fulfilled.id).digest('hex');
 const cancelledKey=require('node:crypto').createHash('sha256').update(separate.setup.slug+':order:'+cancelled.id).digest('hex');
 assert.notEqual(cancelledKey,saleKey);
 const cancelledReceipt=imported.collection('manualReceipts').doc(cancelledKey);
 assert.equal((await cancelledReceipt.get()).exists,false);
 assert.equal((await cancelledReceipt.collection('audit').limit(1).get()).empty,true);
 assert.equal((await imported.collection('practiceSettlements').doc(cancelledKey).get()).exists,false);
 console.log('Verified no receipt, audit entry or settlement for the cancelled Shop order');
 const shopLedger=await imported.collection('manualReceipts').get();
 assert.equal(shopLedger.size,1);
 const saleReceipt=shopLedger.docs[0];
 assert.equal(saleReceipt.id,saleKey);
 const saleAudit=await saleReceipt.ref.collection('audit').get();
 assert.deepEqual(saleAudit.docs.map(doc=>doc.id).sort(),['1','2','3']);
 const saleRow=saleReceipt.data();
 assert.deepEqual([saleRow.source,saleRow.kind,saleRow.amount,saleRow.method,saleRow.active,saleRow.version],
   [saleKey,'shop',1950,'bank',true,3]);
 assert.equal(Object.hasOwn(saleRow,'reason'),false);
 const shopVersions=new Map(saleAudit.docs.map(doc=>[doc.id,doc.data()]));
 const cashEntry=shopVersions.get('1'),voidEntry=shopVersions.get('2');
 assert.deepEqual(cashEntry,{...saleRow,actor:alternate.localId,action:'record',method:'cash',version:1,at:cashEntry.at});
 assert.deepEqual(voidEntry,{...cashEntry,action:'void',active:false,reason:'wrong_method',version:2,at:voidEntry.at});
 assert.deepEqual(shopVersions.get('3'),{...saleRow,actor:alternate.localId,action:'record'});
 assert.ok(cashEntry.at<=voidEntry.at&&voidEntry.at<=saleRow.at);
 assert.equal((await imported.collection('practiceSettlements').doc(saleKey).get()).exists,false);
 console.log('Verified Shop receipt correction after partial return with three audit entries and no provider settlement');
 const policyRef=imported.collection('practiceSettings').doc('deposit');
 const savedPolicy=(await policyRef.get()).data();
 assert.equal(savedPolicy.version,2);
 assert.equal(savedPolicy.percent,35);
 assert.deepEqual(savedPolicy.rules,[
  {scope:'new',mode:'percent',value:50},
  {scope:'returning',mode:'percent',value:0},
  {scope:'service:initial-service',mode:'fixed',value:700}
 ]);
 const changes=await policyRef.collection('audit').get();
 assert.equal(changes.size,2);
 for(const record of changes.docs){
  const revision=record.data();
  assert.equal(revision.actor,alternate.localId);
  assert.equal(record.id,String(revision.version));
  assert.deepEqual(revision.rules,savedPolicy.rules.slice(0,revision.version+1));
 }
 console.log('Verified isolated Android deposit policy recovery, owner separation and audit history');
 const expenses=await imported.collection('practiceExpenses').get();
 assert.equal(expenses.size,1);
 const cost=expenses.docs[0].data();
 assert.equal(cost.actor,alternate.localId);
 assert.equal(cost.day,date);
 assert.equal(cost.category,'Rent');
 assert.equal(cost.amount,1200);
 assert.equal(cost.input,200);
 assert.equal(cost.voided,true);
 assert.equal(cost.reason,'incorrect');
 assert.equal(cost.voidedBy,alternate.localId);
 assert.ok(Number.isSafeInteger(cost.voidedAt)&&cost.voidedAt>=cost.createdAt);
 console.log('Verified Android expense comparisons, retry isolation and retained void evidence');
 const reviewBusiness=db.collection('previewBusinesses').doc(completed.setup.slug);
 const visitsAfterReview=await reviewBusiness.collection('appointments').get();
 assert.equal(visitsAfterReview.size,1);
 assert.equal(visitsAfterReview.docs[0].data().status,'cancelled');
 const onboardedVisit=visitsAfterReview.docs[0];
 assert.equal(onboardedVisit.id,'synthetic-native-onboard');
 assert.equal(onboardedVisit.data().owner,c.localId);
 assert.equal(onboardedVisit.data().date,date);
 assert.equal(onboardedVisit.data().start,'10:00');
 assert.equal(onboardedVisit.data().end,'10:30');
 assert.equal(onboardedVisit.data().revision,2);
 const dayGuard=await reviewBusiness.collection('bookingLocks').doc('initial-staff_'+date).get();
 assert.equal(dayGuard.data().revision,3);
 console.log('Onboarded calendar recovered lost create, reschedule and cancellation replies with three day changes');
 for(const business of [reviewBusiness,imported]){
  for(const kind of ['practiceBookingReviews','practiceSettlements']){
   assert.equal((await business.collection(kind).limit(1).get()).empty,true);
  }
 }
 console.log('Verified reconciliation reads left synthetic appointments and payment review collections unchanged');
 const restoredCatalogue=(await reviewBusiness.get()).data();
 assert.deepEqual(restoredCatalogue.services.map(s=>s.name),['Haircut']);
 assert.deepEqual(restoredCatalogue.staff.map(s=>s.id),['initial-staff']);
 const batches=await reviewBusiness.collection('practiceImports').where('kind','==','catalogue').get();
 assert.equal(batches.size,1);
 const batch=batches.docs[0].data();
 assert.equal(batch.undoneBy,ownerLogin.localId);
 assert.ok(batch.undoneAt>=batch.approvedAt);
 const keptPolicy=reviewBusiness.collection('practiceSettings').doc('deposit');
 assert.deepEqual((await keptPolicy.get()).data(),{version:2,percent:25,rules:[]});
 const savedOverride=(await keptPolicy.collection('audit').doc('1').get()).data();
 assert.equal(savedOverride.actor,ownerLogin.localId);
 assert.deepEqual(savedOverride.rules,[{scope:'service:'+batch.manifest.services[0].id,mode:'fixed',value:800}]);
 console.log('Verified Smart Import undo preserves the deposit override until explicitly cleared');
})().catch(e=>{console.error(e.message);process.exitCode=1;});
