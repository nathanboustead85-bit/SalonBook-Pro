const test=require('node:test');
const assert=require('node:assert/strict');
const {inventory}=require('../security/phase78-evidence.cjs');
test('all fourteen gates remain open',()=>{const r=inventory();assert.equal(r.openGateCount,14);assert.ok(r.gates.every(g=>g.status==='missing-evidence'));assert.equal(r.productionAuthorized,false);});
test('self attestation cannot close a gate',()=>{assert.equal(inventory({independentSecurityReview:true}).gates[0].status,'missing-evidence');});
test('documented evidence still needs independent verification',()=>{const r=inventory({independentSecurityReview:{environment:'staging',reference:'report-1',reviewer:'reviewer',observedAt:'2026-11-30T10:00:00Z'}});assert.equal(r.gates[0].status,'awaiting-independent-verification');assert.equal(r.openGateCount,14);assert.equal(r.paidStagingAuthorized,false);});
test('production evidence and unknown gates rejected',()=>{assert.equal(inventory({independentSecurityReview:{environment:'production'}}).gates[0].status,'missing-evidence');assert.throws(()=>inventory({unknown:true}));});

test('restore and rollback documentation needs explicit evidence fields',()=>{
  const record={environment:'staging',reference:'fixture',reviewer:'reviewer',observedAt:'2026-11-30'};
  const computed=()=>{throw Error('Evidence accessors must not run')};
  for(const key of ['syntheticBackupRestore','deploymentRollback']){
    const status=records=>inventory(records).gates.find(g=>g.key===key).status;
    for(const field of Object.keys(record)){
      const inherited=Object.assign(Object.create(record),record);
      delete inherited[field];
      assert.equal(status({[key]:inherited}),'missing-evidence');
      const getter=Object.defineProperty({...record},field,{get:computed});
      assert.equal(status({[key]:getter}),'missing-evidence');
    }
    assert.equal(status({[key]:Object.assign([],record)}),'missing-evidence');
    assert.equal(status(Object.defineProperty({},key,{get:computed})),'missing-evidence');
    assert.equal(status({[key]:Object.assign(Object.create(null),record)}),'awaiting-independent-verification');
  }
});

test('review dates must identify a real calendar day before timezone conversion',()=>{
 const status=observedAt=>inventory({independentSecurityReview:{
   environment:'staging',reference:'fixture',reviewer:'reviewer',observedAt
 }}).gates[0].status;
 for(const value of ['0','2026-02-29','2026-04-31T12:00:00Z','2024-02-30T00:10:00+01:00',
   '2026-12-17T25:00:00Z','2026-13-01','2026-01-01T00:00:00+25:00']){
  assert.equal(status(value),'missing-evidence',value);
 }
 for(const value of ['2024-02-29','2026-04-30T12:00:00Z','2024-03-01T00:10:00.500+01:00',
   '2026-12-31T23:55:00-04:00']){
  assert.equal(status(value),'awaiting-independent-verification',value);
 }
});
