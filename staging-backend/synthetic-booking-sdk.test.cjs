const {test}=require('node:test'),a=require('node:assert/strict'),{initializeApp,deleteApp}=require('firebase-admin/app'),{getFirestore}=require('firebase-admin/firestore'),{createHash}=require('node:crypto'),fs=require('node:fs'),Module=require('node:module');
test('real emulator transaction concurrency and replay',async()=>{
 a.equal(process.env.GCLOUD_PROJECT,'demo-boustio-sdk');a.equal(process.env.FIRESTORE_EMULATOR_HOST,'127.0.0.1:8080');
 const app=initializeApp({projectId:'demo-boustio-sdk'},'booking-test');
 try{
 const db=getFirestore(app,'boustio-synthetic'),uid='E5sYhpGqSbbUERwRm72GGP8LA0o2',slug='test-'+createHash('sha256').update(uid).digest('hex').slice(0,32);
 const claims={uid,sub:uid,aud:'boustio-staging',iss:'https://securetoken.google.com/boustio-staging',exp:200,iat:50,email_verified:true,firebase:{sign_in_provider:'password'}};
 const auth={app:{options:{projectId:'boustio-staging'}},verifyIdToken:async(t,revoke)=>{a.equal(revoke,true);return claims;}};
 // Test-only facade retains real Firestore transactions; production factory rejects demo project.
 const production=require('./synthetic-booking.cjs').createSyntheticBooking;
 a.throws(()=>production({db,auth,clock:()=>100,environment:process.env}));
 const facade={databaseId:db.databaseId,projectId:'boustio-staging',collection:db.collection.bind(db),runTransaction:db.runTransaction.bind(db)};
 const book=production({db:facade,auth,clock:()=>100,environment:{GCLOUD_PROJECT:'boustio-staging'}});
 await db.collection('syntheticBusinessSetup').doc(uid).set({details:{synthetic:true}});
 const ref=db.collection('previewBusinesses').doc(slug);
 await ref.set({syntheticOwner:uid,syntheticBookingTest:true,business:{slug,acceptingBookings:false},services:[{id:'s',name:'Haircut',durationMinutes:30}],staff:[{id:'t',name:'Test staff'}],syntheticTestSlots:[{date:'2027-01-01',start:'10:00',staffId:'t',serviceId:'s'}]});
 const request=id=>({method:'POST',url:'/api/synthetic-booking',origin:'https://boustio-staging.web.app',authorization:'Bearer abc.def.ghi',body:{date:'2027-01-01',start:'10:00',serviceId:'s',staffId:'t',requestId:id}});
 // A listed slot cannot authorise a visit crossing the missing London hour.
 const spring=request('spring');
 Object.assign(spring.body,{date:'2027-03-28',start:'00:45'});
 const initialSlots=(await ref.get()).data().syntheticTestSlots;
 await ref.update({syntheticTestSlots:[...initialSlots,{date:'2027-03-28',start:'00:45',staffId:'t',serviceId:'s'}]});
 a.deepEqual(await book(spring),{status:400});
 for(const name of ['appointments','bookingRequests','bookingLocks']){
  a.equal((await ref.collection(name).limit(1).get()).empty,true);
 }
 const {createSubmission}=require('../website/book/staging-submission.js');
 const submit=id=>createSubmission({approved:true,origin:'https://boustio-staging.web.app',makeId:()=>id,fetcher:async(url,options)=>{
 const result=await book({method:options.method,url,origin:'https://boustio-staging.web.app',authorization:options.headers.Authorization,body:JSON.parse(options.body)});
 return {ok:result.status===200,json:async()=>result.body};
 }});
 const {createBookingComposition}=require('./booking-composition.cjs');
 const {createVerifier}=require('./booking-verifier.cjs');
 const verify=createVerifier({auth,clock:()=>100});
 const endpoint='https://europe-west2-boustio-staging.cloudfunctions.net/stagingBookingVerifier';
 const handler=createBookingComposition({approved:true,endpoint,loadWriter:()=>({db:facade,clock:()=>100,environment:{GCLOUD_PROJECT:'boustio-staging'}}),getServiceToken:async audience=>{a.equal(audience,endpoint);return 'service.test.token';},fetcher:async(url,options)=>{
 a.equal(url,endpoint);a.equal(options.headers.Authorization,'Bearer service.test.token');
 const session=await verify(JSON.parse(options.body).authorization);
 return new Response(JSON.stringify(session),{status:session?200:401,headers:{'content-type':'application/json'}});
 }});
 let lost=true,generated=0;
 const integratedSubmit=createSubmission({approved:true,origin:'https://boustio-staging.web.app',makeId:()=>{generated++;return 'integrated';},fetcher:async(url,options)=>{
 let status,body;
 await handler({method:options.method,originalUrl:url,headers:{origin:'https://boustio-staging.web.app',authorization:options.headers.Authorization,'content-type':options.headers['Content-Type']},rawBody:Buffer.from(options.body),body:JSON.parse(options.body)},{set(){},status(code){status=code;return this;},json(value){body=value;return this;}});
 a.equal(status,200);
 if(lost){lost=false;throw Error('Simulated lost response');}
 return {ok:status===200,json:async()=>body};
 }});
 const {bindForm}=require('../website/book/staging-form.js');
 const elements={booking:{addEventListener(_name,fn){this.submit=fn;}},status:{},submit:{},service:{value:'s'},staff:{value:'t'},date:{value:'2027-01-01'},start:{value:'11:00'}};
 await ref.update({syntheticTestSlots:[{date:'2027-01-01',start:'10:00',staffId:'t',serviceId:'s'},{date:'2027-01-01',start:'11:00',staffId:'t',serviceId:'s'}]});
 bindForm({document:{getElementById:id=>elements[id]},approved:true,identity:{currentUser:{uid,emailVerified:true,getIdToken:async refresh=>{a.equal(refresh,true);return 'abc.def.ghi';}}},submit:integratedSubmit});
 await elements.booking.submit({preventDefault(){}});
 a.match(elements.status.textContent,/Retry the same selection/);
 a.equal((await ref.collection('appointments').get()).size,1);
 await elements.booking.submit({preventDefault(){}});
 a.match(elements.status.textContent,/Test booking confirmed/);
 a.equal(generated,1);a.equal(elements.submit.disabled,true);
 a.equal((await ref.collection('appointments').get()).size,1);
 const integratedId=createHash('sha256').update(uid+':integrated').digest('hex');
 a.ok(elements.status.textContent.includes(integratedId));
 const selection=request('a').body;
 const browserResults=await Promise.allSettled([submit('a')(selection,'abc.def.ghi'),submit('b')(selection,'abc.def.ghi')]);
 a.equal(browserResults.filter(r=>r.status==='fulfilled').length,1);
 const results=await Promise.all([book(request('a')),book(request('b'))]);
 a.deepEqual(results.map(r=>r.status).sort(),[200,409]);
 const winner=results[0].status===200?'a':'b';
 a.deepEqual(await book(request(winner)),results.find(r=>r.status===200));
 a.equal((await ref.collection('appointments').get()).size,2);
 a.equal((await ref.collection('bookingRequests').get()).size,2);
 a.equal((await ref.collection('bookingLocks').get()).size,12);
 // Read-only integrity audit in the isolated emulator, not in the restricted writer.
 const appointments=(await ref.collection('appointments').get()).docs;
 const receipts=(await ref.collection('bookingRequests').get()).docs;
 const locks=(await ref.collection('bookingLocks').get()).docs;
 const {verifyAppointmentInventory}=require('./appointment-integrity.cjs');
 const rows=docs=>docs.map(doc=>({...doc.data(),id:doc.id}));
 const inventory={appointments:rows(appointments),receipts:rows(receipts),locks:rows(locks)};
 a.deepEqual(verifyAppointmentInventory(inventory),{appointments:2,receipts:2,locks:12});
 // Simulate a missing lock in the audit input only; never mutate the database.
 a.throws(()=>verifyAppointmentInventory({...inventory,locks:inventory.locks.slice(1)}),/Inventory count mismatch/);
 a.equal((await ref.collection('bookingLocks').get()).size,12);
 // Reusing a confirmed request ID with a different selection must not create or alter records.
 const beforeReplay=JSON.stringify(inventory);
 // The calendar resolves names from the current catalogue, including on retry.
 await ref.update({staff:[{id:'t',name:' '}]});
 a.deepEqual(await book(request(winner)),{status:503});
 await ref.update({staff:[{id:'t',name:'Test staff'}]});
 a.deepEqual(await book(request(winner)),results.find(r=>r.status===200));
 const changed=await book({...request(winner),body:{...request(winner).body,start:'11:00'}});
 a.equal(changed.status,409);
 const afterReplay={appointments:rows((await ref.collection('appointments').get()).docs),receipts:rows((await ref.collection('bookingRequests').get()).docs),locks:rows((await ref.collection('bookingLocks').get()).docs)};
 a.equal(JSON.stringify(afterReplay),beforeReplay,'Conflicting replay changed persisted inventory');
 const expected=new Map();
 const digest=value=>createHash('sha256').update(value).digest('hex');
 const minute=value=>Number(value.slice(0,2))*60+Number(value.slice(3));
 for(const doc of appointments){
  const row=doc.data();
  a.equal(row.synthetic,true);a.equal(row.status,'confirmed');
  const start=minute(row.start),end=minute(row.end);
  a.ok(Number.isInteger(start)&&Number.isInteger(end)&&start>=0&&end<1440&&start<end&&start%5===0&&end%5===0);
  const receipt=receipts.find(r=>r.id===doc.id);
  a.ok(receipt);a.equal(receipt.data().synthetic,true);a.equal(receipt.data().durationMinutes,30);
  a.equal(receipt.data().fingerprint,digest(JSON.stringify([row.date,row.start,row.serviceId,row.staffId])));
  for(let t=start;t<end;t+=5){
   const key=digest(row.date+':'+row.staffId+':'+t);
   a.equal(expected.has(key),false,'Overlapping appointments');
   expected.set(key,doc.id);
  }
 }
 a.equal(receipts.length,appointments.length,'Orphaned receipt');
 a.equal(locks.length,expected.size,'Missing or extra lock');
 for(const lock of locks){
  a.ok(expected.has(lock.id),'Orphaned lock');
  a.equal(lock.data().synthetic,true);
  a.equal(lock.data().appointmentId,expected.get(lock.id),'Incorrect lock owner');
 }

 const {createStore}=require('./staging-firestore-adapter.cjs');
 const store=createStore(facade,auth.app);
 await ref.update({staff:[{id:'t',name:'Another stylist'},{id:'t',name:'Test staff'}]});
 await a.rejects(store.readOwnerSnapshot(uid,slug,501),/Ambiguous catalogue ID/);
 a.deepEqual(await book(request(winner)),{status:503});
 await ref.update({staff:[{id:'t',name:'Test staff'}]});
 a.deepEqual(await book(request(winner)),results.find(r=>r.status===200));
 const snapshot=await store.readOwnerSnapshot(uid,slug,501);
 a.equal(snapshot.rows.length,2);
 const {projectCalendar}=require('./staging-calendar-contract.cjs');
 const calendar=projectCalendar({projectId:'boustio-staging',origin:'https://boustio-staging.web.app',method:'GET',path:'/api/business-setup?calendar=1'},{projectId:'boustio-staging',uid,verified:true,revoked:false,expiresAt:200,provider:'password',emailVerified:true},100,snapshot.setup,snapshot.catalogue,snapshot.rows);
 a.equal(calendar.status,200);
 a.ok(calendar.body.appointments.some(x=>x.id===browserResults.find(r=>r.status==='fulfilled').value&&x.service==='Haircut'));
 a.ok(calendar.body.appointments.some(x=>x.id===integratedId&&x.service==='Haircut'));
 a.deepEqual(calendar.body.appointments.find(x=>x.id===integratedId),{
  id:integratedId,date:'2027-01-01',start:'11:00',end:'11:30',service:'Haircut',
  staff:'Test staff',status:'confirmed',revision:1
 });
 if(process.env.BOUSTIO_BOOKING_DELIVERY_FIXTURE)fs.writeFileSync(process.env.BOUSTIO_BOOKING_DELIVERY_FIXTURE,JSON.stringify({calendar:calendar.body,confirmedId:integratedId}));
 }finally{await deleteApp(app);}
});
