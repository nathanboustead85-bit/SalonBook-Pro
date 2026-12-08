// Cross-language contract fixture generator. No cloud initialization or deployment.
const assert=require('node:assert/strict');
const {createHash}=require('node:crypto');
const {readCalendar}=require('./staging-calendar-service.cjs');
const {createStore}=require('./staging-firestore-adapter.cjs');
const uid='owner',projectId='boustio-staging',slug='test-'+createHash('sha256').update(uid).digest('hex').slice(0,32);
const app={options:{projectId}};
const claims={aud:projectId,iss:'https://securetoken.google.com/'+projectId,uid,sub:uid,exp:200,iat:50,email_verified:true,firebase:{sign_in_provider:'password'}};
let revoked=false,offline=false;
const auth={app,async verifyIdToken(){if(revoked)throw Error('revoked');return claims;}};
const catalogue={syntheticOwner:uid,business:{slug,acceptingBookings:false},services:[{id:'s',name:'Haircut'}],staff:[{id:'p',name:'Professional'}]};
const rows=[];
const ref=path=>({path,doc:id=>ref(path+'/'+id),collection:id=>ref(path+'/'+id),limit:n=>{assert.equal(n,501);return ref(path)}});
const db={projectId,databaseId:'boustio-synthetic',collection:ref,async runTransaction(fn,options){assert.equal(options.readOnly,true);if(offline)throw Error('offline');return fn({async get(r){if(r.path==='syntheticBusinessSetup/'+uid)return {data:()=>({details:{service:'Haircut'}})};if(r.path==='previewBusinesses/'+slug)return {data:()=>catalogue};assert.equal(r.path,'previewBusinesses/'+slug+'/appointments');return {size:rows.length,docs:rows.map(a=>({id:a.id,data:()=>a}))};}})}};
const request={projectId,origin:'https://boustio-staging.web.app',method:'GET',path:'/api/business-setup?calendar=1'};
const read=()=>readCalendar(request,'Bearer a.b.c',{auth,store:createStore(db,app),clock:()=>100});
(async()=>{
 const results=[];
 async function capture(status){const r=await read();assert.equal(r.status,status);results.push(r);}
 await capture(200);
 rows.push({id:'a',synthetic:true,date:'2027-01-04',start:'09:00',end:'09:30',serviceId:'s',staffId:'p',status:'confirmed',revision:0});
 await capture(200);
 offline=true;await capture(503);offline=false;await capture(200);
 Object.assign(rows[0],{start:'10:00',end:'10:30',revision:1});await capture(200);
 Object.assign(rows[0],{status:'cancelled',revision:2});await capture(200);
 revoked=true;await capture(401);revoked=false;
 catalogue.syntheticOwner='other';await capture(404);
 process.stdout.write(JSON.stringify(results));
})().catch(e=>{console.error(e);process.exitCode=1});
