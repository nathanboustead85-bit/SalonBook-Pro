'use strict';
const {test}=require('node:test'),a=require('node:assert/strict'),fs=require('node:fs');
const {inventory}=require('../security/phase78-evidence.cjs'),{required}=require('../security/phase77-final-audit.cjs'),{assess}=require('../security/phase78-pilot.cjs');
test('final handover accounts for every gate',()=>{const doc=fs.readFileSync('docs/phase78-8-review-handover.md','utf8');for(const k of required)a.ok(doc.includes('| '+k+' |'),k);a.equal(required.length,14)});
test('even complete documented evidence cannot authorize launch',()=>{const r=inventory(Object.fromEntries(required.map(k=>[k,{environment:'staging',reference:'synthetic',reviewer:'example',observedAt:'2026-11-30'}])));a.equal(r.openGateCount,14);a.equal(r.productionAuthorized,false);a.equal(r.paidStagingAuthorized,false)});
test('pilot checklist remains non-authorizing',()=>{a.equal(assess().pilotAuthorized,false);a.equal(assess().productionAuthorized,false)});
test('final decision explicitly preserves release boundary',()=>{const d=fs.readFileSync('docs/phase78-10-final-assessment.md','utf8');a.match(d,/NO-GO/);a.match(d,/not a merged production release/);a.match(d,/No live bookings, messaging, payments or deployment authorized/)});

test('review handover tracks each consolidated gate once and keeps evidence separate from approval',()=>{
 const register=JSON.parse(fs.readFileSync('security/phase51-consolidated-gates.json','utf8'));
 const doc=fs.readFileSync('docs/phase78-8-review-handover.md','utf8');
 const sections=doc.split(/^### /m).filter(s=>/^G\d+ /.test(s));
 a.deepEqual(sections.map(s=>s.split(' ')[0]),Object.keys(register.gates));
 for(const section of sections){
  const [id]=section.split(' ');
  a.equal(section.split('\n')[0].split(' · ').at(-1),register.gates[id].status);
  a.ok((section.match(/^- \[ \] /gm)??[]).length>=2,id);
 }
 a.equal(required.length,14);
 for(const key of required)a.equal(doc.split('| '+key+' |').length,2,key);
});
