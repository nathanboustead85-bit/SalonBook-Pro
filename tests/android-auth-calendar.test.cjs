const webReceipt=require('./isolated-web-receipt.cjs');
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
 let server,bridge,web,browser,reads=0,denials=0,unavailable=0;
 try{
 const email='android-calendar-owner@example.test',password='SyntheticTest123!';
 const owner=await auth.createUser({email,password,emailVerified:true});
 await auth.createUser({email:'android-calendar-foreign@example.test',password,emailVerified:true});
 const customer=await auth.createUser({email:'android-calendar-customer@example.test',password,emailVerified:true});
 const b=owner.uid,root=db.collection('businesses').doc(b);
 const date=new Date(Date.now()+3*86400000).toISOString().slice(0,10),day=['sunday','monday','tuesday','wednesday','thursday','friday','saturday'][new Date(date+'T12:00:00Z').getUTCDay()];
 await root.collection('catalogue').doc('current').set({schemaVersion:1,business:{ownerUid:b,published:true,acceptingBookings:true},services:[{id:'cut',name:'Cut',active:true,durationMinutes:30,price:20}],staff:[{id:'staff',name:'Staff',active:true,serviceIds:['cut'],weeklySchedule:{[day]:{open:'09:00',close:'17:00'}}}]});
 const login=await fetch('http://'+process.env.FIREBASE_AUTH_EMULATOR_HOST+'/identitytoolkit.googleapis.com/v1/accounts:signInWithPassword?key=fake-api-key',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({email,password,returnSecureToken:true})});a.ok(login.ok);
 bridge=await listenBridge({db,auth,serverTimestamp:FieldValue.serverTimestamp});
 const booked=await fetch('http://127.0.0.1:'+bridge.address().port+'/booking',{method:'POST',headers:{'Content-Type':'application/json',Authorization:'Bearer '+(await login.json()).idToken},body:JSON.stringify({businessId:b,actorId:b,action:'create',appointmentId:'android-auth-fixture',requestId:'seed',expectedRevision:0,serviceId:'cut',staffId:'staff',date,startTime:'09:00'})});a.equal(booked.status,200);
 const send=async(token,body)=>{const r=await fetch('http://127.0.0.1:'+bridge.address().port+'/booking',{method:'POST',headers:{'Content-Type':'application/json',Authorization:'Bearer '+token},body:JSON.stringify(body)});a.equal(r.status,200);return r.json();};
 const ownerLogin=await fetch('http://'+process.env.FIREBASE_AUTH_EMULATOR_HOST+'/identitytoolkit.googleapis.com/v1/accounts:signInWithPassword?key=fake-api-key',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({email,password,returnSecureToken:true})});a.ok(ownerLogin.ok);const ownerToken=(await ownerLogin.json()).idToken;
 let receipt;
 web=http.createServer(async(req,res)=>{try{
 const u=new URL(req.url,'http://127.0.0.1:5000');
 const reply=data=>{res.setHeader('Content-Type','application/json');res.end(JSON.stringify(data));};
 if(req.method==='GET'&&u.pathname==='/book/'){res.setHeader('Content-Type','text/html');return res.end(require('node:fs').readFileSync('website/book/index.html'));}
 if(req.method==='GET'&&u.pathname==='/api/catalogue')return reply({business:{slug:'demo-boustio',name:'Synthetic salon',acceptingBookings:false},services:[{id:'cut',name:'Cut',price:20,durationMinutes:30}],staff:[{id:'staff',name:'Staff',serviceIds:['cut']}]});
 if(req.method==='GET'&&u.pathname==='/api/availability')return reply({slug:'demo-boustio',previewOnly:true,acceptingBookings:false,slots:['10:00']});
 if(req.method==='POST'&&u.pathname==='/api/synthetic-booking'){
 a.equal(req.headers['x-boustio-synthetic'],'emulator-test');const token=req.headers.authorization.slice(7);a.equal((await auth.verifyIdToken(token,true)).uid,customer.uid);
 const chunks=[];for await(const chunk of req)chunks.push(chunk);const v=JSON.parse(Buffer.concat(chunks));a.equal(v.slug,'demo-boustio');a.equal(v.service,'cut');a.equal(v.staff,'staff');a.equal(v.date,date);a.equal(v.start,'10:00');
 const cmd={businessId:b,actorId:customer.uid,action:'create',appointmentId:'browser-fixture',requestId:v.key,expectedRevision:0,serviceId:'cut',staffId:'staff',date,startTime:v.start};
 receipt=await send(token,cmd);a.deepEqual(await send(token,cmd),receipt);return reply(webReceipt(cmd,receipt));
 }res.writeHead(404);res.end();
 }catch(e){res.writeHead(400);res.end();}});
 await new Promise((resolve,reject)=>{web.once('error',reject);web.listen(5000,'127.0.0.1',resolve);});
 browser=await require('playwright').chromium.launch({headless:true});const page=await browser.newPage();
 const book=async()=>{await page.goto('http://127.0.0.1:5000/book/');await page.selectOption('#service','cut');await page.selectOption('#staff','staff');await page.fill('#date',date);await page.selectOption('#time','10:00');await page.fill('#testEmail','android-calendar-customer@example.test');await page.fill('#testPassword',password);await page.click('#testLogin');await page.waitForFunction(()=>!document.querySelector('#testConfirm').disabled);await page.click('#testConfirm');await page.waitForFunction(()=>document.querySelector('#testResult').textContent.includes('Test appointment confirmed'));a.equal(receipt.appointmentId,'browser-fixture');};
 const time=m=>String(Math.floor(m/60)).padStart(2,'0')+':'+String(m%60).padStart(2,'0');
 server=http.createServer(async(req,res)=>{
 const reply=(status,body)=>{res.writeHead(status,{'Content-Type':'application/json','Cache-Control':'no-store'});res.end(JSON.stringify(body));};
 if(req.method!=='GET'||req.url!=='/calendar')return reply(404,{});
 let claims;try{claims=await auth.verifyIdToken((req.headers.authorization||'').replace(/^Bearer /,''),true);}catch{denials++;return reply(401,{});}
 if(claims.uid!==b||claims.email_verified!==true){denials++;return reply(403,{});}
 try{
 if(reads===4&&unavailable===0){unavailable++;return reply(503,{});}
 if(reads===1)await book();
 if(reads===2)await send(ownerToken,{businessId:b,actorId:b,action:'reschedule',appointmentId:'browser-fixture',requestId:'move',expectedRevision:1,serviceId:'cut',staffId:'staff',date,startTime:'11:00'});
 if(reads===3)await send(ownerToken,{businessId:b,actorId:b,action:'cancel',appointmentId:'browser-fixture',requestId:'cancel',expectedRevision:2});
 const rows=await db.runTransaction(async tx=>{const cat=(await tx.get(root.collection('catalogue').doc('current'))).data();a.equal(cat.business.ownerUid,claims.uid);const snap=await tx.get(root.collection('appointments').limit(501));a(snap.size<=500);return snap.docs.map(doc=>{const d=doc.data();a.equal(d.businessId,b);return {id:doc.id,date:d.date,start:time(d.startMinute),end:time(d.endMinute),service:'Cut',staff:'Staff',status:d.status,revision:d.revision};});},{readOnly:true});
 reads++;reply(200,{synthetic:true,acceptingBookings:false,appointments:rows});
 }catch{
   console.error('Isolated calendar failed at read '+(reads+1));
   reply(503,{});
 }
 });
 await new Promise((resolve,reject)=>{server.once('error',reject);server.listen(8765,'127.0.0.1',resolve);});
 await new Promise((resolve,reject)=>{const child=spawn('gradle',['--no-daemon',':staging-android:connectedDebugAndroidTest','-PfirebaseEmulatorInstrumentation','-Pandroid.testInstrumentationRunnerArguments.class=uk.co.boustio.staging.FirebaseEmulatorIdentityTest'],{stdio:'inherit'});child.once('error',reject);child.once('exit',code=>code===0?resolve():reject(Error('Instrumentation failed '+code)));});
 a.ok(reads>=7&&reads<=9, 'Expected reconnect calendar reads');a.equal(unavailable,1);a.equal(denials,2);a.equal((await root.collection('appointments').get()).size,2);a.equal((await root.collection('bookingRequests').get()).size,4);
 }finally{if(browser)await browser.close();for(const s of [server,bridge,web])if(s)await new Promise(resolve=>s.close(resolve));await deleteApp(app);}
});
