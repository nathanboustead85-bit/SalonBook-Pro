const {test}=require('node:test'),a=require('node:assert/strict');
const {initializeApp,deleteApp}=require('firebase-admin/app');
const {getAuth}=require('firebase-admin/auth');
const {getFirestore,FieldValue}=require('firebase-admin/firestore');
const {listenBridge}=require('../backend/isolated-http-bridge.cjs');
const {rehearse}=require('../staging-backend/staging-http-boundary.cjs');
const {spawn}=require('node:child_process'),http=require('node:http');
test('customer booking transaction to Android calendar over isolated HTTP', {timeout:240000},async()=>{
 const host=process.env.FIREBASE_AUTH_EMULATOR_HOST;
 a.match(host,/^127\.0\.0\.1:\d+$/);a.match(process.env.FIRESTORE_EMULATOR_HOST,/^127\.0\.0\.1:\d+$/);a.equal(process.env.GCLOUD_PROJECT,'demo-boustio');
 const app=initializeApp({projectId:'demo-boustio'},'web-android'),auth=getAuth(app),db=getFirestore(app);
 let bridge,server;
 try{
 const login=async email=>{const password='TestOnly123!',u=await auth.createUser({email,password,emailVerified:true});const r=await fetch('http://'+host+'/identitytoolkit.googleapis.com/v1/accounts:signInWithPassword?key=fake-api-key',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({email,password,returnSecureToken:true})});a.ok(r.ok);return {uid:u.uid,token:(await r.json()).idToken};};
 const owner=await login('web-android-owner@example.test'),customer=await login('web-android-customer@example.test'),b=owner.uid;
 const date=new Date(Date.now()+3*86400000).toISOString().slice(0,10),day=['sunday','monday','tuesday','wednesday','thursday','friday','saturday'][new Date(date+'T12:00:00Z').getUTCDay()];
 const root=db.collection('businesses').doc(b);
 await root.collection('catalogue').doc('current').set({schemaVersion:1,business:{ownerUid:b,published:true,acceptingBookings:true},services:[{id:'cut',name:'Cut',active:true,durationMinutes:30,price:20}],staff:[{id:'staff',name:'Staff',active:true,serviceIds:['cut'],weeklySchedule:{[day]:{open:'09:00',close:'17:00'}}}]});
 bridge=await listenBridge({db,auth,serverTimestamp:FieldValue.serverTimestamp});
 const send=async(actor,body)=>{const r=await fetch('http://127.0.0.1:'+bridge.address().port+'/booking',{method:'POST',headers:{'Content-Type':'application/json',Authorization:'Bearer '+actor.token},body:JSON.stringify({...body,businessId:b,actorId:actor.uid})});a.equal(r.status,200);return r.json();};
 const draft={action:'create',appointmentId:'fixture',requestId:'seed',expectedRevision:0,serviceId:'cut',staffId:'staff',date,startTime:'09:00'};
 await send(owner,draft);
 let refresh=0, failure;
 const time=m=>String(Math.floor(m/60)).padStart(2,'0')+':'+String(m%60).padStart(2,'0');
 server=http.createServer(async(req,res)=>{
 try{
 const result=await rehearse({method:req.method,url:req.url,authorization:req.headers.authorization},async bearer=>{
 if(bearer!=='Bearer emulator.user.fixture')return {status:401};
 const claims=await auth.verifyIdToken(owner.token,true);a.equal(claims.uid,b);
 refresh++;
 const create={...draft,appointmentId:'new-fixture',requestId:'customer-create',startTime:'10:00'};
 if(refresh===2){const receipt=await send(customer,create);a.deepEqual(await send(customer,create),receipt);}
 if(refresh===3)await send(owner,{...create,action:'reschedule',requestId:'move',expectedRevision:1,startTime:'11:00'});
 if(refresh===4)await send(owner,{action:'cancel',appointmentId:'new-fixture',requestId:'cancel',expectedRevision:2});
 const rows=await db.runTransaction(async tx=>{const cat=(await tx.get(root.collection('catalogue').doc('current'))).data();a.equal(cat.business.ownerUid,claims.uid);const snap=await tx.get(root.collection('appointments').limit(501));a(snap.size<=500);return snap.docs.map(doc=>{const d=doc.data();a.equal(d.businessId,b);return {id:doc.id,date:d.date,start:time(d.startMinute),end:time(d.endMinute),service:'Cut',staff:'Staff',status:d.status,revision:d.revision};});},{readOnly:true});
 return {status:200,body:{synthetic:true,acceptingBookings:false,appointments:rows}};
 });
 res.writeHead(result.status,result.headers);res.end(JSON.stringify(result.body));
 }catch(e){failure=e;res.writeHead(503);res.end();}
 });
 await new Promise((resolve,reject)=>{server.once('error',reject);server.listen(0,'127.0.0.1',resolve);});
 await new Promise((resolve,reject)=>{const child=spawn('gradle',['--no-daemon',':staging-android:testDebugUnitTest','--tests','*LoopbackGatewayTest','--rerun-tasks'],{env:{...process.env,BOUSTIO_LOOPBACK_PORT:String(server.address().port),BOUSTIO_TRANSACTION_REVISIONS:'1'},stdio:'inherit'});child.once('error',reject);child.once('exit',code=>code===0?resolve():reject(Error('Android transaction test failed '+code)));});
 if(failure)throw failure;
 a.equal(refresh,5);a.equal((await root.collection('appointments').get()).size,2);a.equal((await root.collection('bookingRequests').get()).size,4);
 }finally{for(const s of [server,bridge])if(s)await new Promise(resolve=>s.close(resolve));await deleteApp(app);}
});
