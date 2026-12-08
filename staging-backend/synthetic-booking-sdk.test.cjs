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
 const {createSubmission}=require('../website/book/staging-submission.js');
 const submit=id=>createSubmission({approved:true,origin:'https://boustio-staging.web.app',makeId:()=>id,fetcher:async(url,options)=>{
 const result=await book({method:options.method,url,origin:'https://boustio-staging.web.app',authorization:options.headers.Authorization,body:JSON.parse(options.body)});
 return {ok:result.status===200,json:async()=>result.body};
 }});
 const selection=request('a').body;
 const browserResults=await Promise.allSettled([submit('a')(selection,'abc.def.ghi'),submit('b')(selection,'abc.def.ghi')]);
 a.equal(browserResults.filter(r=>r.status==='fulfilled').length,1);
 const results=await Promise.all([book(request('a')),book(request('b'))]);
 a.deepEqual(results.map(r=>r.status).sort(),[200,409]);
 const winner=results[0].status===200?'a':'b';
 a.deepEqual(await book(request(winner)),results.find(r=>r.status===200));
 a.equal((await ref.collection('appointments').get()).size,1);
 a.equal((await ref.collection('bookingRequests').get()).size,1);
 a.equal((await ref.collection('bookingLocks').get()).size,6);
 const {createStore}=require('./staging-firestore-adapter.cjs');
 const snapshot=await createStore(facade,auth.app).readOwnerSnapshot(uid,slug,501);
 a.equal(snapshot.rows.length,1);
 const {projectCalendar}=require('./staging-calendar-contract.cjs');
 const calendar=projectCalendar({projectId:'boustio-staging',origin:'https://boustio-staging.web.app',method:'GET',path:'/api/business-setup?calendar=1'},{projectId:'boustio-staging',uid,verified:true,revoked:false,expiresAt:200,provider:'password',emailVerified:true},100,snapshot.setup,snapshot.catalogue,snapshot.rows);
 a.equal(calendar.status,200);
 a.equal(calendar.body.appointments[0].id,browserResults.find(r=>r.status==='fulfilled').value);
 a.equal(calendar.body.appointments[0].service,'Haircut');
 }finally{await deleteApp(app);}
});
