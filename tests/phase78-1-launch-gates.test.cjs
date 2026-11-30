const test=require('node:test');
const assert=require('node:assert/strict');
const {inventory}=require('../security/phase78-evidence.cjs');
test('all fourteen gates remain open',()=>{const r=inventory();assert.equal(r.openGateCount,14);assert.ok(r.gates.every(g=>g.status==='missing-evidence'));assert.equal(r.productionAuthorized,false);});
test('self attestation cannot close a gate',()=>{assert.equal(inventory({independentSecurityReview:true}).gates[0].status,'missing-evidence');});
test('documented evidence still needs independent verification',()=>{const r=inventory({independentSecurityReview:{environment:'staging',reference:'report-1',reviewer:'reviewer',observedAt:'2026-11-30T10:00:00Z'}});assert.equal(r.gates[0].status,'awaiting-independent-verification');assert.equal(r.openGateCount,14);assert.equal(r.paidStagingAuthorized,false);});
test('production evidence and unknown gates rejected',()=>{assert.equal(inventory({independentSecurityReview:{environment:'production'}}).gates[0].status,'missing-evidence');assert.throws(()=>inventory({unknown:true}));});
