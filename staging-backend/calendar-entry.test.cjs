const {test}=require('node:test'),a=require('node:assert/strict'),{createHash}=require('node:crypto');
const {createCalendarEntry}=require('./calendar-entry.cjs');
function response(){return {headers:{},set(k,v){this.headers[k]=v;},status(s){this.code=s;return this;},json(b){this.body=b;return this;}};}
test('disabled entry never initializes SDK',async()=>{const r=response();await createCalendarEntry({approved:false,loadRuntime(){a.fail('SDK initialized');}})({},r);a.equal(r.code,503);a.equal(r.body.acceptingBookings,false);});
test('approved test entry fails closed on wrong project',async()=>{const r=response();await createCalendarEntry({approved:true,loadRuntime:()=>({environment:{GCLOUD_PROJECT:'wrong'}})})({},r);a.equal(r.code,503);});
test('approved test entry returns synthetic empty calendar through full chain',async()=>{
 const uid='E5sYhpGqSbbUERwRm72GGP8LA0o2',slug='test-'+createHash('sha256').update(uid).digest('hex').slice(0,32),app={options:{projectId:'boustio-staging'}};
 const auth={app,verifyIdToken:async(t,revoke)=>{a.equal(revoke,true);return {uid,sub:uid,email:'owner-test@example.com',email_verified:true,aud:'boustio-staging',iss:'https://securetoken.google.com/boustio-staging',exp:200,iat:50,firebase:{sign_in_provider:'password'}};}};
 const catalogue={syntheticOwner:uid,business:{slug,acceptingBookings:false},services:[],staff:[]};
 const db={projectId:'boustio-staging',collection:n=>({doc:id=>({n,id,collection:c=>({limit:l=>({n:c,l})})})}),runTransaction:async(fn,opts)=>{a.equal(opts.readOnly,true);return fn({get:async r=>r.n==='syntheticBusinessSetup'?{data:()=>({details:{}})}:r.n==='previewBusinesses'?{data:()=>catalogue}:{size:0,docs:[]}});}};
 const r=response();await createCalendarEntry({approved:true,loadRuntime:()=>({app,auth,db,clock:()=>100,environment:{GCLOUD_PROJECT:'boustio-staging'}})})({method:'GET',url:'/api/business-setup?calendar=1',headers:{authorization:'Bearer abc.def.ghi'}},r);
 a.equal(r.code,200);a.deepEqual(r.body,{synthetic:true,acceptingBookings:false,appointments:[]});
});
