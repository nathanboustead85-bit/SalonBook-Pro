const {test}=require('node:test'),a=require('node:assert/strict'),{initializeApp,deleteApp}=require('firebase-admin/app'),{getFirestore}=require('firebase-admin/firestore'),{createHash}=require('node:crypto'),fs=require('node:fs'),Module=require('node:module');
test('real emulator transaction concurrency and replay',async()=>{
 a.equal(process.env.GCLOUD_PROJECT,'demo-boustio-sdk');a.equal(process.env.FIRESTORE_EMULATOR_HOST,'127.0.0.1:8080');
 const app=initializeApp({projectId:'demo-boustio-sdk'},'booking-test');
 try{
 const db=getFirestore(app),uid='E5sYhpGqSbbUERwRm72GGP8LA0o2',slug='test-'+createHash('sha256').update(uid).digest('hex').slice(0,32);
 const claims={uid,sub:uid,aud:'boustio-staging',iss:'https://securetoken.google.com/boustio-staging',exp:200,iat:50,email_verified:true,firebase:{sign_in_provider:'password'}};
 const auth={app:{options:{projectId:'boustio-staging'}},verifyIdToken:async(t,revoke)=>{a.equal(revoke,true);return claims;}};
 // Test-only facade retains real Firestore transactions; production factory rejects demo project.
 const production=require('./synthetic-booking.cjs').createSyntheticBooking;
 a.throws(()=>production({db,auth,clock:()=>100,environment:process.env}));
 const facade={projectId:'boustio-staging',collection:db.collection.bind(db),runTransaction:db.runTransaction.bind(db)};
 const book=production({db:facade,auth,clock:()=>100,environment:{GCLOUD_PROJECT:'boustio-staging'}});
 await db.collection('syntheticBusinessSetup').doc(uid).set({details:{synthetic:true}});
 const ref=db.collection('previewBusinesses').doc(slug);
 await ref.set({syntheticOwner:uid,syntheticBookingTest:true,business:{slug,acceptingBookings:false},services:[{id:'s',name:'Haircut',durationMinutes:30}],staff:[{id:'t',name:'Test staff'}],syntheticTestSlots:[{date:'2027-01-01',start:'10:00',staffId:'t',serviceId:'s'}]});
 const request=id=>({method:'POST',url:'/api/synthetic-booking',origin:'https://boustio-staging.web.app',authorization:'Bearer abc.def.ghi',body:{date:'2027-01-01',start:'10:00',serviceId:'s',staffId:'t',requestId:id}});
 const results=await Promise.all([book(request('a')),book(request('b'))]);
 a.deepEqual(results.map(r=>r.status).sort(),[200,409]);
 const winner=results[0].status===200?'a':'b';
 a.deepEqual(await book(request(winner)),results.find(r=>r.status===200));
 a.equal((await ref.collection('appointments').get()).size,1);
 a.equal((await ref.collection('bookingRequests').get()).size,1);
 a.equal((await ref.collection('bookingLocks').get()).size,6);
 }finally{await deleteApp(app);}
});
