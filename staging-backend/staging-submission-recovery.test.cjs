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

const {bindForm}=require('../website/book/staging-form.js');
function formFixture(){
 const user={uid:'E5sYhpGqSbbUERwRm72GGP8LA0o2',emailVerified:true,getIdToken:async refresh=>{a.equal(refresh,true);return token;}};
 const identity={currentUser:user};
 const elements={booking:{addEventListener(name,fn){a.equal(name,'submit');this.submit=fn;}},status:{},submit:{},service:{value:'s'},staff:{value:'t'},date:{value:selection.date},start:{value:selection.start}};
 return {user,identity,elements,document:{getElementById:id=>elements[id]},run:()=>elements.booking.submit({preventDefault(){}})};
}
test('session loss during token refresh prevents booking submission',async()=>{
 const f=formFixture();
 f.user.getIdToken=async()=>{f.identity.currentUser=null;return token;};
 bindForm({...f,approved:true,submit:async()=>a.fail('Unexpected submission')});
 await f.run();
 a.match(f.elements.status.textContent,/sign-in required/);
});
test('verification withdrawal during token refresh prevents submission',async()=>{
 const f=formFixture();
 f.user.getIdToken=async()=>{f.user.emailVerified=false;return token;};
 bindForm({...f,approved:true,submit:async()=>a.fail('Unexpected submission')});
 await f.run();
 a.match(f.elements.status.textContent,/sign-in required/);
});
test('session change during successful booking hides reference and prevents repeat',async()=>{
 const f=formFixture();let calls=0;
 bindForm({...f,approved:true,submit:async()=>{calls++;f.identity.currentUser=null;return appointmentId;}});
 await f.run();
 a.match(f.elements.status.textContent,/Session changed/);
 a.ok(!f.elements.status.textContent.includes(appointmentId));
 a.equal(f.elements.submit.disabled,true);
 f.identity.currentUser=f.user;
 await f.run();
 a.equal(calls,1);
});
test('unchanged verified session displays successful booking reference',async()=>{
 const f=formFixture();
 bindForm({...f,approved:true,submit:async(s,t)=>{a.deepEqual(s,selection);a.equal(t,token);return appointmentId;}});
 await f.run();
 a.ok(f.elements.status.textContent.includes(appointmentId));
 a.equal(f.elements.submit.disabled,true);
});

test('invalid website inputs never reach booking transport',async()=>{
 const submit=client(async()=>a.fail('Unexpected transport'));
 for(const invalid of [null,[],{...selection,date:'2027-02-30'},{...selection,start:'24:00'},{...selection,serviceId:'../other'},{...selection,staffId:'x'.repeat(81)},{...selection,serviceId:{id:'s'}}]){
  await a.rejects(submit(invalid,token),/Invalid selection/);
 }
 await a.rejects(submit(selection,'a'.repeat(16400)+'.b.c'),/Sign in required/);
});
test('malformed confirmation preserves request identity for recovery',async()=>{
 const requests=[];
 let result=null;
 const submit=client(async(url,options)=>{requests.push(JSON.parse(options.body));a.equal(options.credentials,'omit');a.equal(options.redirect,'error');a.equal(options.cache,'no-store');return {ok:true,json:async()=>result};});
 for(const invalid of [null,[],{synthetic:true,acceptingBookings:true,appointmentId},{synthetic:true,acceptingBookings:false,appointmentId:'<script>'},{synthetic:true,acceptingBookings:false,appointmentId,extra:true}]){
  result=invalid;await a.rejects(submit(selection,token),/Invalid confirmation/);
 }
 result={synthetic:true,acceptingBookings:false,appointmentId};
 a.equal(await submit(selection,token),appointmentId);
 a.ok(requests.every(r=>r.requestId===requests[0].requestId));
});
test('unapproved account and unverified account cannot submit form',async()=>{
 for(const patch of [{uid:'other-user'},{emailVerified:false}]){
  const f=formFixture();Object.assign(f.user,patch);
  bindForm({...f,approved:true,submit:async()=>a.fail('Unexpected submission')});
  await f.run();a.match(f.elements.status.textContent,/sign-in required/);
 }
});
test('wrong website origin cannot send booking request',async()=>{
 const submit=createSubmission({approved:true,origin:'https://example.invalid',fetcher:async()=>a.fail('Unexpected transport'),makeId:()=> 'request-1'});
 await a.rejects(submit(selection,token),/Staging unavailable/);
});

test('edits during token refresh require a fresh submit before any booking request',async()=>{
 for(const [field,value] of Object.entries({start:'11:00',service:'cut',staff:'other',date:'2027-01-02'})){
  const f=formFixture(),requests=[];
  const submit=client(async(url,options)=>{
   requests.push(JSON.parse(options.body));
   return confirmation();
  });
  bindForm({...f,approved:true,submit});
  const first=f.run();
  f.elements[field].value=value;
  await first;
  a.equal(requests.length,0,field);
  a.match(f.elements.status.textContent,/Selection changed/);
  a.equal(f.elements.submit.disabled,false);
  a.ok(!f.elements[field].disabled);
  await f.run();
  a.equal(requests.length,1);
  const key=({service:'serviceId',staff:'staffId'})[field]||field;
  a.deepEqual(requests[0],{...selection,[key]:value,requestId:'request-1'});
  a.equal(f.elements.submit.disabled,true);
 }
});

test('local selection errors stay editable and correction sends exactly one request',async()=>{
 for(const [field,value] of Object.entries({date:'1999-10-10',start:'25:00',service:'',staff:'!'})){
  const f=formFixture(),requests=[];
  const submit=client(async(url,options)=>{requests.push(JSON.parse(options.body));return confirmation();});
  bindForm({...f,approved:true,submit});
  const input=f.elements[field],original=input.value;
  input.value=value;
  await f.run();
  a.equal(requests.length,0);
  a.ok(!input.disabled,field);
  a.match(f.elements.status.textContent,/Check the appointment/);
  input.value=original;
  await f.run();
  a.deepEqual(requests,[{...selection,requestId:'request-1'}]);
  a.ok(f.elements.submit.disabled);
 }
});

test('lost response keeps fields locked even when transport reports a selection error',async()=>{
 const f=formFixture(),requests=[];
 const submit=client(async(url,options)=>{
  requests.push(JSON.parse(options.body));
  if(requests.length===1)throw Error('Invalid selection');
  return confirmation();
 });
 bindForm({...f,approved:true,submit});
 await f.run();
 a.match(f.elements.status.textContent,/Retry the same selection/);
 for(const key of ['date','start','service','staff'])a.ok(f.elements[key].disabled);
 await f.run();
 a.equal(requests.length,2);
 a.deepEqual(requests[0],requests[1]);
 a.ok(f.elements.submit.disabled);
});
