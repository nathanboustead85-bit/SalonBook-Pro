'use strict';
// Pure planning functions. No Firestore client, credentials or execution.
// Fixed synthetic identity is shared with the disabled reader and writer.
const {createHash}=require('node:crypto');
const {isDeepStrictEqual:equal}=require('node:util');
const hash=s=>createHash('sha256').update(s).digest('hex');
const uid='E5sYhpGqSbbUERwRm72GGP8LA0o2';
const slug='test-'+hash(uid).slice(0,32);
const business='previewBusinesses/'+slug;
const setup='syntheticBusinessSetup/'+uid;
const database='projects/boustio-staging/databases/boustio-synthetic';
function check(ok){if(!ok)throw Error('Hold fixture and reconcile inventory');}
function plan(session,date,write,baseline){
 check(typeof session==='string'&&/^[a-f0-9]{12}$/.test(session)&&session!=='000000000000');
 check(typeof date==='string'&&/^20\d\d-\d\d-\d\d$/.test(date)&&
  Number.isFinite(Date.parse(date))&&new Date(date).toISOString().slice(0,10)===date);
 check(typeof write==='boolean'&&baseline.database===database&&baseline.session===session&&
  baseline.frozen===true&&baseline.complete===true&&equal(baseline.roots,[setup,business])&&
  equal(baseline.documents,[])&&equal(baseline.descendants,[]));
 const slot={date,start:'10:00',staffId:'staff-'+session,serviceId:'service-'+session};
 const booking={...slot,requestId:'s1-'+session};
 const id=hash(uid+':'+booking.requestId);
 const seeds={
  [setup]:{owner:uid,completed:true,details:{},s1:session},
  [business]:{syntheticOwner:uid,syntheticBookingTest:write,s1:session,business:{slug,acceptingBookings:false},
   staff:[{id:slot.staffId,name:'Test stylist'}],services:[{id:slot.serviceId,name:'Test service',durationMinutes:30}],
   syntheticTestSlots:write?[slot]:[]}
 };
 const expected={...seeds};
 if(write){
  expected[business+'/appointments/'+id]={...slot,synthetic:true,status:'confirmed',end:'10:30',revision:1};
  expected[business+'/bookingRequests/'+id]={synthetic:true,durationMinutes:30,
   fingerprint:hash(JSON.stringify([date,slot.start,slot.serviceId,slot.staffId]))};
  for(let t=600;t<630;t+=5)
   expected[business+'/bookingLocks/'+hash(date+':'+slot.staffId+':'+t)]={synthetic:true,appointmentId:id};
 }
 return {database,session,creates:Object.entries(seeds).map(([path,data])=>({path,data,exists:false})),
  expected,...(write?{booking,id}:{})};
}
// Preserve Firestore timestamp precision when comparing with the original
// stop. A readback of the expected contents cannot date an in-flight write.
function nanos(value){
 check(typeof value==='string');
 const m=/^(20\d\d-\d\d-\d\dT\d\d:\d\d:\d\d)(?:\.(\d{3}(?:\d{3})?))?Z$/.exec(value);
 check(m && m[0]===value);
 const ms=Date.parse(m[1]+'Z');
 check(Number.isFinite(ms)&&new Date(ms).toISOString()===m[1]+'.000Z');
 return BigInt(ms)*1000000n+BigInt((m[2]||'').padEnd(9,'0'));
}
// Require exact full inventory plus separately retained per-path creation versions.
// No automatic recovery of partial or ambiguous writes.
function retire(session,date,write,baseline,receipts,live){
 const {expected,creates}=plan(session,date,write,baseline);
 const paths=Object.keys(expected).sort();
 for(const source of [receipts,live]){
  check(source.database===database&&source.session===session&&source.complete===true&&
   equal(Object.keys(source.records).sort(),paths));
 }
 check(live.frozen===true&&live.drained===true&&receipts.cleanupApproved===true);
 const stop=nanos(live.stopRequestedAt),zero=nanos(live.zeroObservedAt);
 check(zero>=stop && zero-stop<=30000000000n && live.activeWorkers===0 &&
  live.inFlightRequests===0 && live.pendingWrites===0 && live.retriesAfterStop===0);
 const seeds=new Set(creates.map(x=>x.path));
 let commit;
 return paths.map(path=>{
  const r=receipts.records[path], item=live.records[path];
  check(r.created===true&&typeof r.updateTime==='string'&&
   /^20\d\d-\d\d-\d\dT\d\d:\d\d:\d\d(?:\.\d{3}(?:\d{3})?)?Z$/.test(r.updateTime)&&
   Number.isFinite(Date.parse(r.updateTime))&&item.updateTime===r.updateTime&&
   item.createTime===r.updateTime&&equal(item.data,expected[path]));
  const created=nanos(item.createTime);
  check(created<stop);
  if(!seeds.has(path)){
   // One atomic transaction creates the receipt, appointment and six locks.
   if(commit===undefined)commit=created;
   check(commit===created);
  }
  return {delete:database+'/documents/'+path,currentDocument:{updateTime:r.updateTime}};
 });
}
module.exports={plan,retire,database,roots:[setup,business]};
