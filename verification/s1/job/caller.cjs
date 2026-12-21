'use strict';
const host='https://europe-west2-boustio-staging.cloudfunctions.net/';
const origin='https://boustio-staging.web.app';
const calendar=host+'stagingCalendar', writer=host+'stagingBookingWriter';
const demand=ok=>{if(!ok)throw Error('Verification stopped')};
const jwt=v=>typeof v==='string'&&v.length<=16000&&/^[\w-]+\.[\w-]+\.[\w-]+$/.test(v);
function leaseValid(l,ctx,now){
 return !!l && l.session===ctx.session && l.execution===ctx.execution &&
   l.project==='boustio-staging' && l.database==='boustio-synthetic' &&
   l.state==='running' && l.write===ctx.write && [l.start,l.end,l.at,l.ownerAtMs,l.observedMs,now].every(Number.isSafeInteger) &&
   l.start<=l.ownerAtMs && l.ownerAtMs<=l.at && now-l.ownerAtMs<30000 &&
   l.observedMs<=l.at && now-l.observedMs<10000 &&
   l.end-l.start<=900000 && l.start<=l.at && l.at<=now && now-l.at<10000 && now+20000<l.end;
}
async function verify(ctx,{clock,lease,identity,send,report},fixture){
 demand(/^[a-f0-9]{12}$/.test(ctx.session)&&typeof ctx.write==='boolean'&&
   typeof ctx.execution==='string'&&ctx.execution.startsWith('s1-'+ctx.session+'-')&&
   fixture.session===ctx.session && jwt(fixture.valid));
 let reserved=0;
 async function request(label,credential,body,expected){
  const target=body?writer:calendar;
  reserved+=body?2:1; // Includes one internal verifier call per writer request.
  demand(reserved<=12 && (credential===null||jwt(credential)));
  demand(leaseValid(await lease(),ctx,clock()));
  const platform=await identity(target);
  demand(jwt(platform)&&platform!==credential);
  const headers={'X-Serverless-Authorization':'Bearer '+platform,Origin:origin};
  if(credential!==null)headers.Authorization='Bearer '+credential;
  if(body)headers['Content-Type']='application/json';
  demand(leaseValid(await lease(),ctx,clock()));
  const response=await send(target+(body?'/api/synthetic-booking':'/api/business-setup?calendar=1'),
   {method:body?'POST':'GET',redirect:'error',cache:'no-store',signal:AbortSignal.timeout(18000),
    headers,body:body?JSON.stringify(body):undefined});
  demand(response.status===expected && /^application\/json\b/i.test(response.headers.get('content-type')||''));
  const result=await response.json();
  demand(result.acceptingBookings===false);
  const keys=expected===200?(body?"acceptingBookings,appointmentId,synthetic":"acceptingBookings,appointments,synthetic"):"acceptingBookings,error";
  demand(Object.keys(result).sort().join(",")===keys);
  if(expected===200){
   demand(result.synthetic===true);
   if(body)demand(/^[a-f0-9]{64}$/.test(result.appointmentId));
   else demand(Array.isArray(result.appointments)&&result.appointments.length===0);
  }else demand(result.error==='Unavailable' && !result.appointments && !result.appointmentId);
  report({label,status:response.status,reserved});
  return result.appointmentId;
 }
 await request('empty-calendar',fixture.valid,null,200);
 await request('missing',null,null,401);
 const cases=['foreign','expired','revoked','disabled'];
 demand(new Set([fixture.valid,...cases.map(k=>fixture[k])]).size===5);
 for(const key of cases){
  demand(jwt(fixture[key]));
  await request(key,fixture[key],null,401);
 }
 if(ctx.write){
  const b=fixture.booking;
  demand(b && Object.keys(b).sort().join(',')==='date,requestId,serviceId,staffId,start' &&
   b.requestId==='s1-'+ctx.session && /^20\d\d-\d\d-\d\d$/.test(b.date)&&
   /^\d\d:\d\d$/.test(b.start)&&[b.serviceId,b.staffId].every(x=>typeof x==='string'&&/^[\w-]{1,80}$/.test(x)));
  const first=await request('create',fixture.valid,b,200);
  demand(await request('replay',fixture.valid,b,200)===first);
  await request('conflict',fixture.valid,{...b,requestId:b.requestId+'-conflict'},409);
 }
 return reserved;
}
async function main(){
 const env=process.env,session=env.S1_SESSION,execution=env.CLOUD_RUN_EXECUTION;
 demand(/^[a-f0-9]{12}$/.test(session)&&env.CLOUD_RUN_JOB==='s1-'+session &&
   env.CLOUD_RUN_TASK_INDEX==='0'&&env.CLOUD_RUN_TASK_ATTEMPT==='0'&&env.CLOUD_RUN_TASK_COUNT==='1'&&
   !env.GOOGLE_APPLICATION_CREDENTIALS&&!env.FIRESTORE_EMULATOR_HOST&&!env.FIREBASE_AUTH_EMULATOR_HOST);
 const fixture=JSON.parse(require('node:fs').readFileSync('/var/run/s1/fixture.json','utf8'));
 const {GoogleAuth}=require('google-auth-library');
 const auth=new GoogleAuth({scopes:['https://www.googleapis.com/auth/devstorage.read_only']});
 demand(await auth.getProjectId()==='boustio-staging' &&
  (await auth.getCredentials()).client_email==='boustio-staging-s1-caller@boustio-staging.iam.gserviceaccount.com');
 const client=await auth.getClient();
 const lease=async()=> (await client.request({
  url:'https://storage.googleapis.com/storage/v1/b/boustio-staging-s1-'+session+'/o/lease.json?alt=media',
  headers:{'Cache-Control':'no-cache'},timeout:3000,retry:false,responseType:'json'})).data;
 // Allow the independent operator to bind the first execution. No application
 // request is sent during cold start. Never retry an invalid or stale lease.
 for(let attempt=0;attempt<15;attempt++){
  try{await lease();break}
  catch(error){
   if(error.response?.status!==404||attempt===14)throw error;
   await new Promise(resolve=>setTimeout(resolve,2000));
  }
 }
 const identity=async target=>(await auth.getIdTokenClient(target)).idTokenProvider.fetchIdToken(target);
 await verify({session,execution,write:fixture.write},{clock:Date.now,lease,identity,send:fetch,
   report:summary=>console.log(JSON.stringify(summary))},fixture);
 console.log('S1 observations complete. Separate reconciliation required.');
}
module.exports={verify,leaseValid};
if(require.main===module)main().catch(()=>{console.error('S1 stopped. No retry.');process.exitCode=1});
