const {test,before,after}=require('node:test');
const a=require('node:assert/strict');
const {initializeTestEnvironment}=require('@firebase/rules-unit-testing');
const {migrateRoute}=require('../../security/launch-route-migration.cjs');
const projectId='demo-boustio-launch-migration';
let env;
before(async()=>{if(process.env.GCLOUD_PROJECT!==projectId||!/^127\.0\.0\.1:\d+$/.test(process.env.FIRESTORE_EMULATOR_HOST||''))throw Error('EMULATOR_ONLY');env=await initializeTestEnvironment({projectId,firestore:{rules:'rules_version = "2"; service cloud.firestore { match /databases/{database}/documents { match /{doc=**} { allow read, write: if false; } } }'}})});
after(async()=>{if(env)await env.cleanup()});
const id=n=>'pub_'+n.repeat(32);
const auth=uid=>({uid,token:{email_verified:true}});
async function seed(db,uid,pid,slug){await db.doc('owners/'+uid).set({uid,publicId:pid,consent:{publish:true},profile:{businessId:uid,name:'Demo Salon',slug,category:'Hair',phone:'PRIVATE'}});await db.doc('bindings/'+pid).set({uid})}
function adapter(db,fail=false){return {runTransaction:f=>db.runTransaction(t=>f({getOwner:async u=>(await t.get(db.doc('owners/'+u))).data(),getPublic:async p=>(await t.get(db.doc('publicBusinesses/'+p))).data(),getRoute:async s=>(await t.get(db.doc('routes/'+s))).data(),getBinding:async p=>(await t.get(db.doc('bindings/'+p))).data()?.uid,setPublic:async(p,v)=>{t.set(db.doc('publicBusinesses/'+p),v)},setRoute:async(s,v)=>{if(fail)throw Error('INJECTED_FAILURE');t.set(db.doc('routes/'+s),v)},deletePublic:async p=>{t.delete(db.doc('publicBusinesses/'+p))}}))}}

async function legacy(db,u,p,slug){await seed(db,u,p,slug);await db.doc('routes/'+slug).set({businessId:u});await db.doc('publicBusinesses/'+u).set({businessId:u,slug,published:true});await db.doc('privateAppointments/'+u).set({marker:'unchanged'})}
test('atomic migration preserves slug and private fixture',async()=>env.withSecurityRulesDisabled(async ctx=>{const db=ctx.firestore();await legacy(db,'a',id('a'),'legacy-a');await migrateRoute({db:adapter(db),auth:auth('a')});a.equal((await db.doc('routes/legacy-a').get()).data().publicId,id('a'));a.equal((await db.doc('publicBusinesses/a').get()).exists,false);a.equal((await db.doc('publicBusinesses/'+id('a')).get()).data().acceptingBookings,false);a.equal((await db.doc('privateAppointments/a').get()).data().marker,'unchanged')}));
test('injected failure retains old route and profile',async()=>env.withSecurityRulesDisabled(async ctx=>{const db=ctx.firestore();await legacy(db,'b',id('b'),'legacy-b');await a.rejects(migrateRoute({db:adapter(db,true),auth:auth('b')}),/INJECTED_FAILURE/);a.equal((await db.doc('routes/legacy-b').get()).data().businessId,'b');a.equal((await db.doc('publicBusinesses/b').get()).exists,true);a.equal((await db.doc('publicBusinesses/'+id('b')).get()).exists,false);await migrateRoute({db:adapter(db),auth:auth('b')})}));
test('concurrent migration is idempotent',async()=>env.withSecurityRulesDisabled(async ctx=>{const db=ctx.firestore();await legacy(db,'c',id('c'),'legacy-c');const results=await Promise.all([1,2].map(()=>migrateRoute({db:adapter(db),auth:auth('c')})));a.equal(results.filter(r=>r.alreadyMigrated).length,1);a.equal((await db.doc('routes/legacy-c').get()).data().publicId,id('c'))}));
