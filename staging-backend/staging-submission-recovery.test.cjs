const {test}=require('node:test');
const a=require('node:assert/strict');
const {createSubmission}=require('../website/book/staging-submission.js');
const selection={date:'2027-01-01',start:'10:00',serviceId:'s',staffId:'t'};
const token='abc.def.ghi', appointmentId='a'.repeat(64);
const confirmation=()=>({ok:true,json:async()=>({synthetic:true,acceptingBookings:false,appointmentId})});
const client=(fetcher,approved=true)=>createSubmission({approved,origin:'https://boustio-staging.web.app',fetcher,makeId:()=> 'request-1'});
test('lost response retries the same transaction identity and blocks changed selection',async()=>{
 const requests=[];
 const submit=client(async(url,options)=>{
  a.equal(url,'/api/synthetic-booking');
  requests.push(JSON.parse(options.body));
  if(requests.length===1)throw Error('connection interrupted');
  return confirmation();
 });
 await a.rejects(submit(selection,token));
 await a.rejects(submit({...selection,start:'11:00'},token),/Resolve pending/);
 a.equal(await submit(selection,token),appointmentId);
 a.deepEqual(requests[0],requests[1]);
});
test('concurrent submission cannot issue a second request',async()=>{
 let release,calls=0;
 const submit=client(async()=>{calls++;await new Promise(r=>{release=r;});return confirmation();});
 const first=submit(selection,token);
 await a.rejects(submit(selection,token),/Submission pending/);
 release();
 a.equal(await first,appointmentId);
 a.equal(calls,1);
});
test('disabled and unauthenticated clients never invoke transport',async()=>{
 const transport=async()=>{a.fail('Unexpected transport');};
 await a.rejects(client(transport,false)(selection,token),/Staging unavailable/);
 await a.rejects(client(transport)(selection,'invalid'),/Sign in required/);
});
