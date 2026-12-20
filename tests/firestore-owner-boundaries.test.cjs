'use strict';
const assert=require('node:assert/strict');
const {test}=require('node:test');

const projectId=process.env.GCLOUD_PROJECT;
const observed=projectId==='demo-g3-default';
const candidate=observed||projectId==='demo-boustio-g3-candidate';
const host='127.0.0.1', port=8080;
if((!candidate && projectId!=='demo-boustio-g3') || process.env.FIRESTORE_EMULATOR_HOST!==host+':'+port){
 throw Error('Dedicated local rules emulator required');
}
const {checkRules,observedRules}=require('./firestore-rule-evidence.cjs');
checkRules(observed?'demo-boustio-g3-candidate':projectId);
const extra=observed?{rules:observedRules(projectId)}:{};
if(observed)console.log(projectId,require('node:crypto').createHash('sha256').update(extra.rules).digest('hex'));
const {initializeTestEnvironment}=require('@firebase/rules-unit-testing');
const {collection,doc,getDocFromServer,getDocsFromServer,setDoc,updateDoc,deleteDoc,
 serverTimestamp,writeBatch,setLogLevel}=require('firebase/firestore');
setLogLevel('silent');
const owner='fixture-a', other='fixture-b';
const profile='users/'+owner+'/clientProfiles/'+ 'a'.repeat(64);
const root='businesses/'+owner+'/';
const privatePaths=[
 root+'appointments/visit',root+'conversations/thread',root+'conversations/thread/messages/message'
];
const otherPrivatePaths=privatePaths.map(path=>path.replace(root,'businesses/'+other+'/'));
const internalPaths=[root+'bookingLocks/slot',root+'bookingRequests/request',root+'migrations/android-bookings-v1'];
const published='publicBusinesses/visible',draft='publicBusinesses/draft';
const read=(db,path)=>getDocFromServer(doc(db,path));
const list=(db,path)=>getDocsFromServer(collection(db,path));
const denied=promise=>assert.rejects(promise,err=>err.code==='permission-denied');
const contact=()=>({name:'Practice client',phone:'',email:'',notes:'',schemaVersion:1,updatedAt:serverTimestamp()});

async function snapshot(env,paths){
 const result={};
 await env.withSecurityRulesDisabled(async context=>{
  const db=context.firestore();
  for(const path of new Set(paths.map(p=>p.slice(0,p.lastIndexOf('/'))))){
   const rows=await list(db,path);
   result[path]=rows.docs.map(row=>[row.id,row.data()]);
  }
 });
 const actual=Object.entries(result).flatMap(([parent,rows])=>rows.map(([id])=>parent+'/'+id));
 assert.deepEqual(actual.sort(),[...paths].sort());
 return result;
}

test('client rules isolate synthetic owners and preserve records after rejected operations',async t=>{
 const env=await initializeTestEnvironment({projectId,firestore:{host,port,...extra}});
 t.after(()=>env.cleanup());
 const verified=env.authenticatedContext(owner,{email_verified:true}).firestore();
 const foreign=env.authenticatedContext(other,{email_verified:true}).firestore();
 const pending=env.authenticatedContext(owner,{email_verified:false}).firestore();
 const guest=env.unauthenticatedContext().firestore();
 const fixtures=[...privatePaths,...otherPrivatePaths,...internalPaths,published,draft];
 await env.withSecurityRulesDisabled(async context=>{
  const db=context.firestore();
  for(const path of fixtures){
   const marker=privatePaths.includes(path)?'A':otherPrivatePaths.includes(path)?'B':null;
   await setDoc(doc(db,path),{published:path===published,fixture:true,marker});
  }
 });

 await t.test('verified owner can create and update a private profile and read own schedule',async()=>{
  await setDoc(doc(verified,profile),contact());
  await updateDoc(doc(verified,profile),{notes:'Synthetic update',updatedAt:serverTimestamp()});
  assert.equal((await read(verified,profile)).data().notes,'Synthetic update');
  for(const path of privatePaths){
   assert.equal((await read(verified,path)).data().fixture,true);
   assert.equal((await list(verified,path.slice(0,path.lastIndexOf('/')))).size,1);
  }
 });
 const secondProfile='users/'+other+'/clientProfiles/'+'a'.repeat(64);
 await setDoc(doc(foreign,secondProfile),contact());
 const paths=[...fixtures,profile,secondProfile];
 const before=await snapshot(env,paths);
 await t.test('both owners read distinct appointments and messages with matching document IDs',async()=>{
  for(const [db,ownPaths,marker] of [[verified,privatePaths,'A'],[foreign,otherPrivatePaths,'B']]){
   for(const path of ownPaths){
    const [record,rows]=await Promise.all([read(db,path),list(db,path.slice(0,path.lastIndexOf('/')))]);
    assert.equal(record.data().marker,marker);
    assert.deepEqual(rows.docs.map(row=>[row.ref.path,row.data()]),[[path,record.data()]]);
   }
  }
  assert.deepEqual(await snapshot(env,paths),before);
 });
 await t.test('foreign, unverified and anonymous clients cannot read, list or alter owner records',async()=>{
  for(const db of [foreign,pending,guest]){
   for(const path of [profile,...privatePaths]){
    const parent=path.slice(0,path.lastIndexOf('/'));
    await denied(read(db,path));
    await denied(list(db,parent));
    await denied(setDoc(doc(db,parent+'/'+(path===profile?'b'.repeat(64):'other')),path===profile?contact():{fixture:true}));
    await denied(updateDoc(doc(db,path),path===profile?{notes:'Rejected',updatedAt:serverTimestamp()}:{fixture:false}));
    await denied(deleteDoc(doc(db,path)));
   }
  }
 });
 await t.test('owner cannot enumerate profiles or directly write trusted booking and message records',async()=>{
  await denied(list(verified,'users/'+owner+'/clientProfiles'));
  await denied(deleteDoc(doc(verified,profile)));
  for(const path of [...privatePaths,...internalPaths]){
   if(internalPaths.includes(path))await denied(read(verified,path));
   await denied(setDoc(doc(verified,path+'-new'),{fixture:true}));
   await denied(updateDoc(doc(verified,path),{fixture:false}));
   await denied(deleteDoc(doc(verified,path)));
  }
 });
 await t.test('a mixed owner batch rolls back both profile edits in either order',async()=>{
  const update=()=>({notes:'Synthetic batch update',updatedAt:serverTimestamp()});
  for(const [db,own,unrelated] of [[verified,profile,secondProfile],[foreign,secondProfile,profile]]){
   for(const targets of [[own,unrelated],[unrelated,own]]){
    const batch=writeBatch(db);
    for(const path of targets)batch.update(doc(db,path),update());
    await denied(batch.commit());
    assert.deepEqual(await snapshot(env,paths),before);
   }
  }
 });
 await t.test('a profile edit cannot partially commit with a trusted appointment or message edit',async()=>{
  for(const [db,own,records] of [[verified,profile,privatePaths],[foreign,secondProfile,otherPrivatePaths]]){
   for(const path of records){
    for(const targets of [[own,path],[path,own]]){
     const batch=writeBatch(db);
     for(const target of targets){
      batch.update(doc(db,target),target===own
       ?{notes:'Synthetic batch update',updatedAt:serverTimestamp()}
       :{fixture:false});
     }
     await denied(batch.commit());
     assert.deepEqual(await snapshot(env,paths),before);
    }
   }
  }
 });
 await t.test('public directory permits published document reads only',async()=>{
  assert.equal((await read(guest,published)).data().published,true);
  await denied(read(guest,draft));
  await denied(list(guest,'publicBusinesses'));
  await denied(updateDoc(doc(verified,draft),{published:true}));
 });
 assert.deepEqual(await snapshot(env,paths),before);
 await t.test('each owner can retry their own profile edit alone after a rejected batch',async()=>{
  for(const [db,own,peer,otherPath] of [[verified,profile,foreign,secondProfile],[foreign,secondProfile,verified,profile]]){
   const untouched=(await read(peer,otherPath)).data();
   const batch=writeBatch(db);
   batch.update(doc(db,own),{notes:'Synthetic batch update',updatedAt:serverTimestamp()});
   await batch.commit();
   assert.equal((await read(db,own)).data().notes,'Synthetic batch update');
   assert.deepEqual((await read(peer,otherPath)).data(),untouched);
  }
 });
 await t.test('concurrent permitted edits change only the two intended profiles',async()=>{
  const expected=await snapshot(env,paths);
  const edits=[[verified,profile,'First synthetic edit'],[foreign,secondProfile,'Second synthetic edit']];
  await Promise.all(edits.map(([db,path,notes])=>updateDoc(doc(db,path),{notes,updatedAt:serverTimestamp()})));
  for(const [db,path,notes] of edits){
   const current=(await read(db,path)).data();
   const original=expected[path.slice(0,path.lastIndexOf('/'))][0][1];
   assert.ok(current.updatedAt.toMillis()>=original.updatedAt.toMillis());
   original.updatedAt=current.updatedAt;
   original.notes=notes;
   assert.deepEqual(current,original);
  }
  assert.deepEqual(await snapshot(env,paths),expected);
 });
});

if(candidate)test('a queued legacy sync crossing migration leaves backup and bookings intact',async t=>{
 const env=await initializeTestEnvironment({projectId,firestore:{host,port,...extra}});
 t.after(()=>env.cleanup());
 const uid='fixture-migration';
 const db=env.authenticatedContext(uid,{email_verified:true}).firestore();
 const backup=doc(db,'users/'+uid+'/backups/latest');
 const bookings=doc(db,'users/'+uid+'/liveData/bookings');
 const mode='businesses/'+uid+'/settings/bookingMode';
 const marker='businesses/'+uid+'/migrations/android-bookings-v1';
 const setFixture=(path,data)=>env.withSecurityRulesDisabled(async context=>{
  await setDoc(doc(context.firestore(),path),data);
 });
 const envelope={bookings:'[]',services:'[]',staff:'[]',schemaVersion:1};
 const live={json:'[]',schemaVersion:1,updatedAt:serverTimestamp()};
 await setDoc(backup,envelope);
 await denied(setDoc(bookings,live));
 await setFixture(mode,{mode:'legacy'});
 await setDoc(bookings,live);
 const queued=writeBatch(db);
 const next={...envelope,bookings:'[{"id":"synthetic"}]'};
 queued.set(backup,next);
 queued.set(bookings,{...live,json:next.bookings});
 await setFixture(marker,{complete:true});
 const paths=[backup.path,bookings.path,mode,marker];
 const before=await snapshot(env,paths);
 await denied(queued.commit());
 assert.deepEqual(await snapshot(env,paths),before);
 await setDoc(backup,next);
 const expected={...before,[backup.parent.path]:[['latest',next]]};
 assert.deepEqual(await snapshot(env,paths),expected);
});
