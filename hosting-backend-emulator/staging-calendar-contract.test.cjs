const {test}=require('node:test'),assert=require('node:assert/strict'),{createHash}=require('node:crypto');
const {inspect,projectCalendar,entry}=require('./staging-calendar-contract.cjs');
const request={projectId:'boustio-staging',origin:'https://boustio-staging.web.app',method:'GET',path:'/api/business-setup?calendar=1'};
const session={projectId:'boustio-staging',uid:'synthetic-owner',verified:true,revoked:false,expiresAt:200,provider:'password',emailVerified:true};
const slug='test-'+createHash('sha256').update(session.uid).digest('hex').slice(0,32);
const setup={owner:session.uid,completed:true},catalogue={syntheticOwner:session.uid,business:{slug,acceptingBookings:false}};
const row={id:'synthetic-1',slug,synthetic:true,date:'2027-01-04',start:'09:00',end:'09:30',service:'Haircut',staff:'Test professional',status:'confirmed',revision:0,privateNote:'never expose'};
const read=(rows=[row],s=session,b=catalogue)=>projectCalendar(request,s,100,setup,b,rows);
test('only exact staging read route',()=>{assert.equal(inspect(request,session,100),200);for(const change of [{projectId:'salonbook-pro-ad5ff'},{origin:'http://boustio-staging.web.app'},{method:'POST'},{path:request.path+'&slug=other'},{body:{}}])assert.equal(inspect({...request,...change},session,100),400)});
test('reject missing, expired, revoked and foreign sessions',()=>{for(const s of [null,{...session,expiresAt:100},{...session,revoked:true},{...session,verified:false},{...session,projectId:'other'}])assert.equal(inspect(request,s,100),401);for(const s of [{...session,provider:'anonymous'},{...session,emailVerified:false},{...session,business:'other'}])assert.equal(inspect(request,s,100),403)});
test('owner isolation and minimal response',()=>{const result=read();assert.equal(result.status,200);assert.equal(result.body.appointments.length,1);assert.equal(Object.hasOwn(result.body.appointments[0],'privateNote'),false);assert.equal(read([row],{...session,uid:'other'}).status,404);assert.equal(read([row],session,{...catalogue,business:{slug,acceptingBookings:true}}).status,404)});
test('fail closed for duplicate, foreign or malformed rows',()=>{for(const rows of [[row,row],[{...row,slug:'other'}],[{...row,synthetic:false}],[{...row,revision:-1}],Array(501).fill(row)])assert.equal(read(rows).status,503)});
test('lifecycle snapshots and disabled entry',()=>{assert.deepEqual(read([]).body.appointments,[]);assert.equal(read([{...row,start:'10:00',end:'10:30',revision:1}]).body.appointments[0].start,'10:00');assert.equal(read([{...row,status:'cancelled',revision:2}]).body.appointments[0].status,'cancelled');assert.equal(entry().status,503)});

test('calendar rejects invalid dates and reversed intervals without returning partial results',()=>{
 for(const change of [{date:'2027-02-29'},{date:'2027-04-31'},{date:'2027-1-04'},
   {start:'9:00'},{start:'09:60'},{end:'24:00'},{end:'09:00'},{start:'10:00'}]){
  assert.deepEqual(read([row,{...row,id:'other',...change}]),{status:503});
 }
 const leapDay={...row,date:'2028-02-29',start:'23:30',end:'23:59'};
 assert.equal(read([leapDay]).body.appointments[0].date,leapDay.date);
});

test('calendar text accepted for delivery is readable by Android',()=>{
 for(const change of [{id:'x'.repeat(161)},{id:' '},{service:'\u2003'},
                      {staff:'\t'},{service:'Cut\nColour'},{staff:'A\u0085B'}]){
  assert.deepEqual(read([row,{...row,id:'other',...change}]),{status:503});
 }
 const label='Cut & Colour · Zoë';
 assert.equal(read([{...row,service:label}]).body.appointments[0].service,label);
});

test('broken calendar characters never replace a valid appointment on Android',()=>{
 for(const field of ['id','service','staff']){
  for(const value of ['a\ud83d','\udcc5a']){
   assert.deepEqual(read([row,{...row,id:'other',[field]:value}]),{status:503});
  }
 }
 const service='a'.repeat(158)+'📅';
 assert.equal(read([{...row,service}]).body.appointments[0].service,service);
});
