'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const {inventory} = require('../security/app-check-inventory.cjs');
const release = 'standardReleaseRuntimeClasspath';
const isolated = 'isolatedDebugRuntimeClasspath';
const report = (name, edge) => [
 name+' - Runtime classpath',
 '+--- com.google.firebase:firebase-bom:34.4.0',
 '|    +--- com.google.firebase:firebase-appcheck-debug:19.0.0 (c)',
 '|    \\--- com.google.firebase:firebase-appcheck-playintegrity:19.0.0 (c)',
 '+--- com.google.firebase:firebase-auth -> 24.0.0',
 '|    \\--- com.google.firebase:firebase-appcheck-interop:17.0.0',
 edge,
 '\\--- com.google.firebase:firebase-firestore:26.0.0',
 '', 'BUILD SUCCESSFUL in 1s'
].join('\n');
const sdk = '+--- com.google.firebase:firebase-appcheck:19.0.0';
const debug = '|    \\--- com.google.firebase:firebase-appcheck-debug:19.0.0 (*)';

test('App Check constraints and interop do not count as a resolved provider',()=>{
 assert.deepEqual(inventory(release,report(release,sdk)),{debug:false,integrity:false});
});
test('Android inventory distinguishes Play Integrity from the debug provider',()=>{
 const play = '+--- com.google.firebase:firebase-appcheck-playintegrity -> 19.0.0';
 assert.deepEqual(inventory(release,report(release,play)),{debug:false,integrity:true});
 assert.deepEqual(inventory(isolated,report(isolated,debug)),{debug:true,integrity:false});
 assert.throws(()=>inventory(release,report(release,debug)),/Debug App Check/);
});
test('Android inventory uses the selected module after dependency substitution',()=>{
 const edge = sdk+' -> com.google.firebase:firebase-appcheck-debug:19.0.0';
 assert.throws(()=>inventory(release,report(release,edge)),/Debug App Check/);
});
test('missing, failed and mismatched dependency reports cannot imply provider absence',()=>{
 const valid = report(release,sdk);
 for(const bad of ['',report(isolated,sdk),valid.replace('BUILD SUCCESSFUL',''),
   valid.replace('firebase-auth','other'),report(release,sdk+' FAILED'),report(release,sdk+' (n)')]){
  assert.throws(()=>inventory(release,bad));
 }
});
