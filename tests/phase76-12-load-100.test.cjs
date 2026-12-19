const {test,after}=require('node:test');const a=require('node:assert/strict');const {performance}=require('node:perf_hooks');const {initializeApp,deleteApp}=require('firebase-admin/app');const {getAuth}=require('firebase-admin/auth');const {getFirestore,FieldValue}=require('firebase-admin/firestore');const {listenBridge}=require('../backend/isolated-http-bridge.cjs');const {prepareCustomerRequest}=require('../sync/customer-contract.cjs');const {stages}=require('../security/load-readiness.cjs');
const host=process.env.FIREBASE_AUTH_EMULATOR_HOST;for(const h of [host,process.env.FIRESTORE_EMULATOR_HOST])a.match(h||'',/^127\.0\.0\.1:[0-9]+$/);a.equal(process.env.GCLOUD_PROJECT,'demo-boustio');
const mode=process.env.BOUSTIO_BURST_ORDER??'original';
const order=require('./booking-burst-metrics.cjs').dispatchOrder100(mode);
const count=100;a.equal(order.length,count);a.ok(stages.includes(count)&&count<=1000);const app=initializeApp({projectId:'demo-boustio'}),auth=getAuth(app),db=getFirestore(app);after(()=>deleteApp(app));
test('100 authenticated concurrent booking attempts across ten isolated businesses',{timeout:180000},async()=>{
const password='TestOnly123!',login=async(email)=>{const u=await auth.createUser({email,password,emailVerified:true});const r=await fetch('http://'+host+'/identitytoolkit.googleapis.com/v1/accounts:signInWithPassword?key=fake-api-key',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({email,password,returnSecureToken:true}),signal:AbortSignal.timeout(15000)});a.ok(r.ok);return {uid:u.uid,token:(await r.json()).idToken};};
const date=new Date(Date.now()+3*86400000).toISOString().slice(0,10),day=['sunday','monday','tuesday','wednesday','thursday','friday','saturday'][new Date(date+'T12:00:00Z').getUTCDay()];
const roots=[];for(let i=0;i<10;i++){const u=await auth.createUser({email:'load-owner-'+i+'@example.test',emailVerified:true});const root=db.collection('businesses').doc(u.uid);await root.collection('catalogue').doc('current').set({schemaVersion:1,business:{ownerUid:u.uid,published:true,acceptingBookings:true},services:[{id:'cut',name:'Cut',active:true,durationMinutes:30,price:20}],staff:[{id:'staff',name:'Staff',active:true,serviceIds:['cut'],weeklySchedule:{[day]:{open:'09:00',close:'17:00'}}}]});roots.push(root);}
const users=[];for(let i=0;i<count;i+=10)users.push(...await Promise.all(Array.from({length:Math.min(10,count-i)},(_,j)=>login('load-user-'+(i+j)+'@example.test'))));
const {observeBurst,readReceipt,profileTransactions,profileVerification}=require('./booking-burst-metrics.cjs');
const verification=profileVerification(auth,users.map(user=>user.uid));
const transactions=profileTransactions(db);
const server=await listenBridge({db:transactions.profiled,auth:verification.profiled,serverTimestamp:FieldValue.serverTimestamp,classifyLoadConflicts:true});let active=0,peak=0;
const finishBurst=observeBurst(server);
try{const results=await Promise.allSettled(order.map(async i=>{const u=users[i];const root=roots[i%10],id='load-'+i,slot=Math.floor(i/10)%5,startTime='0'+(9+Math.floor(slot/2))+':'+(slot%2?'30':'00');const time=startTime.length===6?startTime.slice(1):startTime;const body=prepareCustomerRequest({verified:true,uid:u.uid},root.id,{action:'create',appointmentId:id,expectedRevision:0,serviceId:'cut',staffId:'staff',date,startTime:time},id);if(active>=count||active>=1000)throw Error('Concurrency limit');active++;peak=Math.max(peak,active);const t=performance.now();try{const r=await fetch('http://127.0.0.1:'+server.address().port+'/booking',{method:'POST',headers:{'X-Burst-Index':String(i),'Content-Type':'application/json',Authorization:'Bearer '+u.token},body:JSON.stringify(body),signal:AbortSignal.timeout(60000)});return await readReceipt(i,r,t);}finally{active--;}}));
const fulfilled=results.filter(r=>r.status==='fulfilled').map(r=>r.value),ok=fulfilled.filter(r=>r.status===200),rejected=fulfilled.filter(r=>r.status===400&&r.receipt.category==='slot-conflict');
a.equal(peak,count);a.equal(ok.length,50);a.equal(rejected.length,50);
const bookingBurst=finishBurst(fulfilled,count);
const {p50Ms,p95Ms,p99Ms}=bookingBurst.responseHeaders;
// Keep the historical header percentiles comparable and identify their endpoint.
console.log(JSON.stringify({simulatedUsers:count,peakClientInFlight:peak,accepted:ok.length,
 rejected:rejected.length,unexpected:count-ok.length-rejected.length,
 p50Ms,p95Ms,p99Ms,timingEnd:'responseHeaders',fullReceipt:bookingBurst.fullReceipt}));
const firstHalf=new Set(order.slice(0,count/2));
console.log(JSON.stringify({dispatchOrder:mode,firstHalfAccepted:ok.filter(r=>firstHalf.has(r.i)).length,bookingBurst,transactions:transactions.finish(count),verification:verification.finish()}));
const documents=[];
for(const root of roots){const docs=(await root.collection('appointments').get()).docs;a.equal(docs.length,5);a.equal(new Set(docs.map(d=>d.data().startMinute)).size,5);const requests=await root.collection('bookingRequests').get();a.equal(requests.size,5);documents.push({appointments:docs,requests:requests.docs});for(const d of docs){const i=Number(d.id.slice(5));a.equal(roots[i%10].id,root.id);a.equal(d.data().customerUid,users[i].uid);a.ok(ok.some(r=>r.i===i&&r.receipt.appointmentId===d.id));}}
await require('./booking-burst-integrity.cjs').reconcileBurst(roots,users,ok,date,documents);
await require('./booking-burst-integrity.cjs').verifyRecovery({server,roots,users,winner:ok[0],date,active});
}finally{await new Promise(resolve=>server.close(resolve));}
});