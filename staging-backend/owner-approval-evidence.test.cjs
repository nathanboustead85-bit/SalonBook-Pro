'use strict';
const {test}=require('node:test'),a=require('node:assert/strict');
const {assessOwnerEvidence,checks,identities,scope,digest}=require('./owner-approval-evidence.cjs');
const release='a'.repeat(40),now=Date.parse('2026-12-09T17:00:00.000Z'),observedAt=new Date(now-1000).toISOString();
function fixture(){
 const e={release,scope,projectId:'boustio-staging',databaseId:'boustio-synthetic',identities:[...identities],observedAt,checks:Object.fromEntries(checks.map(k=>[k,{status:'verified',release,reference:'fixture:'+k,observedAt}]))};
 const approval={owner:'synthetic-owner',reference:'fixture-approval',decision:'approve-synthetic-only',release,scope,evidenceDigest:digest(e),approvedAt:new Date(now).toISOString()};
 return {e,approval};
}
test('complete synthetic fixture passes structural checks only',()=>{const {e,approval}=fixture();a.deepEqual(assessOwnerEvidence(e,approval,{release,now}),[]);});
test('every missing or unknown check blocks even with matching digest',()=>{for(const k of checks){for(const status of ['unknown','failed',undefined]){const {e,approval}=fixture();if(status===undefined)delete e.checks[k];else e.checks[k].status=status;approval.evidenceDigest=digest(e);a.ok(assessOwnerEvidence(e,approval,{release,now}).length,k);}}});
test('wrong release, stale evidence, future evidence and invalid context block',()=>{const {e,approval}=fixture();for(const ctx of [{release:'b'.repeat(40),now},{release,now:now+86400001},{release,now:now-2000},{release,now,maxAgeMs:86400001},{}])a.ok(assessOwnerEvidence(e,approval,ctx).length);});
test('scope, database, identities and approval tampering block',()=>{for(const mutate of [(e)=>e.scope='production',(e)=>e.databaseId='(default)',(e)=>e.identities.pop(),(e,p)=>p.decision='approve-live',(e,p)=>p.evidenceDigest='wrong',(e,p)=>p.approvedAt=new Date(now-2000).toISOString()]){const {e,approval}=fixture();mutate(e,approval);a.ok(assessOwnerEvidence(e,approval,{release,now}).length);}});
