const {test}=require('node:test'),assert=require('node:assert/strict'),{createHash}=require('node:crypto');
const {createStore}=require('./staging-firestore-adapter.cjs');
const uid='owner',slug='test-'+createHash('sha256').update(uid).digest('hex').slice(0,32);
function fixture(snapshot){
 const paths=[],app={options:{projectId:'boustio-staging'}};
 const data={['syntheticBusinessSetup/'+uid]:{details:{service:'Haircut'}},['previewBusinesses/'+slug]:{syntheticOwner:uid,business:{slug,acceptingBookings:false},services:[{id:'s',name:'Haircut'}],staff:[{id:'p',name:'Professional'}]}};
 const rows=[{id:'a',data:()=>({synthetic:true,date:'2027-01-04',start:'09:00',end:'09:30',status:'confirmed',revision:0,serviceId:'s',staffId:'p',privateNote:'hidden'})}];
 const ref=p=>({path:p,doc:id=>ref(p+'/'+id),collection:id=>ref(p+'/'+id),limit:n=>{assert.equal(n,501);return ref(p)}});
 const db={projectId:'boustio-staging',databaseId:'boustio-synthetic',collection:ref,async runTransaction(fn,options){assert.equal(options.readOnly,true);return fn({async get(r){paths.push(r.path);return r.path.endsWith('/appointments')?(snapshot??{size:rows.length,docs:rows}):{data:()=>data[r.path]};}})}};
 return {app,db,data,rows,paths};
}
test('one read-only owner snapshot, minimal fields',async()=>{const f=fixture(),s=createStore(f.db,f.app);const r=await s.readOwnerSnapshot(uid,slug,501);assert.equal(r.rows[0].service,'Haircut');assert.equal(r.rows[0].privateNote,undefined);assert.deepEqual(f.paths,['syntheticBusinessSetup/'+uid,'previewBusinesses/'+slug,'previewBusinesses/'+slug+'/appointments'])});
test('wrong project and scope rejected before reads',async()=>{const f=fixture();assert.throws(()=>createStore({...f.db,projectId:'salonbook-pro-ad5ff'},f.app));await assert.rejects(createStore(f.db,f.app).readOwnerSnapshot(uid,'other',501));assert.equal(f.paths.length,0)});
test('foreign business prevents appointment reads',async()=>{const f=fixture();f.data['previewBusinesses/'+slug].syntheticOwner='other';assert.equal(await createStore(f.db,f.app).readOwnerSnapshot(uid,slug,501),null);assert.equal(f.paths.length,2)});
test('reject non-synthetic and oversized results',async()=>{const f=fixture();f.rows[0].data=()=>({synthetic:false});await assert.rejects(createStore(f.db,f.app).readOwnerSnapshot(uid,slug,501));f.rows.push(...Array(500).fill(f.rows[0]));await assert.rejects(createStore(f.db,f.app).readOwnerSnapshot(uid,slug,501))});

test('reported calendar size must match the documents before projecting appointments',async()=>{
 const {rows}=fixture();
 for(const snapshot of [{size:0,docs:rows},{size:2,docs:rows},{size:1,docs:Array(1)},{size:1,docs:null}]){
  const f=fixture(snapshot);
  await assert.rejects(createStore(f.db,f.app).readOwnerSnapshot(uid,slug,501),/Incomplete calendar/);
 }
});

test('missing service or staff IDs cannot join an appointment to an unnamed catalogue key',async()=>{
 for(const [field,list] of [['serviceId','services'],['staffId','staff']]){
  for(const id of [undefined,null,'','   ',42]){
   const f=fixture(),appointment=f.rows[0].data();
   f.data['previewBusinesses/'+slug][list][0].id=id;
   f.rows[0].data=()=>({...appointment,[field]:id});
   await assert.rejects(createStore(f.db,f.app).readOwnerSnapshot(uid,slug,501),/catalogue ID/);
  }
 }
});
