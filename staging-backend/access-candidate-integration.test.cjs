const {test}=require('node:test'),assert=require('node:assert/strict'),{createHash}=require('node:crypto');
const {prepare}=require('./access-candidate.cjs');
const {rehearse}=require('../hosting-backend-emulator/staging-http-boundary.cjs');
const {readCalendar}=require('../hosting-backend-emulator/staging-calendar-service.cjs');
const path='/api/business-setup?calendar=1', origin='https://boustio-staging.web.app';
function fixture(){
 let reads=0,issues=0,revoked=false,foreign=false;
 const slug='test-'+createHash('sha256').update('owner').digest('hex').slice(0,32);
 const deps={clock:()=>100,auth:{app:{options:{projectId:'boustio-staging'}},async verifyIdToken(token,check){assert.equal(check,true);if(token!=='user.test.token'||revoked)throw Error('denied');return {aud:'boustio-staging',iss:'https://securetoken.google.com/boustio-staging',uid:'owner',sub:'owner',exp:200,iat:50,email_verified:true,firebase:{sign_in_provider:'password'}};}},store:{projectId:'boustio-staging',async readOwnerSnapshot(uid,s,limit){reads++;assert.equal(uid,'owner');assert.equal(s,slug);assert.equal(limit,501);return {setup:{owner:'owner',completed:true},catalogue:{syntheticOwner:foreign?'other':'owner',business:{slug,acceptingBookings:false}},rows:[{id:'synthetic-1',slug,synthetic:true,date:'2027-01-04',start:'09:00',end:'09:30',service:'Haircut',staff:'Test professional',status:'confirmed',revision:0}]};}}};
 async function run(auth='Bearer user.test.token',revokeAfterGateway=false){
  const forwarded=await prepare({method:'GET',path,authorization:auth},async value=>{try{await deps.auth.verifyIdToken(value.slice(7),true);return true;}catch{return false;}},async()=>{issues++;return 'service.test.token';},'synthetic-audience');
  if(!forwarded)return null;
  assert.equal(forwarded.headers['X-Serverless-Authorization'],'Bearer service.test.token');
  if(revokeAfterGateway)revoked=true;
  return rehearse({method:forwarded.method,url:forwarded.path,origin,authorization:forwarded.headers.Authorization},bearer=>readCalendar({projectId:'boustio-staging',origin,method:'GET',path},bearer,deps));
 }
 return {run,reads:()=>reads,issues:()=>issues,foreign:()=>{foreign=true;}};
}
test('gateway and backend return minimal owner calendar without service credentials',async()=>{const f=fixture(),r=await f.run();assert.equal(r.status,200);assert.equal(r.body.appointments[0].id,'synthetic-1');assert.equal(r.headers['Cache-Control'],'no-store');assert.equal(JSON.stringify(r).includes('service.test.token'),false);assert.equal(f.reads(),1);});
test('invalid user denied before service token or database access',async()=>{const f=fixture();assert.equal(await f.run('Bearer other.test.token'),null);assert.equal(f.issues(),0);assert.equal(f.reads(),0);});
test('revocation between gateway and backend prevents database access',async()=>{const f=fixture();assert.equal((await f.run(undefined,true)).status,401);assert.equal(f.reads(),0);});
test('foreign business snapshot never exposed',async()=>{const f=fixture();f.foreign();const r=await f.run();assert.equal(r.status,404);assert.equal(r.body.appointments,undefined);});
