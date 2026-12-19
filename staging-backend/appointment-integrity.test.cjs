'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict'),{createHash}=require('node:crypto');
const {verifyAppointmentInventory}=require('./appointment-integrity.cjs');
const hash=s=>createHash('sha256').update(s).digest('hex');
function fixture(){
 const id=hash('appointment'),date='2026-12-10',staffId='staff',serviceId='service',start='10:00';
 return {appointments:[{id,synthetic:true,date,staffId,serviceId,start,end:'10:10',status:'confirmed',revision:1}],locks:[600,605].map(t=>({id:hash(date+':'+staffId+':'+t),synthetic:true,appointmentId:id})),receipts:[{id,synthetic:true,fingerprint:hash(JSON.stringify([date,start,serviceId,staffId]))}]};
}
test('complete inventory and empty inventory pass',()=>{
 assert.deepEqual(verifyAppointmentInventory(fixture()),{appointments:1,locks:2,receipts:1});
 assert.deepEqual(verifyAppointmentInventory({appointments:[],locks:[],receipts:[]}),{appointments:0,locks:0,receipts:0});
});
test('missing, orphaned, foreign and incorrectly owned records fail',()=>{
 for(const mutate of [f=>f.locks.pop(),f=>f.receipts.pop(),f=>f.appointments.pop(),f=>f.locks[0].appointmentId=hash('foreign'),f=>f.receipts[0].fingerprint=hash('wrong'),f=>f.appointments[0].synthetic=false,f=>f.locks.push({...f.locks[0]}),f=>f.locks.push({...f.locks[0],id:hash('orphan')})]){
 const f=fixture();mutate(f);assert.throws(()=>verifyAppointmentInventory(f));
 }
});
test('overlapping appointments fail even with valid receipts',()=>{
 const f=fixture(),id=hash('second');f.appointments.push({...f.appointments[0],id});f.receipts.push({...f.receipts[0],id});
 assert.throws(()=>verifyAppointmentInventory(f),/Overlapping/);
});
test('invalid date, duration and status fail',()=>{
 for(const change of [{date:'2026-02-30'},{end:'10:03'},{end:'09:55'},{end:'14:00'},{status:'cancelled'}]){
 const f=fixture();Object.assign(f.appointments[0],change);assert.throws(()=>verifyAppointmentInventory(f));
 }
});

test('a shortened visit and matching shortened lock set cannot override the reserved duration',()=>{
 const f=fixture();
 f.receipts[0].durationMinutes=10;
 assert.equal(verifyAppointmentInventory(f).appointments,1);
 f.appointments[0].end='10:05';
 f.locks.pop();
 assert.throws(()=>verifyAppointmentInventory(f),/Receipt duration mismatch/);
});

test('complete inventory requires a calendar-compatible revision',()=>{
 const f=fixture(),visit=f.appointments[0];
 delete visit.revision;
 assert.throws(()=>verifyAppointmentInventory(f),/Invalid appointment/);
 for(const revision of [null,-1,1.5,'1',Number.MAX_SAFE_INTEGER+1]){
  visit.revision=revision;
  assert.throws(()=>verifyAppointmentInventory(f),/Invalid appointment/);
 }
 visit.revision=0;
 assert.equal(verifyAppointmentInventory(f).appointments,1);
});
