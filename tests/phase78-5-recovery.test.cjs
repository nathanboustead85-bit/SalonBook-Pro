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
