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

test('owner summary rejects partial, skipped or contradictory offline results',()=>{
 const {summarize}=require('../security/owner-review-summary.cjs');
 const sha='a'.repeat(40);
 const tap='ok 1 - unrelated\n1..1\n# tests 1\n# pass 1\n# fail 0\n# cancelled 0\n# skipped 0\n# todo 0';
 a.throws(()=>summarize(tap,sha),/G1 missing/);
 for(const bad of [tap.replace('skipped 0','skipped 1'),tap.replace('pass 1','pass 2'),tap+'\nnot ok 2 - failure',tap+'\n# pass 1'])
  a.throws(()=>summarize(bad,sha),/Incomplete/);
 a.throws(()=>summarize(tap,'main'),/revision/);
});

test('owner review refuses duplicate numbers, missing results and contradictory TAP plans',()=>{
 const {summarize}=require('../security/owner-review-summary.cjs');
 const totals='\n1..2\n# tests 2\n# pass 2\n# fail 0\n# cancelled 0\n# skipped 0\n# todo 0';
 const report='ok 1 - first\nok 2 - second'+totals;
 const check=tap=>summarize(tap,'f'.repeat(40));
 a.throws(()=>check(report),/G1 missing/);
 for(const bad of [report.replace('ok 2','ok 1'),report.replace('ok 2','ok 3'),
  report.replace('1..2','1..3'),report+'\n1..2',report.replace('first','first # SKIP')]){
  a.throws(()=>check(bad),/numbering/);
 }
});

test('final assessment distinguishes launch decisions from supporting audit checks',()=>{
 const register=JSON.parse(fs.readFileSync('security/phase51-consolidated-gates.json','utf8'));
 const assessment=fs.readFileSync('docs/phase78-10-final-assessment.md','utf8');
 a.deepEqual(assessment.split('\n').filter(line=>/^\| G\d+ \|/.test(line))
  .map(line=>line.split('|').slice(1,3).map(cell=>cell.trim())),
  Object.entries(register.gates).map(([id,gate])=>[id,gate.status]));
 a.ok(assessment.includes(required.length+' supporting audit checks'));
 a.doesNotMatch(assessment,/\b(?:14|fourteen) (?:launch )?gates\b/i);
});

test('Samsung checklist links to the matching gate in the review handover',()=>{
 const guide=fs.readFileSync('docs/BOUSTIO-OWNER-REVIEW.md','utf8');
 const handover=fs.readFileSync('docs/phase78-8-review-handover.md','utf8');
 const sections=guide.split('## Seven checks')[1].split('## Private decision record')[0];
 const links=new Set();
 for(const [,gate,body] of sections.matchAll(/^\d+\. \*\*(G\d+) · ([^\n]+\n[^\n]+)/gm)){
  for(const [,anchor] of body.matchAll(/\(phase78-8-review-handover\.md#([^)]+)\)/g)){
   a.ok(anchor.startsWith(gate.toLowerCase()+'-'),anchor);
   const matches=handover.split('\n').filter(line=>line.startsWith('#### ')&&
    line.slice(5).toLowerCase().replaceAll(' ','-')===anchor);
   a.equal(matches.length,1,anchor);
   links.add(gate);
  }
 }
 a.deepEqual([...links],['G1','G3','G4','G5','G6','G7']);
});

test('Samsung account and recovery links resolve to the correct evidence sections',()=>{
 const guide=fs.readFileSync('docs/BOUSTIO-OWNER-REVIEW.md','utf8');
 const sections=guide.split('## Seven checks')[1].split('## Private decision record')[0];
 for(const [gate,file,required] of [
  ['G2','customer-account-launch-gates.md','review-incomplete-account-replies-on-samsung'],
  ['G7','phase78-5-recovery.md','check-appointment-duration-and-storage-identity-on-samsung']
 ]){
  const section=sections.split('**'+gate+' · ')[1].split('\n')[1];
  const headings=fs.readFileSync('docs/'+file,'utf8').split('\n')
   .filter(line=>/^#{2,3} /.test(line))
   .map(line=>line.replace(/^#+ /,'').toLowerCase().replaceAll(' ','-'));
  const anchors=section.split(']('+file+'#').slice(1).map(part=>part.split(')')[0]);
  a.ok(anchors.includes(required),gate);
  if(gate==='G7'){
   a.ok(anchors.includes('check-separate-sqlite-backups-on-samsung'));
   a.ok(anchors.includes('check-backup-preview-counts-on-samsung'));
  }
  for(const anchor of anchors)a.equal(headings.filter(value=>value===anchor).length,1,anchor);
 }
});

test('the seven registered launch gates stay separate from fourteen supporting checks',()=>{
 const register=JSON.parse(fs.readFileSync('security/phase51-consolidated-gates.json','utf8'));
 const expected=Object.entries(register.gates).map(([id,gate])=>({id,status:gate.status}));
 const complete=Object.fromEntries(required.map(k=>[k,{
  environment:'staging',reviewer:'fixture',reference:'local',observedAt:'2026-12-19'
 }]));
 for(const supplied of [{},complete]){
  const result=inventory(supplied);
  a.deepEqual(result.launchGates,expected);
  a.equal(result.openLaunchGateCount,7);
  a.equal(result.supportingChecks.length,required.length);
  a.equal(result.supportingChecks,result.gates);
  a.equal(result.openGateCount,required.length);
  a.ok(Object.isFrozen(result.launchGates)&&result.launchGates.every(Object.isFrozen));
  a.equal(result.productionAuthorized,false);
  a.equal(result.paidStagingAuthorized,false);
 }
});

test('security review and owner handover identify the same launch decisions',()=>{
 const findings=fs.readFileSync('docs/phase78-2-security-review-findings.md','utf8');
 const handover=fs.readFileSync('docs/phase78-8-review-handover.md','utf8');
 a.doesNotMatch(findings,/\b(?:14|fourteen) (?:launch )?gates\b/i);
 a.match(findings,/seven launch gates/i);
 a.ok(handover.includes('| Supporting audit check |'));
 a.ok(handover.includes('#### G1 evidence on Samsung'));
 a.ok(fs.readFileSync('docs/BOUSTIO-OWNER-REVIEW.md','utf8').includes('phase78-8-review-handover.md#g1-evidence-on-samsung'));
});

test('owner topic links use the reviewed revision and unique result numbers from that run',()=>{
 const {summarize,requiredResults}=require('../security/owner-review-summary.cjs');
 const sha='b'.repeat(40);
 const names=['unrelated private diagnostic',...requiredResults.slice().reverse()];
 function render(rows){
  const lines=rows.map((name,i)=>'ok '+(i+1)+' - '+name);
  return summarize([...lines,'1..'+rows.length,'# tests '+rows.length,'# pass '+rows.length,
   '# fail 0','# cancelled 0','# skipped 0','# todo 0'].join('\n'),sha);
 }
 const report=render(names);
 a.ok(!report.includes(names[0]));
 const links=report.split('\n').filter(line=>line.startsWith('  - ['));
 a.equal(links.length,6);
 for(const line of links){
  const [,file,anchor]=line.match(/\/blob\/[0-9a-f]+\/docs\/([\w-]+\.md)#([\w-]+)\)/);
  a.ok(line.includes('/blob/'+sha+'/docs/'));
  const headings=fs.readFileSync('docs/'+file,'utf8').split('\n')
   .filter(value=>/^#{2,4} /.test(value)).map(value=>value.replace(/^#+ /,'').toLowerCase().replaceAll(' ','-'));
  a.ok(headings.includes(anchor),anchor);
 }
 const numbered=[...report.matchAll(/`ok (\d+) -`/g)].map(match=>Number(match[1])).sort((x,y)=>x-y);
 a.deepEqual(numbered,requiredResults.map((_,i)=>i+2));
 for(const [gate,start] of [['G5','a timed-out contender'],['G5','an earlier holder finishing'],
  ['G6','incomplete emoji'],['G7','recovery evidence requires'],['G7','SQLite WAL snapshot'],
  ['G7','a stop report cannot omit'],['G7','paired dispatch preserves'],
  ['G5','incomplete lock snapshots'],['G5','an incomplete receipt, catalogue'],
  ['G5','single reads distinguish'],['G7','a correct receipt with a missing']]){
  const name=names.find(value=>value.startsWith(start));
  a.ok(name,start);
  const group=report.split('**'+gate+'**')[1].split('\n- **')[0];
  a.ok(group.includes('`ok '+(names.indexOf(name)+1)+' -`'));
  const error=new RegExp(gate+' missing or duplicate result');
  a.throws(()=>render(names.filter(value=>value!==name)),error);
  a.throws(()=>render([...names,name]),error);
 }
});

test('complete owner review requires a single matching TAP plan',()=>{
 const {summarize,requiredResults}=require('../security/owner-review-summary.cjs');
 const n=requiredResults.length;
 const rows=requiredResults.map((name,i)=>'ok '+(i+1)+' - '+name);
 const totals=['# tests '+n,'# pass '+n,'# fail 0','# cancelled 0','# skipped 0','# todo 0'];
 const render=lines=>summarize(lines.join('\n'),'a'.repeat(40));
 a.throws(()=>render([...rows,...totals]),/Incomplete/);
 a.throws(()=>render([...rows,'1..'+n,...totals,'Bail out!']),/Incomplete/);
 a.match(render([...rows,'1..'+n,...totals]),/seven launch gates remain OPEN/);
});
