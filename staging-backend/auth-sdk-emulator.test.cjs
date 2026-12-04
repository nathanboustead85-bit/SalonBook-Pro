const {test}=require('node:test'),a=require('node:assert/strict'),{initializeApp,deleteApp}=require('firebase-admin/app'),{getAuth}=require('firebase-admin/auth'),{getFirestore}=require('firebase-admin/firestore'),{createHash}=require('node:crypto');
const {verifySession}=require('./staging-auth-adapter.cjs');
const {createInternalCalendar}=require('./internal-calendar.cjs');
test('real emulator identity and owner-scoped calendar transaction',async()=>{
 a.equal(process.env.FIREBASE_AUTH_EMULATOR_HOST,'127.0.0.1:9099');a.equal(process.env.FIRESTORE_EMULATOR_HOST,'127.0.0.1:8080');a.equal(process.env.GCLOUD_PROJECT,'demo-boustio-sdk');
 const app=initializeApp({projectId:'demo-boustio-sdk'},'auth-integration');
 try{
 const auth=getAuth(app),db=getFirestore(app),email='calendar-owner@example.test',password='SyntheticOnly123!';
 const user=await auth.createUser({email,password,emailVerified:true});
 const r=await fetch('http://127.0.0.1:9099/identitytoolkit.googleapis.com/v1/accounts:signInWithPassword?key=demo-key',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({email,password,returnSecureToken:true})});
 a.equal(r.status,200);const {idToken}=await r.json();const claims=await auth.verifyIdToken(idToken,true);a.equal(claims.uid,user.uid);a.equal(claims.email_verified,true);
 a.equal(await verifySession('Bearer '+idToken,auth,Date.now()/1000),null);
 a.throws(()=>createInternalCalendar({app,auth,db,clock:()=>Date.now()/1000}));
 // Isolated emulator-only transaction, using verified UID, never client-supplied identity.
 const slug='test-'+createHash('sha256').update(claims.uid).digest('hex').slice(0,32);
 const ref=db.collection('previewBusinesses').doc(slug);
 await ref.set({syntheticOwner:claims.uid,business:{slug,acceptingBookings:false}});
 await ref.collection('appointments').doc('fixture').set({synthetic:true,status:'confirmed'});
 const read=async token=>{const c=await auth.verifyIdToken(token,true);return db.runTransaction(async tx=>{const s='test-'+createHash('sha256').update(c.uid).digest('hex').slice(0,32);const b=db.collection('previewBusinesses').doc(s);const d=(await tx.get(b)).data();if(d?.syntheticOwner!==c.uid||d.business?.acceptingBookings!==false)return null;const rows=await tx.get(b.collection('appointments').limit(501));a(rows.size<=500);return rows.docs.map(x=>{a.equal(x.data().synthetic,true);return x.id;});},{readOnly:true});};
 a.deepEqual(await read(idToken),['fixture']);
 await ref.update({syntheticOwner:'foreign'});a.equal(await read(idToken),null);
 await auth.updateUser(user.uid,{disabled:true});await a.rejects(()=>read(idToken));
 }finally{await deleteApp(app);}
});
