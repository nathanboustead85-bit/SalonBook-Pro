'use strict';
// Exercise the shop handler after authentication. No hosted endpoints or real identities.
const assert=require('node:assert/strict');
const {createHash,randomUUID}=require('node:crypto');
const {performance}=require('node:perf_hooks');
const {access}=require('./subscriber-shop.cjs');
const {startTrial}=require('../commercial/subscription-lifecycle.cjs');

const project='demo-boustio-backend';
const digest=s=>createHash('sha256').update(s).digest('hex');
const users=1000,stores=20,limit=20;
function localOnly(){
  assert.equal(process.env.GCLOUD_PROJECT,project);
  assert.equal(process.env.FIRESTORE_EMULATOR_HOST,'127.0.0.1:8080');
  assert.equal(process.env.FIREBASE_AUTH_EMULATOR_HOST,'127.0.0.1:9099');
}
// One emulator password identity per shop. No tokens, URLs or response bodies in test output.
async function measureRoutes(auth,shoppers){
  localOnly();
  const sessions=[];
  for(const {uid,shop,id,total} of shoppers.slice(0,stores)){
    const email=uid+'@example.test',password=randomUUID();
    await auth.createUser({uid,email,password,emailVerified:true});
    const response=await fetch('http://127.0.0.1:9099/identitytoolkit.googleapis.com/v1/accounts:signInWithPassword?key=demo-key',{
      method:'POST',redirect:'error',signal:AbortSignal.timeout(15000),
      headers:{'Content-Type':'application/json'},body:JSON.stringify({email,password,returnSecureToken:true})
    });
    assert.equal(response.status,200);
    const {idToken,localId}=await response.json();
    assert.ok(idToken&&localId===uid);
    sessions.push({idToken,slug:shop.slug,id,total});
  }
  async function history(token,slug,status){
    const response=await fetch('http://127.0.0.1:5000/api/business-shop',{
      method:'POST',redirect:'error',signal:AbortSignal.timeout(30000),
      headers:{'Content-Type':'application/json','X-Boustio-Synthetic':'emulator-test',Authorization:'Bearer '+token},
      body:JSON.stringify({action:'history',slug})
    });
    assert.equal(response.status,status);
    assert.equal(response.headers.get('cache-control'),'no-store');
    return response.json();
  }
  assert.deepEqual(await history('invalid',sessions[0].slug,401),{error:'Unavailable'});
  const start=performance.now();
  const results=await Promise.allSettled(sessions.map(async({idToken,slug,id,total})=>{
    const result=await history(idToken,slug,200);
    assert.equal(result.slug,slug);
    assert.equal(result.history.length,1);
    assert.equal(result.history[0].id,id);
    assert.equal(result.history[0].total,total);
    assert.ok(!Object.hasOwn(result.history[0],'customer')&&!Object.hasOwn(result.history[0],'costs'));
  }));
  const elapsedMs=Math.round(performance.now()-start);
  const failure=results.find(result=>result.status==='rejected');
  if(failure)throw failure.reason;
  for(let i=0;i<sessions.length;i++){
    const other=sessions[(i+1)%sessions.length];
    const result=await history(sessions[i].idToken,other.slug,200);
    assert.equal(result.slug,other.slug);
    assert.ok(Array.isArray(result.history)&&result.history.length===0);
  }
  return {sessions:sessions.length,elapsedMs,crossShopChecks:sessions.length};
}
async function measure(db,auth){
  localOnly();
  const run=randomUUID(),now=Date.now();
  const shops=Array.from({length:stores},(_,index)=>{
    const owner='fixture-'+run+'-'+index,slug='test-'+digest(owner).slice(0,32);
    return {owner,slug,ref:db.collection('previewBusinesses').doc(slug)};
  });
  const shoppers=Array.from({length:users},(_,index)=>{
    const uid='customer-'+run+'-'+index;
    return {uid,id:digest(uid),shop:shops[index%stores],total:1000+index};
  });
  // Create-only writes in the disposable demo project. Exclude fixture setup from timings.
  for(const {owner,slug,ref} of shops){
    const batch=db.batch(),privateData=ref.collection('privatePreview');
    batch.create(ref,{syntheticOwner:owner,business:{slug,name:slug,published:true,acceptingBookings:false}});
    batch.create(privateData.doc('subscription'),startTrial(null,slug,now));
    batch.create(privateData.doc('shop'),{owner,business:slug,synthetic:true,listed:true,revision:0,products:[]});
    for(const user of shoppers.filter(u=>u.shop.slug===slug)){
      batch.create(ref.collection('practiceOrders').doc(user.id),{customer:user.uid,
        status:'pending',total:user.total,createdAt:now,method:'collection',
        lines:[{name:'Sample',quantity:1,price:user.total}],costs:{internal:10}});
    }
    await batch.commit();
  }
  const times=[];
  let cursor=0,active=0,peak=0;
  async function worker(){
    while(cursor<users){
      const user=shoppers[cursor++];
      const actor={uid:user.uid,firebase:{sign_in_provider:'password'}};
      const started=performance.now();
      peak=Math.max(peak,++active);
      const {status,body}=await access(db,{slug:user.shop.slug,action:'history'},actor);
      times.push(performance.now()-started);
      active--;
      assert.equal(status,200);
      assert.equal(body.slug,user.shop.slug);
      assert.equal(body.synthetic,true);
      assert.equal(body.acceptingOrders,false);
      assert.equal(body.history.length,1);
      const [order]=body.history;
      assert.equal(order.id,user.id);
      assert.equal(order.total,user.total);
      assert.ok(!Object.hasOwn(order,'customer')&&!Object.hasOwn(order,'costs'));
    }
  }
  const start=performance.now();
  const results=await Promise.allSettled(Array.from({length:limit},worker));
  const elapsed=performance.now()-start;
  const failed=results.find(r=>r.status==='rejected');
  if(failed)throw failed.reason;
  assert.equal(times.length,users);
  assert.equal(peak,limit);
  for(let i=0;i<stores;i++){
    const other=shops[(i+1)%stores];
    const response=await access(db,{slug:other.slug,action:'history'},
      {uid:shoppers[i].uid,firebase:{sign_in_provider:'password'}});
    assert.equal(response.status,200);
    assert.deepEqual(response.body.history,[]);
  }
  times.sort((a,b)=>a-b);
  const quantile=q=>Number(times[Math.ceil(q*times.length)-1].toFixed(2));
  const routes=auth?await measureRoutes(auth,shoppers):undefined;
  return {routes,users,stores,peak,crossShopChecks:stores,elapsedMs:Math.round(elapsed),
    readsPerSecond:Math.round(users*1000/elapsed),p50Ms:quantile(.5),p95Ms:quantile(.95),p99Ms:quantile(.99)};
}
module.exports={measure};

if(require.main===module){
  localOnly();
  const {initializeApp,deleteApp}=require('firebase-admin/app');
  const {getFirestore}=require('firebase-admin/firestore');
  const app=initializeApp({projectId:project});
  const {getAuth}=require('firebase-admin/auth');
  measure(getFirestore(app),getAuth(app)).then(metrics=>console.log('SHOP_HISTORY_EMULATOR',JSON.stringify(metrics)))
    .finally(()=>deleteApp(app)).catch(error=>{console.error('Capacity check failed',error.name,error.code,error.stack?.split('\n').find(line=>line.includes('shop-history-capacity.cjs:')));process.exitCode=1;});
}
