const {test}=require('node:test'),a=require('node:assert/strict'),{createHash}=require('node:crypto');
const {createSyntheticBooking}=require('./synthetic-booking.cjs');
const uid='E5sYhpGqSbbUERwRm72GGP8LA0o2',slug='test-'+createHash('sha256').update(uid).digest('hex').slice(0,32);
function fixture(verify,clock=()=>100){
 const data=new Map(),app={options:{projectId:'boustio-staging'}};
 const claims={uid,sub:uid,aud:'boustio-staging',iss:'https://securetoken.google.com/boustio-staging',exp:200,iat:50,email_verified:true,firebase:{sign_in_provider:'password'}};
 const ref=p=>({path:p,collection:n=>({doc:id=>ref(p+'/'+n+'/'+id)})});
 data.set('syntheticBusinessSetup/'+uid,{details:{}});
 data.set('previewBusinesses/'+slug,{syntheticOwner:uid,syntheticBookingTest:true,business:{slug,acceptingBookings:false},services:[{id:'haircut',name:'Haircut',durationMinutes:30}],staff:[{id:'staff',name:'Test stylist'}],syntheticTestSlots:['10:00','10:15'].map(start=>({date:'2027-01-01',start,staffId:'staff',serviceId:'haircut'}))});
 const db={databaseId:'boustio-synthetic',projectId:'boustio-staging',collection:n=>({doc:id=>ref(n+'/'+id)}),runTransaction:async fn=>{const writes=new Map();const result=await fn({get:async r=>({exists:data.has(r.path),data:()=>data.get(r.path)}),create:(r,v)=>{a(!data.has(r.path));writes.set(r.path,v);}});for(const [k,v] of writes)data.set(k,v);return result;}};
 const auth={app,verifyIdToken:async(t,revoke)=>{a.equal(revoke,true);return claims;}};
 return {data,claims,db,auth,book:createSyntheticBooking({db,auth,verify,clock,environment:{GCLOUD_PROJECT:'boustio-staging'}})};
}
const req={method:'POST',url:'/api/synthetic-booking',origin:'https://boustio-staging.web.app',authorization:'Bearer abc.def.ghi',body:{date:'2027-01-01',start:'10:00',serviceId:'haircut',staffId:'staff',requestId:'one'}};
test('creates synthetic appointment and idempotent receipt',async()=>{const f=fixture(),r=await f.book(req);a.equal(r.status,200);const size=f.data.size;a.deepEqual(await f.book(req),r);a.equal(f.data.size,size);a.equal(f.data.get('previewBusinesses/'+slug+'/appointments/'+r.body.appointmentId).end,'10:30');});
test('overlap and changed replay rejected without writes',async()=>{const f=fixture();await f.book(req);const size=f.data.size;for(const requestId of ['one','two'])a.equal((await f.book({...req,body:{...req.body,requestId,start:'10:15'}})).status,409);a.equal(f.data.size,size);});
test('foreign owner and unapproved origin rejected',async()=>{const f=fixture();f.claims.uid=f.claims.sub='other';a.equal((await f.book(req)).status,401);a.equal((await f.book({...req,origin:'https://other.example'})).status,403);a.equal(f.data.size,2);});

test('synthetic writer rejects non-synthetic catalogue and preserves all records',async()=>{
 for(const mutate of [c=>c.syntheticBookingTest=false,c=>c.syntheticOwner='foreign',c=>c.business.acceptingBookings=true,c=>c.business.slug='foreign']){
  const f=fixture(),c=f.data.get('previewBusinesses/'+slug);mutate(c);
  f.data.set('previewBusinesses/foreign/appointments/dev',{synthetic:false});
  const before=JSON.stringify([...f.data]);
  a.equal((await f.book(req)).status,403);a.equal(JSON.stringify([...f.data]),before);
 }
});
test('writer rejects injected database path and unapproved slot without writes',async()=>{
 const f=fixture(),before=JSON.stringify([...f.data]);
 for(const body of [{...req.body,staffId:'../foreign'},{...req.body,projectId:'production'},{...req.body,start:'12:00'}]){
  a.ok([400,409].includes((await f.book({...req,body})).status));a.equal(JSON.stringify([...f.data]),before);
 }
});
test('writer construction rejects production and emulator overrides',()=>{
 const db={databaseId:'boustio-synthetic',projectId:'boustio-staging'},auth={app:{options:{projectId:'boustio-staging'}}};
 for(const environment of [{GCLOUD_PROJECT:'production'},{GCLOUD_PROJECT:'boustio-staging',FIRESTORE_EMULATOR_HOST:'localhost:8080'},{GCLOUD_PROJECT:'boustio-staging',FIREBASE_AUTH_EMULATOR_HOST:'localhost:9099'}]){
  a.throws(()=>createSyntheticBooking({db,auth,clock:()=>100,environment}));
 }
 a.throws(()=>createSyntheticBooking({db:{projectId:'production'},auth,clock:()=>100,environment:{GCLOUD_PROJECT:'boustio-staging'}}));
});

test('writer rejects default and unspecified database IDs',()=>{
 const auth={app:{options:{projectId:'boustio-staging'}}};
 for(const databaseId of [undefined,'(default)','other']) a.throws(()=>createSyntheticBooking({db:{projectId:'boustio-staging',databaseId},auth,clock:()=>100,environment:{GCLOUD_PROJECT:'boustio-staging'}}));
});

test('separate verifier failure and incomplete claims fail closed without writes',async()=>{
 for(const verify of [async()=>{throw Error('unavailable')},async()=>({uid}),async()=>({uid,projectId:'boustio-staging',verified:true,revoked:true,emailVerified:true,provider:'password',expiresAt:200})]){
  const f=fixture(verify),before=JSON.stringify([...f.data]);
  a.ok([401,503].includes((await f.book(req)).status));a.equal(JSON.stringify([...f.data]),before);
 }
});

test('HTTP entry requires separate verifier before loading writer',async()=>{
 const {createBookingEntry}=require('./booking-http-entry.cjs');
 for(const approved of [false,true]){
  let loaded=false,status;
  const entry=createBookingEntry({approved,loadWriter:()=>{loaded=true;throw Error('must not load');}});
  const res={set(){},status(s){status=s;return this;},json(){}};
  await entry({method:'POST',originalUrl:'/api/synthetic-booking',headers:{origin:'https://boustio-staging.web.app','content-type':'application/json'},rawBody:Buffer.from('{}'),body:{}},res);
  a.equal(status,503);a.equal(loaded,false);
 }
});

test('separate verifier composition checks revocation and rejects expired sessions',async()=>{
 const {createVerifier,createVerifierClient}=require('./booking-verifier.cjs');
 let revoked=false,calls=0;
 const auth={app:{options:{projectId:'boustio-staging'}},verifyIdToken:async(token,check)=>{a.equal(check,true);calls++;if(revoked)throw Error('revoked');return {uid,sub:uid,aud:'boustio-staging',iss:'https://securetoken.google.com/boustio-staging',exp:200,iat:50,email_verified:true,firebase:{sign_in_provider:'password'}};}};
 const verify=createVerifierClient({transport:createVerifier({auth,clock:()=>100})});
 const f=fixture((authorization,_auth,now)=>verify(authorization,now));
 a.equal((await f.book(req)).status,200);
 const before=JSON.stringify([...f.data]);revoked=true;
 a.equal((await f.book(req)).status,401);a.equal(JSON.stringify([...f.data]),before);a.equal(calls,2);
 revoked=false;a.equal(await verify(req.authorization,200),null);
});

test('verifier transport is disabled by default and pins service destination',async()=>{
 const {createTransport}=require('./booking-verifier-transport.cjs');
 const endpoint='https://europe-west2-boustio-staging.cloudfunctions.net/stagingBookingVerifier';
 let calls=0;
 const options={endpoint,getServiceToken:async audience=>{a.equal(audience,endpoint);return 'service.token.sig';},fetcher:async(url,opts)=>{calls++;a.equal(url,endpoint);a.equal(opts.redirect,'error');a.equal(opts.headers.Authorization,'Bearer service.token.sig');a.equal(JSON.parse(opts.body).authorization,req.authorization);return {status:403};}};
 await a.rejects(createTransport(options)(req.authorization));a.equal(calls,0);
 for(const bad of [endpoint+'?x=1',endpoint.replace('boustio-staging','production'),endpoint+'/other'])a.throws(()=>createTransport({...options,approved:true,endpoint:bad}));
 a.equal(await createTransport({...options,approved:true})(req.authorization),null);a.equal(calls,1);
});

test('composed booking entry remains disabled without approval and rejects verifier denial',async()=>{
 const {createBookingComposition}=require('./booking-composition.cjs');
 const endpoint='https://europe-west2-boustio-staging.cloudfunctions.net/stagingBookingVerifier';
 for(const approved of [false,true]){
  let calls=0,loaded=0,status;
  const entry=createBookingComposition({approved,endpoint,getServiceToken:async()=> 'service.token.sig',fetcher:async()=>{calls++;return {status:403};},loadWriter:()=>{loaded++;return {db:{projectId:'boustio-staging',databaseId:'boustio-synthetic',collection(){throw Error('unexpected database access');}},auth:{app:{options:{projectId:'boustio-staging'}}},clock:()=>100,environment:{GCLOUD_PROJECT:'boustio-staging'}};}});
  const res={set(){},status(s){status=s;return this;},json(){}};
  await entry({method:'POST',originalUrl:'/api/synthetic-booking',headers:{origin:'https://boustio-staging.web.app','content-type':'application/json',authorization:req.authorization},rawBody:Buffer.from(JSON.stringify(req.body)),body:req.body},res);
  a.equal(status,approved?401:503);a.equal(calls,approved?1:0);a.equal(loaded,approved?1:0);
 }
});

test('restricted writer needs no Firebase Auth client when separate verifier is supplied',async()=>{
 const f=fixture();const before=JSON.stringify([...f.data]);
 const options={db:f.db,clock:()=>100,environment:{GCLOUD_PROJECT:'boustio-staging'}};
 a.throws(()=>createSyntheticBooking(options));
 a.throws(()=>createSyntheticBooking({...options,verify:null}));
 const book=createSyntheticBooking({...options,verify:async()=>null});
 a.equal((await book(req)).status,401);a.equal(JSON.stringify([...f.data]),before);
 const verified=createSyntheticBooking({...options,verify:async(_authorization,auth)=>{a.equal(auth,undefined);return {uid,projectId:'boustio-staging',verified:true,revoked:false,emailVerified:true,provider:'password',expiresAt:200};}});
 a.equal((await verified(req)).status,200);
});

test('revocation lookup failure, disabled user and unverified email cannot reach writer transaction',async()=>{
 const {createVerifier,createVerifierClient}=require('./booking-verifier.cjs');
 for(const failure of ['auth/id-token-revoked','auth/user-disabled','auth/user-not-found','auth/insufficient-permission','unverified']){
  const f=fixture(),before=JSON.stringify([...f.data]);let checks=0;
  const auth={app:{options:{projectId:'boustio-staging'}},verifyIdToken:async(token,check)=>{a.equal(check,true);checks++;if(failure==='unverified')return {...f.claims,email_verified:false};throw Object.assign(Error('lookup rejected'),{code:failure});}};
  const verify=createVerifierClient({transport:createVerifier({auth,clock:()=>100})});
  const book=createSyntheticBooking({db:{...f.db,runTransaction(){a.fail('Denied identity reached transaction');}},clock:()=>100,environment:{GCLOUD_PROJECT:'boustio-staging'},verify:(authorization,_auth,now)=>verify(authorization,now)});
  a.equal((await book(req)).status,401);a.equal(checks,1);a.equal(JSON.stringify([...f.data]),before);
 }
});

test('private verifier candidate is disabled by default and validates request before loading auth',async()=>{
 const {createVerifierEntry}=require('./booking-verifier-entry.cjs');
 let loads=0,status,body;
 const loadRuntime=()=>{loads++;return {auth:{app:{options:{projectId:'boustio-staging'}},verifyIdToken:async(token,check)=>{a.equal(check,true);return fixture().claims;}},clock:()=>100};};
 const res={set(){},status(s){status=s;return this;},json(b){body=b;}};
 const request={method:'POST',headers:{'content-type':'application/json'},rawBody:Buffer.from(JSON.stringify({authorization:req.authorization}))};
 await createVerifierEntry({loadRuntime})(request,res);a.equal(status,503);a.equal(loads,0);
 const entry=createVerifierEntry({approved:true,loadRuntime});
 for(const bad of [{...request,method:'GET'},{...request,rawBody:Buffer.from('{}')},{...request,rawBody:Buffer.alloc(17001)},{...request,rawBody:Buffer.from(JSON.stringify({authorization:req.authorization,uid}))}]){
  await entry(bad,res);a.equal(status,400);a.equal(loads,0);
 }
 await entry(request,res);a.equal(status,200);a.equal(body.uid,uid);a.equal(body.revoked,false);a.equal(loads,1);
});

test('private verifier HTTP transport to writer: success, revoked replay and service denial',async()=>{
 const {createBookingComposition}=require('./booking-composition.cjs');
 const {createVerifierEntry}=require('./booking-verifier-entry.cjs');
 const f=fixture();let revoked=false,denied=false,checks=0;
 const verifier=createVerifierEntry({approved:true,loadRuntime:()=>({clock:()=>100,auth:{app:f.auth.app,verifyIdToken:async(token,check)=>{a.equal(check,true);checks++;if(revoked)throw Error('revoked');return f.claims;}}})});
 const endpoint='https://europe-west2-boustio-staging.cloudfunctions.net/stagingBookingVerifier';
 function response(){return {set(){},status(s){this.code=s;return this;},json(b){this.body=b;return this;}};}
 const entry=createBookingComposition({approved:true,endpoint,getServiceToken:async audience=>{a.equal(audience,endpoint);return 'service.token.sig';},fetcher:async(url,opts)=>{
  a.equal(url,endpoint);a.equal(opts.headers.Authorization,'Bearer service.token.sig');
  if(denied)return {status:403};
  const r=response();await verifier({method:opts.method,headers:{'content-type':opts.headers['Content-Type']},rawBody:Buffer.from(opts.body)},r);
  return new Response(JSON.stringify(r.body),{status:r.code,headers:{'content-type':'application/json'}});
 },loadWriter:()=>({db:f.db,clock:()=>100,environment:{GCLOUD_PROJECT:'boustio-staging'}})});
 const request={method:'POST',originalUrl:req.url,headers:{origin:req.origin,'content-type':'application/json',authorization:req.authorization},rawBody:Buffer.from(JSON.stringify(req.body)),body:req.body};
 const first=response();await entry(request,first);a.equal(first.code,200);
 const before=JSON.stringify([...f.data]);
 revoked=true;const second=response();await entry(request,second);a.equal(second.code,401);
 revoked=false;denied=true;const third=response();await entry(request,third);a.equal(third.code,401);
 a.equal(checks,2);a.equal(JSON.stringify([...f.data]),before);
});

test('service identity policy rejects wrong runtime and untrusted writer claims',async()=>{
 const {createIdentityPolicy,audience,writer,verifier}=require('./service-identity.cjs');
 let identity={projectId:'boustio-staging',email:verifier};
 const good={iss:'https://accounts.google.com',aud:audience,email:writer,email_verified:true,exp:200,iat:50};
 let claims=good;
 const policy=createIdentityPolicy({readRuntimeIdentity:async()=>identity,verifyGoogleToken:async(token,target)=>{a.equal(token,'abc.def.ghi');a.equal(target,audience);return claims;},clock:()=>100});
 await policy.requireWriterToken('abc.def.ghi');
 await a.rejects(policy.requireRuntime('writer'));
 for(const change of [{aud:'other'},{email:verifier},{email_verified:false},{exp:100},{iat:101},{iss:'other'}]){
  claims={...good,...change};await a.rejects(policy.requireWriterToken('abc.def.ghi'));
 }
 claims=good;identity={projectId:'production',email:verifier};await a.rejects(policy.requireWriterToken('abc.def.ghi'));
 identity={projectId:'boustio-staging',email:writer};await policy.requireRuntime('writer');
 await a.rejects(policy.requireWriterToken('abc.def.ghi'));
});
test('identity-bound handlers reject before loading any SDK or writer',async()=>{
 const {createIdentityBoundBooking}=require('./booking-composition.cjs');
 const {createIdentityBoundVerifier}=require('./booking-verifier-entry.cjs');
 const {audience}=require('./service-identity.cjs');
 let calls=0;
 const identityPolicy={requireRuntime:async()=>{calls++;throw Error('wrong identity');},requireWriterToken:async()=>{calls++;throw Error('wrong caller');}};
 const never=()=>a.fail('Unexpected runtime access');
 for(const approved of [false,true]){
  const writer=createIdentityBoundBooking({approved,identityPolicy,endpoint:audience,getServiceToken:never,fetcher:never,loadWriter:never});
  const verifier=createIdentityBoundVerifier({approved,identityPolicy,loadRuntime:never});
  const response=()=>({set(){},status(s){this.code=s;return this;},json(){}});
  const w=response(),v=response();
  await writer({},w);await verifier({headers:{authorization:'Bearer abc.def.ghi'}},v);
  a.equal(w.code,503);a.equal(v.code,approved?403:503);
 }
 a.equal(calls,2);
});

test('disabled identity runtime composition never invokes external dependencies',async()=>{
 const {createDisabledIdentityRuntime}=require('./identity-runtime.cjs');
 const never=()=>a.fail('Disabled runtime accessed external dependency');
 const runtime=createDisabledIdentityRuntime({readRuntimeIdentity:never,verifyGoogleToken:never,clock:never,getServiceToken:never,loadWriter:never,loadVerifier:never,fetcher:never});
 for(const handler of [runtime.writer,runtime.verifier]){
  const res={set(){},status(code){this.code=code;return this;},json(body){this.body=body;}};
  await handler({},res);
  a.equal(res.code,503);
  a.equal(res.body.error,'Unavailable');
 }
});

test('Google identity adapter delegates cryptographic verification and rejects unsafe tokens',async()=>{
 const {createGoogleIdentityAdapter}=require('./google-identity-adapter.cjs');
 const {audience,writer}=require('./service-identity.cjs');
 let verified=0,issued=0,token='abc.def.ghi',payload={email:writer};
 const adapter=createGoogleIdentityAdapter({
  oauthClient:{async verifyIdToken(options){verified++;a.deepEqual(options,{idToken:'abc.def.ghi',audience});return {getPayload:()=>payload};}},
  readProject:async()=> 'boustio-staging',readEmail:async()=>writer,
  identityClient:{async fetchIdToken(target){issued++;a.equal(target,audience);return token;}}
 });
 a.deepEqual(await adapter.readRuntimeIdentity(),{projectId:'boustio-staging',email:writer});
 a.deepEqual(await adapter.verifyGoogleToken(token,audience),payload);
 a.equal(await adapter.getServiceToken(audience),token);
 await a.rejects(adapter.verifyGoogleToken(token,'https://wrong.example'));
 await a.rejects(adapter.getServiceToken('https://wrong.example'));
 a.equal(verified,1);a.equal(issued,1);
 payload=null;await a.rejects(adapter.verifyGoogleToken(token,audience));
 for(const invalid of ['',null,'not-a-token','a'.repeat(16401)+'.b.c']){
  token=invalid;await a.rejects(adapter.getServiceToken(audience));
 }
 a.throws(()=>createGoogleIdentityAdapter({}));
});

test('combined Google runtime remains disabled without touching SDK dependencies',async()=>{
 const {createDisabledGoogleRuntime}=require('./identity-runtime.cjs');
 const never=()=>a.fail('Unexpected Google SDK or database access');
 const runtime=createDisabledGoogleRuntime({oauthClient:{verifyIdToken:never},readProject:never,readEmail:never,identityClient:{fetchIdToken:never},clock:never,loadWriter:never,loadVerifier:never,fetcher:never});
 for(const handler of [runtime.writer,runtime.verifier]){
  const res={set(){},status(code){this.code=code;return this;},json(body){this.body=body;}};
  await handler({},res);a.equal(res.code,503);a.equal(res.body.error,'Unavailable');
 }
});

test('booking HTTP rejects malformed and oversized raw bodies before loading writer',async()=>{
 const {createBookingEntry}=require('./booking-http-entry.cjs');
 let loads=0;
 const entry=createBookingEntry({approved:true,loadWriter:()=>{loads++;throw Error('unexpected');},verifyRemoteSession:async()=>null});
 for(const rawBody of [undefined,'{}',Buffer.alloc(4097),Buffer.from('{'),Buffer.from('null'),Buffer.from('[]'),Buffer.from('1')]){
  const res={set(){},status(s){this.code=s;return this;},json(){}};
  await entry({method:'POST',originalUrl:req.url,headers:{origin:req.origin,'content-type':'application/json'},rawBody,body:req.body},res);
  a.equal(res.code,400);
 }
 a.equal(loads,0);
});
test('booking HTTP uses validated raw JSON rather than a conflicting parsed body',async()=>{
 const {createBookingEntry}=require('./booking-http-entry.cjs');
 const f=fixture();
 const entry=createBookingEntry({approved:true,loadWriter:()=>({db:f.db,clock:()=>100,environment:{GCLOUD_PROJECT:'boustio-staging'}}),verifyRemoteSession:async()=>({uid,projectId:'boustio-staging',verified:true,revoked:false,emailVerified:true,provider:'password',expiresAt:200})});
 const res={set(){},status(s){this.code=s;return this;},json(b){this.body=b;}};
 await entry({method:'POST',originalUrl:req.url,headers:{origin:req.origin,'content-type':'application/json',authorization:req.authorization},rawBody:Buffer.from(JSON.stringify(req.body)),body:{...req.body,start:'12:00'}},res);
 a.equal(res.code,200);
 a.equal(f.data.get('previewBusinesses/'+slug+'/appointments/'+res.body.appointmentId).start,'10:00');
});

test('verifier response is bounded and malformed payloads fail closed',async()=>{
 const {createTransport}=require('./booking-verifier-transport.cjs');
 const {audience}=require('./service-identity.cjs');
 const session={uid,projectId:'boustio-staging',verified:true,revoked:false,emailVerified:true,provider:'password',expiresAt:200};
 const headers={'content-type':'application/json'};
 let payload=JSON.stringify(session);
 const transport=createTransport({approved:true,endpoint:audience,getServiceToken:async()=> 'service.token.sig',fetcher:async()=>new Response(payload,{headers})});
 a.deepEqual(await transport(req.authorization),session);
 for(const invalid of [' '.repeat(4097),'{',JSON.stringify({...session,extra:true}),new Uint8Array([255])]){
  payload=invalid;await a.rejects(transport(req.authorization));
 }
 let cancelled=false;
 const stream=new ReadableStream({start(controller){controller.enqueue(new Uint8Array(3000));controller.enqueue(new Uint8Array(2000));},cancel(){cancelled=true;}});
 const streamed=createTransport({approved:true,endpoint:audience,getServiceToken:async()=> 'service.token.sig',fetcher:async()=>new Response(stream,{headers})});
 await a.rejects(streamed(req.authorization),/too large/);
 a.equal(cancelled,true);
});

test('recovery never confirms missing or inconsistent appointment and lock records',async()=>{
 for(const damage of ['missing-appointment','foreign-appointment','changed-start','missing-lock','foreign-lock','invalid-end','foreign-receipt']){
  const f=fixture(),first=await f.book(req),id=first.body.appointmentId,base='previewBusinesses/'+slug;
  const appointment=base+'/appointments/'+id,receipt=base+'/bookingRequests/'+id;
  const lock=[...f.data.keys()].find(k=>k.startsWith(base+'/bookingLocks/'));
  if(damage==='missing-appointment')f.data.delete(appointment);
  if(damage==='foreign-appointment')f.data.get(appointment).synthetic=false;
  if(damage==='changed-start')f.data.get(appointment).start='10:15';
  if(damage==='missing-lock')f.data.delete(lock);
  if(damage==='foreign-lock')f.data.get(lock).appointmentId='foreign';
  if(damage==='invalid-end')f.data.get(appointment).end='09:00';
  if(damage==='foreign-receipt')f.data.get(receipt).synthetic=false;
  const before=JSON.stringify([...f.data]);
  a.equal((await f.book(req)).status,damage==='foreign-receipt'?409:503,damage);
  a.equal(JSON.stringify([...f.data]),before);
 }
});

test('expiry during a new reservation or receipt read stops the transaction',async()=>{
 for(const replay of [false,true]){
  let now=199;
  const f=fixture(undefined,()=>now);
  const first=replay?await f.book(req):null;
  const before=structuredClone(f.data),run=f.db.runTransaction;
  f.db.runTransaction=fn=>run(tx=>fn({...tx,async get(ref){
   const row=await tx.get(ref);
   if(ref.path.includes(replay?'/bookingLocks/':'/appointments/'))now=200;
   return row;
  }}));
  a.deepEqual(await f.book(req),{status:401});
  a.deepEqual(f.data,before);
  f.db.runTransaction=run;
  f.claims.exp=300;
  const confirmed=await f.book(req);
  a.equal(confirmed.status,200);
  if(replay)a.deepEqual(confirmed,first);
  a.deepEqual(await f.book(req),confirmed);
  a.equal([...f.data.keys()].filter(k=>k.includes('/appointments/')).length,1);
 }
});

test('automatic retry after expiry cannot restage a discarded reservation',async()=>{
 let now=199;
 const f=fixture(undefined,()=>now),run=f.db.runTransaction;
 const before=structuredClone(f.data);
 f.db.runTransaction=async fn=>{
  const first=await fn({get:async r=>({exists:f.data.has(r.path),data:()=>f.data.get(r.path)}),create:()=>{}});
  a.equal(first.status,200);
  now=200;
  return run(fn);
 };
 a.deepEqual(await f.book(req),{status:401});
 a.deepEqual(f.data,before);
});

test('expiry after commit withholds the receipt until a verified retry',async()=>{
 let now=199;
 const f=fixture(undefined,()=>now),run=f.db.runTransaction;
 f.db.runTransaction=async fn=>{const result=await run(fn);now=200;return result;};
 a.deepEqual(await f.book(req),{status:401});
 const committed=structuredClone(f.data);
 a.equal([...committed.keys()].filter(k=>k.includes('/appointments/')).length,1);
 f.claims.exp=300;
 a.equal((await f.book(req)).status,200);
 a.deepEqual(f.data,committed);
});

test('reauthentication after committed response expiry retains one booking',async()=>{
 const {createSubmission}=require('../website/book/staging-submission.js');
 let now=199,keys=0;
 const f=fixture(undefined,()=>now),run=f.db.runTransaction;
 f.db.runTransaction=async fn=>{const result=await run(fn);now=200;return result;};
 const seen=[],responses=[];
 const submit=createSubmission({approved:true,origin:req.origin,makeId:()=> 'retry-'+(++keys),fetcher:async(url,options)=>{
  const body=JSON.parse(options.body);
  seen.push(body.requestId);
  const res=await f.book({...req,url,body,authorization:options.headers.Authorization});
  responses.push(res.status);
  return {ok:res.status===200,json:async()=>res.body};
 }});
 await a.rejects(submit(req.body,'one.two.three'),/not confirmed/);
 const saved=structuredClone(f.data);
 await a.rejects(submit({...req.body,start:'10:15'},'new.two.three'),/Resolve pending/);
 f.claims.exp=300;
 const id=await submit(req.body,'new.two.three');
 a.deepEqual(responses,[401,200]);
 a.deepEqual(seen,['retry-1','retry-1']);
 a.deepEqual(f.data,saved);
 a.equal([...saved.keys()].filter(k=>k.includes('/appointments/')).length,1);
 a.ok(saved.has('previewBusinesses/'+slug+'/appointments/'+id));
});

test('fresh submission after a lost confirmation cannot duplicate the visit or claim the original receipt',async()=>{
 const {createSubmission}=require('../website/book/staging-submission.js');
 const f=fixture(),attempts=[];
 function openPage(key,lose=false){
  return createSubmission({approved:true,origin:req.origin,makeId:()=>key,fetcher:async(url,options)=>{
   const body=JSON.parse(options.body);
   const response=await f.book({...req,url,body,authorization:options.headers.Authorization});
   attempts.push([body.requestId,response.status]);
   if(lose)throw Error('Synthetic response loss');
   return {ok:response.status===200,json:async()=>response.body};
  }});
 }
 await a.rejects(openPage('original',true)(req.body,'one.two.three'),/Synthetic response loss/);
 const saved=structuredClone(f.data);
 const visits=[...saved.keys()].filter(k=>k.includes('/appointments/'));
 a.equal(visits.length,1);
 // A new instance starts without the previous in-memory request key.
 const reopened=openPage('reopened');
 await a.rejects(reopened(req.body,'new.two.three'),/Booking not confirmed/);
 await a.rejects(reopened(req.body,'new.two.three'),/Booking not confirmed/);
 await a.rejects(openPage('overlap')({...req.body,start:'10:15'},'new.two.three'),/Booking not confirmed/);
 a.deepEqual(attempts,[['original',200],['reopened',409],['reopened',409],['overlap',409]]);
 a.deepEqual(f.data,saved);
});

test('a shortened appointment cannot confirm the original longer reservation',async()=>{
 for(const legacy of [false,true]){
  const f=fixture(),first=await f.book(req);
  const base='previewBusinesses/'+slug,id=first.body.appointmentId;
  const receipt=f.data.get(base+'/bookingRequests/'+id);
  if(legacy)delete receipt.durationMinutes;
  // A later catalogue edit does not change the duration of an existing visit.
  f.data.get(base).services[0].durationMinutes=15;
  a.deepEqual(await f.book(req),first);
  f.data.get(base+'/appointments/'+id).end='10:15';
  const saved=structuredClone(f.data);
  a.equal((await f.book(req)).status,503);
  a.deepEqual(f.data,saved);
 }
});

test('recovery checks the original duration even when trailing locks are missing',async()=>{
 const f=fixture(),first=await f.book(req);
 const base='previewBusinesses/'+slug,id=first.body.appointmentId;
 const receipt=f.data.get(base+'/bookingRequests/'+id);
 a.equal(receipt.durationMinutes,30);
 f.data.get(base+'/appointments/'+id).end='10:15';
 for(const minute of [615,620,625]){
  const key=createHash('sha256').update('2027-01-01:staff:'+minute).digest('hex');
  a.ok(f.data.delete(base+'/bookingLocks/'+key));
 }
 const before=structuredClone(f.data);
 a.equal((await f.book(req)).status,503);
 a.deepEqual(f.data,before);
});

test('a legacy booking can still be recovered beside an adjacent visit',async()=>{
 const f=fixture(),first=await f.book(req);
 const base='previewBusinesses/'+slug,id=first.body.appointmentId;
 delete f.data.get(base+'/bookingRequests/'+id).durationMinutes;
 const slot=createHash('sha256').update('2027-01-01:staff:630').digest('hex');
 f.data.set(base+'/bookingLocks/'+slot,{synthetic:true,appointmentId:'next'});
 const before=structuredClone(f.data);
 a.deepEqual(await f.book(req),first);
 a.deepEqual(f.data,before);
});

test('a recovered visit must have a revision the Android calendar can read',async()=>{
 const f=fixture(),first=await f.book(req);
 const visit=f.data.get('previewBusinesses/'+slug+'/appointments/'+first.body.appointmentId);
 for(const revision of [undefined,null,'1',-1,1.5,Number.MAX_SAFE_INTEGER+1]){
  if(revision===undefined)delete visit.revision;
  else visit.revision=revision;
  const before=structuredClone(f.data);
  a.deepEqual(await f.book(req),{status:503});
  a.deepEqual(f.data,before);
 }
 for(const revision of [0,1,2]){
  visit.revision=revision;
  a.deepEqual(await f.book(req),first);
 }
});

test('recovery rejects a visit holding either adjacent lock without touching the inventory',async()=>{
 for(const legacy of [false,true]){
  for(const minute of [595,630]){
   const f=fixture(),first=await f.book(req);
   const base='previewBusinesses/'+slug,id=first.body.appointmentId;
   if(legacy)delete f.data.get(base+'/bookingRequests/'+id).durationMinutes;
   const key=createHash('sha256').update('2027-01-01:staff:'+minute).digest('hex');
   const lock={synthetic:true,appointmentId:id};
   f.data.set(base+'/bookingLocks/'+key,lock);
   const inconsistent=structuredClone(f.data);
   a.deepEqual(await f.book(req),{status:503});
   a.deepEqual(f.data,inconsistent);
   lock.appointmentId='adjacent-visit';
   const valid=structuredClone(f.data);
   a.deepEqual(await f.book(req),first);
   a.deepEqual(f.data,valid);
  }
 }
});

test('confirmation requires service and staff labels the Android calendar can display',async()=>{
 for(const collection of ['staff','services']){
  for(const name of [undefined,null,17,'','\u2003','A\nB','A\u0085B','a'.repeat(161)]){
   const f=fixture(),item=f.data.get('previewBusinesses/'+slug)[collection][0];
   if(name===undefined)delete item.name;else item.name=name;
   const before=structuredClone(f.data);
   a.deepEqual(await f.book(req),{status:503});
   a.deepEqual(f.data,before);
   item.name='É'.repeat(160);
   a.equal((await f.book(req)).status,200);
  }
 }
});

test('lost confirmation waits for a readable catalogue and preserves the original receipt',async()=>{
 for(const collection of ['staff','services']){
  const f=fixture(),first=await f.book(req);
  a.equal(first.status,200);
  const list=f.data.get('previewBusinesses/'+slug)[collection],item=list.pop();
  const missing=structuredClone(f.data);
  a.deepEqual(await f.book(req),{status:503});
  a.deepEqual(f.data,missing);
  list.push({...item,name:' '});
  const blank=structuredClone(f.data);
  a.deepEqual(await f.book(req),{status:503});
  a.deepEqual(f.data,blank);
  list[0].name='Updated label';
  const repaired=structuredClone(f.data);
  a.deepEqual(await f.book(req),first);
  a.deepEqual(f.data,repaired);
 }
});

test('ambiguous service or staff IDs block confirmation and recovery in either catalogue order',async()=>{
 for(const key of ['services','staff'])for(const first of [true,false])for(const replay of [true,false]){
  const f=fixture(),rows=f.data.get('previewBusinesses/'+slug)[key];
  const receipt=replay?await f.book(req):null;
  const conflict={...rows[0],name:'Other'};
  if(key==='services')conflict.durationMinutes=5;
  rows.splice(first?0:1,0,conflict);
  const before=structuredClone([...f.data]);
  a.deepEqual(await f.book(req),{status:503});
  a.deepEqual([...f.data],before);
  rows.splice(first?0:1,1);
  rows.push({...rows[0],id:'other'});
  const result=await f.book(req);
  a.equal(result.status,200);
  if(replay)a.deepEqual(result,receipt);
  a.equal(f.data.get('previewBusinesses/'+slug+'/appointments/'+result.body.appointmentId).end,'10:30');
 }
});

test('synthetic booking rejects the London spring gap even in a listed slot without writing',async()=>{
 for(const date of ['2027-03-28','2028-03-26']){
  for(const [start,durationMinutes] of [['01:00',5],['01:15',30],['00:45',30],['00:30',120],['01:55',10]]){
   const f=fixture(),catalogue=f.data.get('previewBusinesses/'+slug);
   catalogue.services[0].durationMinutes=durationMinutes;
   catalogue.syntheticTestSlots=[{date,start,staffId:'staff',serviceId:'haircut'}];
   const before=structuredClone([...f.data]);
   a.deepEqual(await f.book({...req,body:{...req.body,date,start}}),{status:400});
   a.deepEqual([...f.data],before);
  }
 }
});

test('synthetic booking preserves adjacent London slots and replay across seasonal changes',async()=>{
 for(const [date,start] of [['2027-03-28','00:30'],['2027-03-28','02:00'],['2027-03-21','01:15'],['2027-07-11','01:15'],['2027-10-31','01:15']]){
  const f=fixture(),catalogue=f.data.get('previewBusinesses/'+slug);
  catalogue.syntheticTestSlots=[{date,start,staffId:'staff',serviceId:'haircut'}];
  const request={...req,body:{...req.body,date,start}},result=await f.book(request);
  a.equal(result.status,200);
  const before=structuredClone([...f.data]);
  a.deepEqual(await f.book(request),result);
  a.deepEqual([...f.data],before);
 }
});
