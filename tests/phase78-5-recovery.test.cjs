'use strict';
const {test}=require('node:test'),a=require('node:assert/strict'),{createHash}=require('node:crypto');
const {validateBackup}=require('../sync/migration-backup.cjs');
const {requireExplicitWriteAuthorization}=require('../security/phase526-backup-safety.cjs');
const fixture={schemaVersion:1,businessId:'demo-boustio',appointments:[{id:'fictional-a',customerId:'fictional-c'}],customers:[{id:'fictional-c'}]};
const raw=JSON.stringify(fixture),hash=s=>createHash('sha256').update(s).digest('hex'),trusted=hash(raw);
test('synthetic backup survives local serialization and round trip',()=>{const restored=JSON.parse(raw);a.deepEqual(restored,fixture);a.equal(validateBackup(JSON.stringify(restored),trusted,'demo-boustio').appointmentCount,1)});
test('corrupt or truncated backup rejected',()=>{for(const s of [raw.slice(0,-1),raw.replace('fictional-a','fictional-b')])a.throws(()=>validateBackup(s,trusted,'demo-boustio'),/integrity/)});
test('cross business restore rejected',()=>a.throws(()=>validateBackup(raw,trusted,'other-demo'),/scope/));
test('even confirmed restore cannot authorize real writes',()=>a.equal(requireExplicitWriteAuthorization({requestedUid:'fictional',currentUid:'fictional',verified:true,confirmed:true,sourceVersion:1}).allowed,false));

test('rehearsal reconciles customer links even when digest and counts match',()=>{
  const {rehearseRecovery}=require('../sync/migration-recovery.cjs');
  const businessId='demo-boustio';
  const identity={verified:true,uid:businessId};
  const appointment={id:'fictional-visit',businessId,staffId:'fictional-staff',
    date:'2027-01-08',startMinute:540,endMinute:570,status:'confirmed'};
  function check(row){
    const source=JSON.stringify({schemaVersion:1,businessId,appointments:[row],
      customers:[{id:'fictional-client',businessId}]});
    const digest=hash(source);
    const checkpoint={businessId,digest,sourceRevision:3,appointmentCount:1,customerCount:1};
    return rehearseRecovery(identity,businessId,source,checkpoint,{revision:3,digest});
  }
  for(const status of ['confirmed','completed','cancelled']){
    const visit={...appointment,status};
    for(const customerId of ['missing-client',visit.id,'',42,null]){
      a.throws(()=>check({...visit,customerId}),/Invalid customer reference/);
    }
    for(const row of [visit,{...visit,customerId:'fictional-client'}]){
      a.deepEqual(check(row),{state:'rehearsal-passed',migrationAllowed:false,restoreAllowed:false,writes:0});
    }
  }
});

test('compare a synthetic recovery export by identity without depending on record order',()=>{
 const {compareRecoveredExport}=require('../sync/migration-recovery.cjs');
 const businessId='demo-boustio',identity={uid:businessId,verified:true};
 const customers=['first','second'].map(id=>({businessId,id,profile:{label:id}}));
 const appointments=customers.map(({id},i)=>({businessId,id:'visit-'+i,customerId:id,
   status:'confirmed',date:'2027-01-08',staffId:'stylist',startMinute:540+30*i,endMinute:570+30*i}));
 const original={schemaVersion:1,businessId,customers,appointments};
 const source=JSON.stringify(original),digest=hash(source);
 const checkpoint={businessId,digest,sourceRevision:4,appointmentCount:2,customerCount:2};
 const current={revision:4,digest};
 function compare(data,live=current,actor=identity){
  const exported=JSON.stringify(data);
  return compareRecoveredExport(actor,businessId,source,checkpoint,live,exported,hash(exported));
 }
 const reordered={...original,customers:[...customers].reverse(),appointments:[...appointments].reverse()};
 a.deepEqual(compare(reordered),{state:'export-matched',migrationAllowed:false,restoreAllowed:false,writes:0});
 a.throws(()=>compare(original,{...current,revision:5}),/Source changed/);
 a.throws(()=>compare(original,current,{...identity,verified:false}),/Denied/);
 a.throws(()=>compareRecoveredExport(identity,businessId,source,checkpoint,current,
   JSON.stringify(reordered),digest),/integrity/);
 for(const change of [
  data=>{data.services=[{id:'unexpected'}]},
  data=>{data.appointments[0].customerId='second';data.appointments[1].customerId='first'},
  data=>{delete data.appointments[1].customerId},
  data=>{data.appointments[0].status='cancelled'},
  data=>{data.appointments[1].id='replacement'},
  data=>{data.customers[0].profile.label='changed'},
  data=>{data.customers[0].businessId='other'},
  data=>{data.appointments.pop()},
  data=>{data.customers[1]=data.customers[0]},
  data=>{data.appointments[0].startMinute=539}
 ]){
  const copy=JSON.parse(source);
  change(copy);
  a.throws(()=>compare(copy),/Recovery export mismatch/);
 }
});

test('recovery requires recorded checkpoint and current source values',()=>{
 const {rehearseRecovery}=require('../sync/migration-recovery.cjs');
 const businessId='demo-boustio';
 const source=JSON.stringify({schemaVersion:1,businessId,appointments:[],customers:[{id:'client',businessId}]});
 const digest=hash(source);
 const snapshot={businessId,sourceRevision:0,digest,appointmentCount:0,customerCount:1};
 const current={revision:0,digest};
 function check(checkpoint,now){
  return rehearseRecovery({verified:true,uid:businessId},businessId,source,checkpoint,now);
 }
 a.equal(check(snapshot,current).writes,0);
 for(const record of [snapshot,current]){
  const review=value=>record===snapshot?check(value,current):check(snapshot,value);
  for(const key of Object.keys(record)){
   const inherited=Object.assign(Object.create(record),record);
   delete inherited[key];
   a.throws(()=>review(inherited),/invalid checkpoint/);
   Object.defineProperty(inherited,key,{get(){throw Error('Computed field')}});
   a.throws(()=>review(inherited),/invalid checkpoint/);
  }
  a.throws(()=>review(Object.assign([],record)),/invalid checkpoint/);
 }
});

test('historical appointments need valid dates and durations without reserving slots',()=>{
 const {rehearseRecovery}=require('../sync/migration-recovery.cjs');
 const businessId='demo-boustio',identity={verified:true,uid:businessId};
 const visit={businessId,id:'current',staffId:'staff',status:'confirmed',
  date:'2028-02-29',startMinute:540,endMinute:570};
 function review(history){
  const raw=JSON.stringify({schemaVersion:1,businessId,customers:[],appointments:[visit,history]});
  const digest=hash(raw);
  return rehearseRecovery(identity,businessId,raw,
   {businessId,sourceRevision:1,digest,appointmentCount:2,customerCount:0},{revision:1,digest});
 }
 for(const status of ['completed','cancelled']){
  const past={...visit,status,id:'past',startMinute:545};
  a.equal(review(past).writes,0);
  for(const change of [{date:'2027-02-29'},{date:'2028-04-31'},{date:null},
    {endMinute:545},{endMinute:540},{startMinute:-1},{endMinute:1441},{startMinute:'545'}]){
   a.throws(()=>review({...past,...change}),/Invalid historical appointment/);
  }
 }
});

test('recovery cannot silently omit or change additional exported collections',()=>{
 const {compareRecoveredExport}=require('../sync/migration-recovery.cjs');
 const businessId='demo-boustio',identity={uid:businessId,verified:true};
 const base={schemaVersion:1,businessId,customers:[],appointments:[]};
 const services=[{id:'synthetic-cut',businessId,duration:30}];
 const source=JSON.stringify({...base,services}),digest=hash(source);
 const checkpoint={businessId,digest,sourceRevision:1,appointmentCount:0,customerCount:0};
 function compare(value){
  const target=JSON.stringify(value);
  return compareRecoveredExport(identity,businessId,source,checkpoint,{revision:1,digest},target,hash(target));
 }
 a.deepEqual(compare({services,...base}),{state:'export-matched',migrationAllowed:false,restoreAllowed:false,writes:0});
 for(const changed of [base,{...base,services:[]},{...base,services:[{...services[0],duration:60}]}])
  a.throws(()=>compare(changed),/Recovery export mismatch/);
});

test('duplicate JSON fields cannot hide records in either recovery snapshot',()=>{
 const {compareRecoveredExport}=require('../sync/migration-recovery.cjs');
 const businessId='demo-boustio',identity={uid:businessId,verified:true};
 const contacts=['one','two'].map(id=>({id,businessId,note:'"id":{}\\',extra:{id}}));
 const clean=JSON.stringify({schemaVersion:1,businessId,customers:contacts,appointments:[]});
 function compare(source,target){
  const digest=hash(source);
  const checkpoint={businessId,digest,sourceRevision:3,customerCount:2,appointmentCount:0};
  return compareRecoveredExport(identity,businessId,source,checkpoint,{revision:3,digest},target,hash(target));
 }
 a.equal(compare(clean,clean).writes,0);
 for(const ambiguous of [
  clean.replace('"customers":','"customers":[{"id":"lost"}],"customers":'),
  clean.replace('"id":"one"','"id":"other","\\u0069d" : "one"'),
  clean.replace('"extra":{"id":','"extra":{"id":"old","id":'),
  clean.replace('"businessId":','"businessId":"different","businessId":')
 ]){
  a.deepEqual(JSON.parse(ambiguous),JSON.parse(clean));
  a.throws(()=>compare(ambiguous,clean),/Ambiguous backup fields/);
  a.throws(()=>compare(clean,ambiguous),/Recovery export mismatch/);
 }
});

test('backup parsing preserves the byte limit and omits malformed record contents',()=>{
 const {validateBackup}=require('../sync/migration-backup.cjs');
 const businessId='demo-boustio';
 const raw=JSON.stringify({schemaVersion:1,businessId,customers:[],appointments:[],memo:'🗓'});
 const full=raw.padEnd(raw.length+5000000-Buffer.byteLength(raw));
 a.equal(validateBackup(full,hash(full),businessId).appointmentCount,0);
 a.throws(()=>validateBackup(full+' ',hash(full+' '),businessId),/Backup integrity failure/);
 const broken='{"customers":[private-data]}';
 a.throws(()=>validateBackup(broken,hash(broken),businessId),{message:'Invalid backup JSON'});
});

test('recovery rejects numeric rounding even with independent valid digests',()=>{
 const {compareRecoveredExport}=require('../sync/migration-recovery.cjs');
 const businessId='demo-boustio',identity={uid:businessId,verified:true};
 const base=JSON.stringify({schemaVersion:1,businessId,appointments:[],
  customers:[{id:'9007199254740993',businessId,credit:'VALUE'}],notes:['1e999','-123']});
 const snapshot=n=>base.replace('"VALUE"',n);
 function compare(left,right){
  const source=snapshot(left),target=snapshot(right),digest=hash(source);
  const checkpoint={businessId,digest,sourceRevision:3,customerCount:1,appointmentCount:0};
  return compareRecoveredExport(identity,businessId,source,checkpoint,{revision:3,digest},target,hash(target));
 }
 for(const [left,right] of [['24.9900','2499e-2'],['-0.000001','-1e-6'],['0e999','0'],
     ['9007199254740991','9007199254740991.0'],['5e-324','50e-325']]){
  a.equal(compare(left,right).writes,0);
 }
 for(const [rounded,original] of [['24.99','24.9900000000000001'],['0','1e-400'],
     ['-2499','-2499.00000000000001'],['5e-324','4e-324']]){
  a.equal(JSON.parse(rounded),JSON.parse(original));
  a.throws(()=>compare(original,rounded),/Unsafe backup number/);
  a.throws(()=>compare(rounded,original),/Recovery export mismatch/);
 }
 for(const invalid of ['9007199254740992','9007199254740993','-9007199254740993','1e999']){
  a.throws(()=>compare(invalid,invalid),/Unsafe backup number/);
 }
});

test('backup integrity rejects malformed Unicode before UTF-8 replacement loses evidence',()=>{
 const {validateBackup}=require('../sync/migration-backup.cjs');
 const id='demo-boustio';
 const make=text=>'{"schemaVersion":1,"businessId":"demo-boustio","appointments":[],"customers":[{'+text+'}]}';
 const valid=make('"name":"\ufffd"');
 for(const unit of ['\ud800','\udfff']){
  const damaged=make('"name":"'+unit+'"');
  a.equal(hash(damaged),hash(valid));
  a.throws(()=>validateBackup(damaged,hash(valid),id),/Invalid backup Unicode/);
 }
 for(const field of ['"name":"\\ud800"','"\\udfff":1','"notes":["\\ud800x\\udc00"]']){
  const raw=make(field);
  a.throws(()=>validateBackup(raw,hash(raw),id),/Invalid backup Unicode/);
 }
 for(const raw of [valid,make('"🗓":"\\ud83d\\uddd3"'),make('"text":"\\\\ud800"')]){
  a.equal(validateBackup(raw,hash(raw),id).customerCount,1);
 }
});

test('matching recovery exports cannot confirm a visit with a contradictory booked duration',()=>{
 const {compareRecoveredExport}=require('../sync/migration-recovery.cjs');
 const businessId='demo-boustio',identity={verified:true,uid:businessId};
 const visit={id:'reserved',businessId,status:'confirmed',staffId:'staff',
  date:'2027-01-08',startMinute:540,endMinute:570,durationMinutes:30};
 function compare(row){
  const source=JSON.stringify({schemaVersion:1,businessId,customers:[],appointments:[row]});
  const target=JSON.stringify(JSON.parse(source),null,2);
  const digest=hash(source);
  return compareRecoveredExport(identity,businessId,source,
   {businessId,digest,sourceRevision:4,appointmentCount:1,customerCount:0},
   {revision:4,digest},target,hash(target));
 }
 for(const change of [{endMinute:555},{endMinute:585},{durationMinutes:'30'},{durationMinutes:null}]){
  a.throws(()=>compare({...visit,...change}),/Invalid stored duration/);
 }
 const legacy={...visit};
 delete legacy.durationMinutes;
 for(const row of [visit,legacy,{...visit,endMinute:557,durationMinutes:17}]){
  a.deepEqual(compare(row),{state:'export-matched',migrationAllowed:false,restoreAllowed:false,writes:0});
 }
});

test('matched historical exports reject a contradictory booked duration without requiring a grid',()=>{
 const {compareRecoveredExport}=require('../sync/migration-recovery.cjs');
 const businessId='demo-history',identity={verified:true,uid:businessId};
 const date='2027-01-08',staffId='fictional';
 const active={businessId,id:'active',status:'confirmed',date,staffId,startMinute:540,endMinute:570};
 function compare(history){
  const source=JSON.stringify({schemaVersion:1,businessId,customers:[],appointments:[active,history]});
  const target=JSON.stringify(JSON.parse(source),null,2),digest=hash(source);
  return compareRecoveredExport(identity,businessId,source,
   {businessId,digest,sourceRevision:1,appointmentCount:2,customerCount:0},
   {revision:1,digest},target,hash(target));
 }
 for(const status of ['completed','cancelled']){
  const history={...active,id:'past',status,startMinute:543,endMinute:560};
  for(const durationMinutes of [16,18,0,-1,17.5,'17',null]){
   a.throws(()=>compare({...history,durationMinutes}),/Invalid stored duration/);
  }
  for(const row of [history,{...history,durationMinutes:17}]){
   a.deepEqual(compare(row),{state:'export-matched',migrationAllowed:false,restoreAllowed:false,writes:0});
  }
 }
});

test('backup preview distinguishes missing local data from a verified empty list',()=>{
 const {validateBackup}=require('../security/phase526-backup-safety.cjs');
 const snapshot={schemaVersion:1,bookings:'[]',services:'[{}]',staff:'[]'};
 const preview=local=>validateBackup({snapshot,requestedUid:'demo',currentUid:'demo',verified:true,local});
 const lists={bookings:[{},{}],services:[],staff:[{}]};
 a.deepEqual(preview(lists),{allowed:true,mode:'PREVIEW_ONLY',counts:[
  {key:'bookings',local:2,cloud:0},{key:'services',local:0,cloud:1},{key:'staff',local:1,cloud:0}
 ]});
 for(const key of Object.keys(lists)){
  const missing={...lists};
  delete missing[key];
  for(const local of [missing,{...lists,[key]:null},{...lists,[key]:'[]'},Object.create(lists)]){
   a.deepEqual(preview(local),{allowed:false,reason:'LOCAL_DATA_UNAVAILABLE'});
  }
 }
});
