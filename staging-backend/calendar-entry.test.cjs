const {test}=require('node:test'),a=require('node:assert/strict'),{createHash}=require('node:crypto');
const {createCalendarEntry}=require('./calendar-entry.cjs');
function response(){return {headers:{},set(k,v){this.headers[k]=v;},status(s){this.code=s;return this;},json(b){this.body=b;return this;}};}
test('disabled entry never initializes SDK',async()=>{const r=response();await createCalendarEntry({approved:false,loadRuntime(){a.fail('SDK initialized');}})({},r);a.equal(r.code,503);a.equal(r.body.acceptingBookings,false);});
test('approved test entry fails closed on wrong project',async()=>{const r=response();await createCalendarEntry({approved:true,loadRuntime:()=>({environment:{GCLOUD_PROJECT:'wrong'}})})({},r);a.equal(r.code,503);});
test('approved test entry returns synthetic empty calendar through full chain',async()=>{
 const uid='E5sYhpGqSbbUERwRm72GGP8LA0o2',slug='test-'+createHash('sha256').update(uid).digest('hex').slice(0,32),app={options:{projectId:'boustio-staging'}};
 const auth={app,verifyIdToken:async(t,revoke)=>{a.equal(revoke,true);return {uid,sub:uid,email:'owner-test@example.com',email_verified:true,aud:'boustio-staging',iss:'https://securetoken.google.com/boustio-staging',exp:200,iat:50,firebase:{sign_in_provider:'password'}};}};
 const catalogue={syntheticOwner:uid,business:{slug,acceptingBookings:false},services:[],staff:[]};
 const db={projectId:'boustio-staging',databaseId:'boustio-synthetic',collection:n=>({doc:id=>({n,id,collection:c=>({limit:l=>({n:c,l})})})}),runTransaction:async(fn,opts)=>{a.equal(opts.readOnly,true);return fn({get:async r=>r.n==='syntheticBusinessSetup'?{data:()=>({details:{}})}:r.n==='previewBusinesses'?{data:()=>catalogue}:{size:0,docs:[]}});}};
 const r=response();await createCalendarEntry({approved:true,loadRuntime:()=>({app,auth,db,clock:()=>100,environment:{GCLOUD_PROJECT:'boustio-staging'}})})({method:'GET',url:'/api/business-setup?calendar=1',headers:{authorization:'Bearer abc.def.ghi'}},r);
 a.equal(r.code,200);a.deepEqual(r.body,{synthetic:true,acceptingBookings:false,appointments:[]});
});

test('runtime loader selects the named Firestore database',()=>{
 const fs=require('node:fs'),vm=require('node:vm');
 const app={options:{projectId:'boustio-staging'}},auth={app},db={};
 let loadRuntime,loadVerifier,loadWriter,calls=0;
 const imports={
  'firebase-functions/v2/https':{onRequest:(_options,handler)=>handler},
  './calendar-entry.cjs':{createIdentityBoundCalendar(options){
   a.equal(options.approved,false);
   loadRuntime=options.loadRuntime;
   return ()=>{};
  }},
  './identity-runtime.cjs':{createDisabledSdkRuntime(options){loadVerifier=options.loadVerifier;loadWriter=options.loadWriter;return {writer:()=>{},verifier:()=>{}};}},
  'firebase-admin/app':{getApps:()=>[],initializeApp(options,name){
   a.equal(options.projectId,'boustio-staging');
   a.ok(['boustio-calendar','boustio-booking-verifier','boustio-booking-writer'].includes(name));
   return app;
  }},
  'firebase-admin/auth':{getAuth(selectedApp){a.equal(selectedApp,app);return auth;}},
  'firebase-admin/firestore':{getFirestore(selectedApp,databaseId){
   a.equal(selectedApp,app);
   a.equal(databaseId,'boustio-synthetic');
   calls++;
   return db;
  }}
 };
 vm.runInNewContext(fs.readFileSync(require.resolve('./index.cjs'),'utf8'),{
  exports:{},process:{env:{GCLOUD_PROJECT:'boustio-staging'}},
  require(name){a.ok(Object.hasOwn(imports,name));return imports[name];}
 });
 a.equal(calls,0);
 a.equal(loadRuntime().db,db);
 a.equal(calls,1);
 a.equal(loadVerifier().auth,auth);
 a.equal(calls,1,'Verifier must not initialize Firestore');
 a.equal(loadWriter().db,db);
 a.equal(calls,2,'Writer must select only the named synthetic database');
 a.equal(loadWriter().auth,undefined,'Writer must not initialize Firebase Auth');
});

test('calendar entry rejects default, missing and other database IDs before Firestore access',async()=>{
 const app={options:{projectId:'boustio-staging'}},auth={app};
 let accesses=0;
 const fail=()=>{accesses++;a.fail('Unexpected Firestore access');};
 for(const databaseId of ['(default)',undefined,'other']){
  const db={projectId:'boustio-staging',databaseId,collection:fail,runTransaction:fail};
  const r=response();
  const entry=createCalendarEntry({
   approved:true,
   loadRuntime:()=>({app,auth,db,clock:()=>100,environment:{GCLOUD_PROJECT:'boustio-staging'}})
  });
  await entry({method:'GET',url:'/api/business-setup?calendar=1',headers:{authorization:'Bearer abc.def.ghi'}},r);
  a.equal(r.code,503);
  a.equal(r.body.acceptingBookings,false);
 }
 a.equal(accesses,0);
});

test('all three runtime loaders reject wrong project and emulator environments before SDK initialization',()=>{
 const vm=require('node:vm'),fs=require('node:fs');
 for(const env of [{},{GCLOUD_PROJECT:'demo-boustio-sdk'},{GCLOUD_PROJECT:'boustio-staging',FIRESTORE_EMULATOR_HOST:'127.0.0.1:8080'},{GCLOUD_PROJECT:'boustio-staging',FIREBASE_AUTH_EMULATOR_HOST:'127.0.0.1:9099'}]){
  const loaders=[];
  vm.runInNewContext(fs.readFileSync(require.resolve('./index.cjs'),'utf8'),{
   exports:{},process:{env},require(name){
    if(name==='firebase-functions/v2/https')return {onRequest:(_,handler)=>handler};
    if(name==='./calendar-entry.cjs')return {createIdentityBoundCalendar(o){loaders.push(o.loadRuntime);return ()=>{};}};
    if(name==='./identity-runtime.cjs')return {createDisabledSdkRuntime(o){loaders.push(o.loadWriter,o.loadVerifier);return {writer:()=>{},verifier:()=>{}};}};
    a.fail('Unexpected SDK initialization: '+name);
   }
  });
  a.equal(loaders.length,3);
  for(const load of loaders)a.throws(load,/Wrong .*runtime|Wrong runtime/);
 }
});

test('identity-bound calendar fails closed before SDK load and skips identity when disabled',async()=>{
 const {createIdentityBoundCalendar}=require('./calendar-entry.cjs');
 let reads=0,loads=0;
 for(const identity of [null,{projectId:'wrong',email:'boustio-staging-calendar@boustio-staging.iam.gserviceaccount.com'},{projectId:'boustio-staging',email:'boustio-staging-booking-writer@boustio-staging.iam.gserviceaccount.com'}]){
  const r=response();await createIdentityBoundCalendar({approved:true,readRuntimeIdentity:async()=>{reads++;return identity;},loadRuntime(){loads++;throw Error('Unexpected load');}})({},r);a.equal(r.code,503);
 }
 const r=response();await createIdentityBoundCalendar({approved:false,readRuntimeIdentity:async()=>{reads++;},loadRuntime(){loads++;}})({},r);a.equal(r.code,503);a.equal(reads,3);a.equal(loads,0);
});
test('correct calendar identity reaches runtime loader; unavailable identity does not',async()=>{
 const {createIdentityBoundCalendar}=require('./calendar-entry.cjs');let loads=0;
 for(const valid of [false,true]){const r=response();await createIdentityBoundCalendar({approved:true,readRuntimeIdentity:async()=>{if(!valid)throw Error('Unavailable');return {projectId:'boustio-staging',email:'boustio-staging-calendar@boustio-staging.iam.gserviceaccount.com'};},loadRuntime(){loads++;throw Error('Test stop');}})({},r);a.equal(r.code,503);}
 a.equal(loads,1);
});
