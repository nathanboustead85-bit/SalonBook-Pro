const {test}=require('node:test'),a=require('node:assert/strict'),{initializeApp,deleteApp}=require('firebase-admin/app'),{getAuth}=require('firebase-admin/auth'),{getFirestore}=require('firebase-admin/firestore'),{createHash}=require('node:crypto');
const {verifySession}=require('./staging-auth-adapter.cjs');
const {createInternalCalendar}=require('./internal-calendar.cjs');
test('real emulator identity and owner-scoped calendar transaction',async()=>{
 a.equal(process.env.FIREBASE_AUTH_EMULATOR_HOST,'127.0.0.1:9099');a.equal(process.env.FIRESTORE_EMULATOR_HOST,'127.0.0.1:8080');a.equal(process.env.GCLOUD_PROJECT,'demo-boustio-sdk');
 const app=initializeApp({projectId:'demo-boustio-sdk'},'auth-integration');
 try{
 const auth=getAuth(app),db=getFirestore(app,'boustio-synthetic'),email='calendar-owner@example.test',password='SyntheticOnly123!';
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
 // Production gateway must reject unsigned emulator credentials. For the isolated
 // composition only, map an opaque signed-shaped fixture to the SDK-issued token.
 const {prepare}=require('./access-candidate.cjs');
 let issues=0;
 const issue=async()=>{issues++;return 'service.test.fixture';};
 const path='/api/business-setup?calendar=1';
 const verify=async bearer=>{if(bearer!=='Bearer emulator.user.fixture')return false;try{const c=await auth.verifyIdToken(idToken,true);return c.uid===user.uid&&c.email_verified===true;}catch{return false;}};
 const request={method:'GET',path,authorization:'Bearer emulator.user.fixture'};
 a.equal(await prepare({...request,authorization:'Bearer '+idToken},verify,issue,'synthetic-audience'),null);
 a.equal(issues,0);
 const forwarded=await prepare(request,verify,issue,'synthetic-audience');
 a.equal(forwarded.headers.Authorization,request.authorization);
 a.equal(forwarded.headers['X-Serverless-Authorization'],'Bearer service.test.fixture');
 a.deepEqual(await read(idToken),['fixture']);
 a.equal(await prepare({...request,authorization:'Bearer foreign.user.fixture'},verify,issue,'synthetic-audience'),null);
 a.equal(issues,1);
 // Export only a minimal synthetic response derived from a real owner-scoped read.
 const row={date:'2027-01-04',start:'09:00',end:'09:30',service:'Haircut',staff:'Test professional',status:'confirmed',revision:0};
 await ref.collection('appointments').doc('fixture').update(row);
 const {rehearse}=require('./staging-http-boundary.cjs');
 const delivery=await rehearse({method:forwarded.method,url:forwarded.path,authorization:forwarded.headers.Authorization},async bearer=>{
  if(!await verify(bearer))return {status:401};
  const ids=await read(idToken);
  if(!ids)return {status:404};
  return {status:200,body:{synthetic:true,acceptingBookings:false,appointments:ids.map(id=>({id,...row}))}};
 });
 a.equal(delivery.status,200);
 a.equal(delivery.body.appointments[0].id,'fixture');
 if(process.env.BOUSTIO_DELIVERY_FIXTURE)require('node:fs').writeFileSync(process.env.BOUSTIO_DELIVERY_FIXTURE,JSON.stringify(delivery.body));
 
 if(process.env.BOUSTIO_LOOPBACK_TEST==='1'){
  const http=require('node:http'),{spawn}=require('node:child_process'),path=require('node:path');
  let refresh=0;
  const readRows=async()=>{
   const claims=await auth.verifyIdToken(idToken,true);
   return db.runTransaction(async tx=>{
    const business=(await tx.get(ref)).data();
    if(business?.syntheticOwner!==claims.uid||business.business?.acceptingBookings!==false)return null;
    const snapshot=await tx.get(ref.collection('appointments').limit(501));
    a(snapshot.size<=500);
    return snapshot.docs.map(doc=>{
     const d=doc.data();a.equal(d.synthetic,true);
     return {id:doc.id,date:d.date,start:d.start,end:d.end,service:d.service,staff:d.staff,status:d.status,revision:d.revision};
    });
   },{readOnly:true});
  };
  const server=http.createServer(async(req,res)=>{
   try{
    const forwarded=await prepare({method:req.method,path:req.url,authorization:req.headers.authorization},verify,issue,'synthetic-audience');
    const result=await rehearse({method:req.method,url:req.url,authorization:req.headers.authorization},async()=>{
     if(!forwarded)return {status:401};
     // Test harness writes only synthetic emulator records between authenticated refreshes.
     refresh++;
     const added=ref.collection('appointments').doc('new-fixture');
     if(refresh===2)await added.set({...row,synthetic:true,start:'10:00',end:'10:30'});
     if(refresh===3)await added.update({start:'11:00',end:'11:30',revision:1});
     if(refresh===4)await added.update({status:'cancelled',revision:2});
     const rows=await readRows();
     return rows?{status:200,body:{synthetic:true,acceptingBookings:false,appointments:rows}}:{status:404};
    });
    res.writeHead(result.status,result.headers);res.end(JSON.stringify(result.body));
   }catch{res.writeHead(503);res.end();}
  });
  await new Promise((resolve,reject)=>{server.once('error',reject);server.listen(0,'127.0.0.1',resolve);});
  try{
   await new Promise((resolve,reject)=>{
    const child=spawn('gradle',['--no-daemon',':staging-android:testDebugUnitTest','--tests','*LoopbackGatewayTest','--rerun-tasks'],{cwd:path.resolve(__dirname,'..'),env:{...process.env,BOUSTIO_LOOPBACK_PORT:String(server.address().port)},stdio:'inherit'});
    child.once('error',reject);child.once('exit',code=>code===0?resolve():reject(new Error('Loopback Android test failed: '+code)));
   });
  }finally{await new Promise(resolve=>server.close(resolve));}
  a.equal(refresh,5);a.equal(issues,6);
 }
 await ref.update({syntheticOwner:'foreign'});a.equal(await read(idToken),null);
 await auth.updateUser(user.uid,{disabled:true});await a.rejects(()=>read(idToken));
 a.equal(await prepare(request,verify,issue,'synthetic-audience'),null);a.equal(issues,process.env.BOUSTIO_LOOPBACK_TEST==='1'?6:1);
 }finally{await deleteApp(app);}
});

test('real emulator refresh-token revocation rejects previously issued credentials',async()=>{
 a.equal(process.env.FIREBASE_AUTH_EMULATOR_HOST,'127.0.0.1:9099');
 a.equal(process.env.GCLOUD_PROJECT,'demo-boustio-sdk');
 const app=initializeApp({projectId:'demo-boustio-sdk'},'revocation-integration');
 try{
  const auth=getAuth(app),email='revocation-owner@example.test',password='SyntheticOnly123!';
  const user=await auth.createUser({email,password,emailVerified:true});
  const signIn=async()=>{
   const r=await fetch('http://127.0.0.1:9099/identitytoolkit.googleapis.com/v1/accounts:signInWithPassword?key=demo-key',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({email,password,returnSecureToken:true})});
   a.equal(r.status,200);return (await r.json()).idToken;
  };
  const token=await signIn(),claims=await auth.verifyIdToken(token,true);
  a.equal(claims.uid,user.uid);
  await new Promise(resolve=>setTimeout(resolve,2100));
  await auth.revokeRefreshTokens(user.uid);
  const record=await auth.getUser(user.uid);
  a(Date.parse(record.tokensValidAfterTime)/1000>claims.auth_time);
  await a.rejects(()=>auth.verifyIdToken(token,true),{code:'auth/id-token-revoked'});
  const renewed=await signIn();
  a.equal((await auth.verifyIdToken(renewed,true)).uid,user.uid);
  await a.rejects(()=>auth.verifyIdToken(token,true),{code:'auth/id-token-revoked'});
 }finally{await deleteApp(app);}
});
