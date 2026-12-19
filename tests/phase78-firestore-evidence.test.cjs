'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const {readFileSync}=require('node:fs');
const {checkRules}=require('./firestore-rule-evidence.cjs');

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
