const {test}=require('node:test'),a=require('node:assert/strict'),{createHash}=require('node:crypto');
const {createSyntheticBooking}=require('./synthetic-booking.cjs');
const uid='E5sYhpGqSbbUERwRm72GGP8LA0o2',slug='test-'+createHash('sha256').update(uid).digest('hex').slice(0,32);
function fixture(){
 const data=new Map(),app={options:{projectId:'boustio-staging'}};
 const claims={uid,sub:uid,aud:'boustio-staging',iss:'https://securetoken.google.com/boustio-staging',exp:200,iat:50,email_verified:true,firebase:{sign_in_provider:'password'}};
 const ref=p=>({path:p,collection:n=>({doc:id=>ref(p+'/'+n+'/'+id)})});
 data.set('syntheticBusinessSetup/'+uid,{details:{}});
 data.set('previewBusinesses/'+slug,{syntheticOwner:uid,syntheticBookingTest:true,business:{slug,acceptingBookings:false},services:[{id:'haircut',durationMinutes:30}],staff:[{id:'staff'}],syntheticTestSlots:['10:00','10:15'].map(start=>({date:'2027-01-01',start,staffId:'staff',serviceId:'haircut'}))});
 const db={projectId:'boustio-staging',collection:n=>({doc:id=>ref(n+'/'+id)}),runTransaction:async fn=>{const writes=new Map();const result=await fn({get:async r=>({exists:data.has(r.path),data:()=>data.get(r.path)}),create:(r,v)=>{a(!data.has(r.path));writes.set(r.path,v);}});for(const [k,v] of writes)data.set(k,v);return result;}};
 const auth={app,verifyIdToken:async(t,revoke)=>{a.equal(revoke,true);return claims;}};
 return {data,claims,book:createSyntheticBooking({db,auth,clock:()=>100,environment:{GCLOUD_PROJECT:'boustio-staging'}})};
}
const req={method:'POST',url:'/api/synthetic-booking',origin:'https://boustio-staging.web.app',authorization:'Bearer abc.def.ghi',body:{date:'2027-01-01',start:'10:00',serviceId:'haircut',staffId:'staff',requestId:'one'}};
test('creates synthetic appointment and idempotent receipt',async()=>{const f=fixture(),r=await f.book(req);a.equal(r.status,200);const size=f.data.size;a.deepEqual(await f.book(req),r);a.equal(f.data.size,size);a.equal(f.data.get('previewBusinesses/'+slug+'/appointments/'+r.body.appointmentId).end,'10:30');});
test('overlap and changed replay rejected without writes',async()=>{const f=fixture();await f.book(req);const size=f.data.size;for(const requestId of ['one','two'])a.equal((await f.book({...req,body:{...req.body,requestId,start:'10:15'}})).status,409);a.equal(f.data.size,size);});
test('foreign owner and unapproved origin rejected',async()=>{const f=fixture();f.claims.uid=f.claims.sub='other';a.equal((await f.book(req)).status,401);a.equal((await f.book({...req,origin:'https://other.example'})).status,403);a.equal(f.data.size,2);});
