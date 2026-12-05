const {test}=require('node:test'),a=require('node:assert/strict'),http=require('node:http');
const {initializeApp,deleteApp}=require('firebase-admin/app');
const {getAuth}=require('firebase-admin/auth');
const {getFirestore,FieldValue}=require('firebase-admin/firestore');
const {listenBridge}=require('../backend/isolated-http-bridge.cjs');
const {spawn}=require('node:child_process');
test('real Android token reads owner booking calendar',{timeout:600000},async()=>{
 a.equal(process.env.GCLOUD_PROJECT,'demo-boustio');
 for(const k of ['FIREBASE_AUTH_EMULATOR_HOST','FIRESTORE_EMULATOR_HOST'])a.match(process.env[k],/^127\.0\.0\.1:\d+$/);
 const app=initializeApp({projectId:'demo-boustio'},'android-calendar'),auth=getAuth(app),db=getFirestore(app);
 let server,bridge,reads=0,denials=0;
 try{
 const email='android-calendar-owner@example.test',password='SyntheticTest123!';
 const owner=await auth.createUser({email,password,emailVerified:true});
 await auth.createUser({email:'android-calendar-foreign@example.test',password,emailVerified:true});
 const b=owner.uid,root=db.collection('businesses').doc(b);
 const date=new Date(Date.now()+3*86400000).toISOString().slice(0,10),day=['sunday','monday','tuesday','wednesday','thursday','friday','saturday'][new Date(date+'T12:00:00Z').getUTCDay()];
 await root.collection('catalogue').doc('current').set({schemaVersion:1,business:{ownerUid:b,published:true,acceptingBookings:true},services:[{id:'cut',name:'Cut',active:true,durationMinutes:30,price:20}],staff:[{id:'staff',name:'Staff',active:true,serviceIds:['cut'],weeklySchedule:{[day]:{open:'09:00',close:'17:00'}}}]});
 const login=await fetch('http://'+process.env.FIREBASE_AUTH_EMULATOR_HOST+'/identitytoolkit.googleapis.com/v1/accounts:signInWithPassword?key=fake-api-key',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({email,password,returnSecureToken:true})});a.ok(login.ok);
 bridge=await listenBridge({db,auth,serverTimestamp:FieldValue.serverTimestamp});
 const booked=await fetch('http://127.0.0.1:'+bridge.address().port+'/booking',{method:'POST',headers:{'Content-Type':'application/json',Authorization:'Bearer '+(await login.json()).idToken},body:JSON.stringify({businessId:b,actorId:b,action:'create',appointmentId:'android-auth-fixture',requestId:'seed',expectedRevision:0,serviceId:'cut',staffId:'staff',date,startTime:'09:00'})});a.equal(booked.status,200);
 const time=m=>String(Math.floor(m/60)).padStart(2,'0')+':'+String(m%60).padStart(2,'0');
 server=http.createServer(async(req,res)=>{
 const reply=(status,body)=>{res.writeHead(status,{'Content-Type':'application/json','Cache-Control':'no-store'});res.end(JSON.stringify(body));};
 if(req.method!=='GET'||req.url!=='/calendar')return reply(404,{});
 let claims;try{claims=await auth.verifyIdToken((req.headers.authorization||'').replace(/^Bearer /,''),true);}catch{denials++;return reply(401,{});}
 if(claims.uid!==b||claims.email_verified!==true){denials++;return reply(403,{});}
 try{
 const rows=await db.runTransaction(async tx=>{const cat=(await tx.get(root.collection('catalogue').doc('current'))).data();a.equal(cat.business.ownerUid,claims.uid);const snap=await tx.get(root.collection('appointments').limit(501));a(snap.size<=500);return snap.docs.map(doc=>{const d=doc.data();a.equal(d.businessId,b);return {id:doc.id,date:d.date,start:time(d.startMinute),end:time(d.endMinute),service:'Cut',staff:'Staff',status:d.status,revision:d.revision};});},{readOnly:true});
 reads++;reply(200,{synthetic:true,acceptingBookings:false,appointments:rows});
 }catch{reply(503,{});}
 });
 await new Promise((resolve,reject)=>{server.once('error',reject);server.listen(8765,'127.0.0.1',resolve);});
 await new Promise((resolve,reject)=>{const child=spawn('gradle',['--no-daemon',':staging-android:connectedDebugAndroidTest','-PfirebaseEmulatorInstrumentation','-Pandroid.testInstrumentationRunnerArguments.class=uk.co.boustio.staging.FirebaseEmulatorIdentityTest'],{stdio:'inherit'});child.once('error',reject);child.once('exit',code=>code===0?resolve():reject(Error('Instrumentation failed '+code)));});
 a.equal(reads,2);a.equal(denials,2);a.equal((await root.collection('appointments').get()).size,1);
 }finally{for(const s of [server,bridge])if(s)await new Promise(resolve=>s.close(resolve));await deleteApp(app);}
});
