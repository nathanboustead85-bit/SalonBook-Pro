const {test}=require('node:test');const a=require('node:assert/strict');const {resolveRoute}=require('../security/release-route-resolver.cjs');
const id='pub_'+'a'.repeat(32),slug='demo-salon',profile={businessId:id,slug,published:true,schemaVersion:1,name:'Demo Salon',privateEmail:'secret'};
const db=(route,p=profile)=>({runTransaction:f=>f({getRoute:async()=>route,getPublic:async()=>p})});
test('migrated slug returns minimal safe response',async()=>a.deepEqual(await resolveRoute(db({publicId:id}),slug),{slug,name:'Demo Salon',acceptingBookings:false}));
test('legacy UID never returned',async()=>a.equal(await resolveRoute(db({businessId:'owner-uid'}),slug),null));
test('mixed mapping denied',async()=>a.equal(await resolveRoute(db({publicId:id,businessId:'owner'}),slug),null));
test('unpublished and mismatched records denied',async()=>{for(const p of [{...profile,published:false},{...profile,slug:'other'},{...profile,businessId:'other'}])a.equal(await resolveRoute(db({publicId:id},p),slug),null)});
test('invalid and missing routes denied',async()=>{a.equal(await resolveRoute(db(null),slug),null);a.equal(await resolveRoute(db({publicId:id}),'../private'),null)});
