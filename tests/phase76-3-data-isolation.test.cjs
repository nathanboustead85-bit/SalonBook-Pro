const {test,after}=require('node:test');const a=require('node:assert/strict');const {initializeApp,deleteApp}=require('firebase-admin/app');const {getFirestore}=require('firebase-admin/firestore');const {getAuth}=require('firebase-admin/auth');
const host=process.env.FIRESTORE_EMULATOR_HOST,ah=process.env.FIREBASE_AUTH_EMULATOR_HOST;
if(!/^127\.0\.0\.1:\d+$/.test(host||'')||!/^127\.0\.0\.1:\d+$/.test(ah||'')||process.env.GCLOUD_PROJECT!=='demo-boustio')throw Error('Local isolated emulators required');
const app=initializeApp({projectId:'demo-boustio'}),db=getFirestore(app),auth=getAuth(app);after(async()=>{await db.terminate();await deleteApp(app);});
async function login(uid,verified){const email=uid+'@example.test',password='TestOnly123!';await auth.createUser({uid,email,password,emailVerified:verified});const r=await fetch('http://'+ah+'/identitytoolkit.googleapis.com/v1/accounts:signInWithPassword?key=fake-api-key',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({email,password,returnSecureToken:true})});a.equal(r.status,200);return (await r.json()).idToken;}
test('real rules isolate two businesses across private data categories',{timeout:120000},async()=>{
const A='phase763-owner-a',B='phase763-owner-b',U='phase763-unverified';const [ta,tb,tu]=await Promise.all([login(A,true),login(B,true),login(U,false)]);
const paths=id=>['businesses/'+id+'/appointments/same','businesses/'+id+'/conversations/same','businesses/'+id+'/conversations/same/messages/same','users/'+id+'/clientProfiles/'+ 'a'.repeat(64),'users/'+id+'/business/profile','users/'+id+'/liveData/bookings'];
const hidden=id=>['businesses/'+id+'/bookingLocks/same','businesses/'+id+'/bookingRequests/same','commercialSubscriptions/'+id];
const all=[...paths(A),...paths(B),...paths(U),...hidden(A),...hidden(B)];
for(const p of all)await db.doc(p).set({marker:p});
const req=(p,t,method='GET')=>fetch('http://'+host+'/v1/projects/demo-boustio/databases/(default)/documents/'+p,{method,headers:{...(t?{Authorization:'Bearer '+t}:{}),...(method==='PATCH'?{'Content-Type':'application/json'}:{})},...(method==='PATCH'?{body:JSON.stringify({fields:{marker:{stringValue:'tampered'}}})}:{})});
for(const [id,own,other] of [[A,ta,tb],[B,tb,ta]]){for(const p of paths(id)){a.equal((await req(p,own)).status,200,p);for(const t of [other,tu,null]){for(const method of ['GET','PATCH','DELETE'])a.equal((await req(p,t,method)).status,403,p+' '+method);}}for(const p of hidden(id))for(const t of [own,other,null])for(const method of ['GET','PATCH','DELETE'])a.equal((await req(p,t,method)).status,403,p+' '+method);}
for(const p of paths(U))a.equal((await req(p,tu)).status,403,p);
for(const p of all)a.equal((await db.doc(p).get()).data().marker,p);
});
