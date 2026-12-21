'use strict';

// Read only Gradle's plain dependencies report. BOM constraints do not install SDKs.
const preparation = 'debugRuntimeClasspath';
const configurations = ['isolatedDebugRuntimeClasspath', 'networkEmulatorDebugRuntimeClasspath',
 'stagingPreviewDebugRuntimeClasspath', 'stagingAuthDebugRuntimeClasspath',
 'standardReleaseRuntimeClasspath', preparation];

function inventory(configuration, report) {
 if (!configurations.includes(configuration)) throw Error('Unexpected configuration');
 const lines = report.split(/\r?\n/);
 const expectedProject = configuration === preparation ? ':staging-android' : ':app';
 const projects = lines.filter(line => /^(?:Root project|Project) '/.test(line));
 const headers = lines.filter(line => line.startsWith(configuration+' - '));
 const completions = lines.filter(line => /^BUILD SUCCESSFUL(?: in .+)?$/.test(line));
 // A successful build for another module must not validate a partial report.
 if (projects.length !== 1 || projects[0] !== "Project '"+expectedProject+"'" ||
     headers.length !== 1 || completions.length !== 1 ||
     lines.indexOf(projects[0]) >= lines.indexOf(headers[0]) ||
     lines.indexOf(headers[0]) >= lines.indexOf(completions[0]) ||
     lines.some(line => /\bFAILED\b|\(n\)\s*$/.test(line))) {
  throw Error('Incomplete dependency report for '+configuration);
 }
 const graphStart = lines.indexOf(headers[0])+1;
 const dependency = /(?:\+|\\)--- (.+)$/;
 if (lines.slice(0,graphStart).some(line=>dependency.test(line))) {
  throw Error('Ambiguous dependency report for '+configuration);
 }
 const modules = new Set();
 // Gradle prints one graph followed by optional legends and build diagnostics.
 // A later edge means the requested graph was interrupted or mixed with another.
 let graphEnded = false;
 for (const line of lines.slice(graphStart)) {
  if (!line.trim()) { graphEnded = true; continue; }
  const edge = line.match(dependency);
  if (graphEnded) {
   if (edge) throw Error('Ambiguous dependency report for '+configuration);
   continue;
  }
  if (/\(c\)\s*$/.test(line)) continue;
  if (!edge) throw Error('Unexpected dependency line for '+configuration);
  const parts = edge[1].split(' -> ');
  if (parts.length>2 || parts.some(part=>!part.trim())) throw Error('Ambiguous dependency report for '+configuration);
  const [requested, selected] = parts;
  const coordinate = selected?.includes(':') ? selected : requested;
  if (coordinate.startsWith('com.google.firebase:')) modules.add(coordinate.split(':')[1]);
 }
 if (!modules.has('firebase-auth') || (configuration !== preparation && !modules.has('firebase-firestore'))) {
  if (configuration === preparation) throw Error('Missing staging Android Auth SDK');
  throw Error('Expected Auth and Firestore dependencies missing for '+configuration);
 }
 const debug = modules.has('firebase-appcheck-debug');
 const integrity = modules.has('firebase-appcheck-playintegrity');
 // Debug test helpers must never ship in a release even if their provider is excluded.
 const debugHelper = [...modules].some(name=>name.startsWith('firebase-appcheck-debug-'));
 if (configuration === 'standardReleaseRuntimeClasspath' && (debug || debugHelper)) {
  throw Error('Debug App Check provider in release dependency graph');
 }
 return {debug, integrity};
}

if (require.main === module) {
 const fs = require('node:fs');
 const path = require('node:path');
 const summaries = configurations.map(name => {
  const result = inventory(name, fs.readFileSync(path.join(process.argv[2],name+'.txt'),'utf8'));
  const label = name === preparation ? ':staging-android stagingSdkPreparation '+name : ':app '+name;
  return [label, 'debug provider', result.debug, 'Play Integrity provider', result.integrity];
 });
 // Do not print a partial inventory when a later report fails validation.
 for (const summary of summaries) console.log(...summary);
 console.log('G4 OPEN. Dependency inventory only. Registration, initialization and attestation unverified.');
}
module.exports = {inventory};
