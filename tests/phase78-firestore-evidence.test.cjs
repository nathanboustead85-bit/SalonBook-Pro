'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const {readFileSync}=require('node:fs');
const {checkRules,observedRules}=require('./firestore-rule-evidence.cjs');

test('each emulator rules file matches its own reviewed checksum and configuration',()=>{
 for(const project of ['demo-boustio-g3','demo-boustio-g3-hosting','demo-boustio-g3-candidate']){
  checkRules(project);
  for(const change of [{host:'192.0.2.1'},{port:8090}]){
   assert.throws(()=>checkRules(project,path=>{
    if(!path.endsWith('.json'))return readFileSync(path);
    const config=JSON.parse(readFileSync(path));
    Object.assign(config.emulators.firestore,change);
    return JSON.stringify(config);
   }),/endpoint/);
  }
  const hosting=project.endsWith('-hosting');
  const other=hosting?'firestore.rules':'hosting-backend-emulator/firestore.rules';
  assert.throws(()=>checkRules(project,path=>path.endsWith('.json')
   ?JSON.stringify({firestore:{rules:other}}):readFileSync(path)),/Mismatched emulator/);
  assert.throws(()=>checkRules(project,path=>path.endsWith('.rules')
   ?readFileSync(other):readFileSync(path)),/checksum/);
  assert.throws(()=>checkRules(project,path=>path.endsWith('.md')
   ?readFileSync(path,'utf8').replace(/[0-9a-f]{64}/g,''):readFileSync(path)),/checksum/);
 }
});

test('candidate review rejects unknown projects and duplicate evidence sections',()=>{
 assert.throws(()=>checkRules('boustio-staging'),/Unexpected emulator project/);
 assert.throws(()=>checkRules('demo-boustio-g3-candidate',path=>path.endsWith('.md')
  ?readFileSync(path,'utf8')+'\n## Android backup candidate\n':readFileSync(path)),/ambiguous/);
});

test('G3 owner observations reproduce two specific source layouts without changing the reviewed rules',()=>{
 const hash=bytes=>require('node:crypto').createHash('sha256').update(bytes).digest('hex');
 const candidate=readFileSync('security/candidates/phase57-9-firestore.rules');
 assert.equal(candidate.at(-1),10);
 // Remove exactly the final LF. Do not normalise arbitrary rules or string literals.
 assert.equal(hash(candidate.subarray(0,-1)),'9b654e3e19a3e582b5157e7786ba9c2e9c321f5394f0883006c29f4a34e86cad');
 assert.equal(observedRules('demo-g3-default'),candidate.subarray(0,-1).toString());
 const named=observedRules('demo-g3-synthetic');
 assert.equal(hash(named),'ecf30f940747dcc3c5ba4993093e9a11ac9fc5df7e14b2a1512d2446923d84eb');
 // Bind the fixed deny-all example to the website fixture, including the quoted version.
 assert.deepEqual(named.split(/\s+/),readFileSync('hosting-backend-emulator/firestore.rules','utf8').trim().split(/\s+/));
});

test('recorded rule fixtures reject unknown projects and changes beyond the final LF',()=>{
 for(const project of ['boustio-staging','demo-boustio-g3','',undefined])
  assert.throws(()=>observedRules(project),/Unexpected observation/);
 const bytes=Buffer.from(observedRules('demo-g3-default'));
 assert.throws(()=>observedRules('demo-g3-default',()=>bytes),/final LF/);
 for(const ending of ['\r\n','\n\n',' \n'])
  assert.throws(()=>observedRules('demo-g3-default',()=>Buffer.concat([bytes,Buffer.from(ending)])),/checksum/);
});
