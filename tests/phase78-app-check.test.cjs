'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const {inventory} = require('../security/app-check-inventory.cjs');
const release = 'standardReleaseRuntimeClasspath';
const isolated = 'isolatedDebugRuntimeClasspath';
const report = (name, edge) => [
 "Project ':app'",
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

const staging = 'debugRuntimeClasspath';
const stagingReport = edge => [
 "Project ':staging-android'",
 '------------------------------------------------------------',
 '', staging+' - Runtime classpath',
 '+--- com.google.firebase:firebase-auth:23.2.1',
 edge,
 '', 'BUILD SUCCESSFUL in 1s'
].join('\n');

test('staging Android preparation checks Auth without requiring a Firestore client',()=>{
 const interop = '\\--- com.google.firebase:firebase-appcheck-interop:17.0.0';
 assert.deepEqual(inventory(staging,stagingReport(interop)),{debug:false,integrity:false});
 const play = '\\--- com.google.firebase:firebase-appcheck-playintegrity:19.0.0';
 assert.deepEqual(inventory(staging,stagingReport(play)),{debug:false,integrity:true});
 assert.deepEqual(inventory(staging,stagingReport(debug)),{debug:true,integrity:false});
});

test('staging Android inventory rejects an unrelated debug graph or a missing Auth SDK',()=>{
 const valid = stagingReport(sdk);
 for(const bad of [valid.replace(':staging-android',':app'),valid.replace('firebase-auth','other'),
  valid.replace(staging,isolated),valid.replace('BUILD SUCCESSFUL','BUILD FAILED')]){
  assert.throws(()=>inventory(staging,bad));
 }
 assert.throws(()=>inventory(isolated,valid.replace(':staging-android',':app').replace(staging,isolated)),/Firestore/);
});

test('provider evidence belongs to one module and a completed Gradle invocation',()=>{
 const app = report(release,sdk);
 const prep = stagingReport(sdk);
 for(const [configuration,invalid] of [
  [release,app.replace("Project ':app'","Project ':other'")],
  [release,app.replace("Project ':app'","")],
  [release,prep+'\n'+app],
  [staging,prep+'\n'+app],
  [staging,"Project ':staging-android'\n"+prep.replace(':staging-android',':other')],
  [release,'BUILD SUCCESSFUL in 1s\n'+app.split('BUILD SUCCESSFUL')[0]],
  [release,app.replace('BUILD SUCCESSFUL','BUILD SUCCESSFUL\nBUILD SUCCESSFUL')]
 ]) assert.throws(()=>inventory(configuration,invalid),/report/);
});

test('a blank line cannot hide later provider edges from the inventory',()=>{
 const interrupted=report(release,sdk).replace('\n\nBUILD','\n\n'+debug+'\n\nBUILD');
 assert.throws(()=>inventory(release,interrupted),/report/);
 const split=stagingReport('\n'+debug);
 assert.throws(()=>inventory(staging,split),/report/);
});

test('a second configuration cannot supply ambiguous provider evidence',()=>{
 const app=report(release,sdk);
 const mixed=app.replace('\n\nBUILD','\n\n'+isolated+' - Runtime classpath\n'+debug+'\n\nBUILD');
 assert.throws(()=>inventory(release,mixed),/report/);
 const legend='\n\n(c) - A dependency constraint, not a dependency.\n(*) - Repeated occurrences.\n\nBUILD';
 assert.deepEqual(inventory(release,app.replace('\n\nBUILD',legend).replaceAll('\n','\r\n')),
  {debug:false,integrity:false});
});

test('network emulator and staging preview each require their own Android dependency report',()=>{
 const network='networkEmulatorDebugRuntimeClasspath',preview='stagingPreviewDebugRuntimeClasspath';
 for(const [configuration,other] of [[network,preview],[preview,network]]){
  const valid=report(configuration,sdk);
  assert.deepEqual(inventory(configuration,valid),{debug:false,integrity:false});
  assert.deepEqual(inventory(configuration,report(configuration,debug)),{debug:true,integrity:false});
  assert.throws(()=>inventory(configuration,report(other,sdk)),/Incomplete/);
  assert.throws(()=>inventory(configuration,valid.replace(':app',':staging-android')),/Incomplete/);
  assert.throws(()=>inventory(configuration,valid.replace('firebase-firestore','other')),/Firestore/);
 }
});

test('Android provider inventory rejects edges outside the requested report',()=>{
 const valid=report(release,sdk);
 for(const bad of [
  valid.replace(release,isolated+' - Runtime classpath\n'+debug+'\n\n'+release),
  valid.replace(release,debug+'\n'+release),
  valid.replace('\n\nBUILD','\n\nBUILD SUCCESSFUL\n'+debug+'\nBUILD'),
  valid.replace(sdk,sdk+' -> 1.0 -> com.google.firebase:firebase-appcheck-debug:19.0.0')
 ]) assert.throws(()=>inventory(release,bad),/report/);
});

test('release rejects resolved App Check debug test helpers, including substitutions',()=>{
 const helper='com.google.firebase:firebase-appcheck-debug-testing:19.0.0';
 for(const edge of ['+--- '+helper,sdk+' -> '+helper]){
  assert.throws(()=>inventory(release,report(release,edge)),/Debug App Check/);
 }
 // A dependency constraint alone does not install the module.
 assert.deepEqual(inventory(release,report(release,'+--- '+helper+' (c)')),{debug:false,integrity:false});
});
