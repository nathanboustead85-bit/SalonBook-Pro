'use strict';
// Execute the generated handlers with in-memory data and an inert Auth adapter.
const assert=require('node:assert/strict');
const path=require('node:path');
const a='123abc123abc', b='123abc123abd';
const load=(id,name)=>require(path.join(process.argv[2],id,name+'.cjs'));
const fixture=load(a,'fixture'), other=load(b,'fixture');
const {roots,database}=fixture;
const baseline={roots,database,session:a,complete:true,frozen:true,documents:[],descendants:[]};
const date='2027-02-01';
const p=fixture.plan(a,date,true,baseline);
assert.ok(roots.every(root=>!other.roots.includes(root)));
assert.throws(()=>fixture.plan(b,date,true,{...baseline,session:b}));
assert.throws(()=>fixture.plan(a,date,true,{...baseline,roots:other.roots}));
assert.throws(()=>fixture.plan(a,date,true,{...baseline,descendants:['existing']}));
const projectId='boustio-staging',app={options:{projectId}},clock=()=>100;
const environment={GCLOUD_PROJECT:projectId};
const owner=p.expected[roots[0]].owner;
const foreign=other.plan(b,date,false,{...baseline,roots:other.roots,session:b}).expected[other.roots[0]].owner;
let reads=0,claims=owner;
const auth={app,async verifyIdToken(token,revoked){
 assert.equal(revoked,true);
 if(token!=='test.only.session')throw Error('Rejected fixture');
 return {aud:projectId,iss:'https://securetoken.google.com/'+projectId,uid:claims,sub:claims,
         email:claims+'@example.invalid',email_verified:true,firebase:{sign_in_provider:'password'},iat:10,exp:150};
}};
const rows=Object.fromEntries(p.creates.map(x=>[x.path,x.data]));
const collection=name=>({limit:n=>({name,n}),doc:id=>({path:name+'/'+id,collection:key=>collection(name+'/'+id+'/'+key)})});
const db={projectId,databaseId:'boustio-synthetic',collection,
 async runTransaction(fn){
  reads++;
  return fn({get:async r=>r.path?{exists:Object.hasOwn(rows,r.path),data:()=>rows[r.path]}:{size:0,docs:[]},
             create(r,data){assert.ok(!Object.hasOwn(rows,r.path));rows[r.path]=data;}});
 }};
const runtime={app,auth,db,environment,clock};
const calendar=load(a,'runtime-calendar').createRuntimeCalendar(runtime);
const writer=load(a,'synthetic-booking').createSyntheticBooking(runtime);
const verifier=load(a,'booking-verifier-entry').createVerifierEntry({approved:true,loadRuntime:async()=>runtime});
const authorization='Bearer test.only.session',origin='https://boustio-staging.web.app';
const get=()=>calendar({method:'GET',url:'/api/business-setup?calendar=1',headers:{origin,authorization}});
const post=()=>writer({method:'POST',url:'/api/synthetic-booking',origin,authorization,body:p.booking});
async function verify(){
 const res={set(){},status(n){this.code=n;return this;},json(){return this.code;}};
 return verifier({method:'POST',headers:{'content-type':'application/json'},
                 rawBody:Buffer.from(JSON.stringify({authorization}))},res);
}
(async()=>{
 claims=foreign;
 assert.equal((await get()).status,401);
 assert.equal(await verify(),401);
 assert.equal((await post()).status,401);
 assert.equal(reads,0);
 claims=owner;
 assert.equal((await get()).status,200);
 assert.equal(await verify(),200);
 for(let i=0;i<2;i++)assert.equal((await post()).body.appointmentId,p.id);
 assert.deepEqual(rows,p.expected);
})().catch(error=>{console.error(error);process.exitCode=1;});
