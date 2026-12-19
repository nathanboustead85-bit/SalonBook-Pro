'use strict';
const assert=require('node:assert/strict');
const fs=require('node:fs');

const browsers=['chromium','firefox','webkit'];
const checks=[
 ['race','G5 · Cancellation and rescheduling race'],
 ['history','G5 · Automatic customer history recovery'],
 ['revocation','G2 · Preview and history cleared after revocation'],
 ['directory','G3 · Employee directory cleared after access withdrawal']
];

function render(evidence,sha){
 assert.ok(typeof sha==='string'&&/^[a-f0-9]{40}$/.test(sha)&&evidence?.sha===sha,
  'Missing or mismatched browser revision');
 const rows=[];
 for(const [key,label] of checks){
  // A missing, repeated or substituted engine makes the entire review unavailable.
  const results=evidence.results?.[key];
  assert.ok(Array.isArray(results)&&results.length===browsers.length&&
   browsers.every((engine,i)=>results[i]===engine),'Incomplete browser evidence for '+key);
  rows.push('| '+label+' | Pass | Pass | Pass |');
 }
 return ['## Boustio browser review','',sha,'',
  'Synthetic accounts on local emulators only. All seven launch gates remain OPEN.','',
  '| Check | Chromium | Firefox | WebKit |','| --- | --- | --- | --- |',...rows,'',
  '[Samsung review steps](https://github.com/nathanboustead85-bit/SalonBook-Pro/blob/'+sha+
   '/docs/customer-account-launch-gates.md#review-automatic-clearance-after-emulator-revocation-on-samsung)','',
  'No physical device, staging or production approval.',''].join('\n');
}

if(require.main===module){
 const evidence=JSON.parse(fs.readFileSync('browser-review.json','utf8'));
 const report=render(evidence,process.env.GITHUB_SHA);
 fs.appendFileSync(process.env.GITHUB_STEP_SUMMARY,report);
}
module.exports={render};
