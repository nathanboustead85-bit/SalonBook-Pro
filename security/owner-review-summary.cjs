'use strict';
const fs=require('node:fs');
// Public labels only. Never echo raw test output into a rendered review.
const checks=[
 ['G1','Project isolation','wrong project and scope rejected before reads'],
 ['G2','Session expiry and revocation','revocation during read clears result',
  'session loss during token refresh prevents booking submission',
  'verification withdrawal during token refresh prevents submission',
  'session change during successful booking hides reference and prevents repeat',
  'unchanged verified session displays successful booking reference',
  'invalid website inputs never reach booking transport',
  'malformed confirmation preserves request identity for recovery',
  'unapproved account and unverified account cannot submit form',
  'wrong website origin cannot send booking request'],
 ['G3','Owner scope','foreign business prevents appointment reads'],
 ['G4','App Check enforcement flag stays off','No live activation or Android appointment mutation'],
 ['G5','Same booking after renewed sign-in','reauthentication after committed response expiry retains one booking',
  'overlap and changed replay rejected without writes'],
 ['G6','Media blocked and payments disabled','media cannot be sent without verified upload backend',
  'release gates remain open; no live Firebase integration'],
 ['G7','Stop evidence validation','emergency stop needs every worker exit and a subsequent idle observation']
];
function summarize(tap,sha){
 if(!/^[a-f0-9]{40}$/.test(sha))throw Error('Missing revision');
 const lines=tap.split(/\r?\n/);
 const counts={};
 for(const key of ['tests','pass','fail','cancelled','skipped','todo']){
  const values=lines.filter(line=>line.startsWith('# '+key+' '));
  if(values.length!==1||!/^# \w+ \d+$/.test(values[0]))throw Error('Incomplete test totals');
  counts[key]=Number(values[0].split(' ')[2]);
 }
 const passed=lines.filter(line=>/^ok \d+ - /.test(line)).map(line=>line.replace(/^ok \d+ - /,''));
 if(counts.tests!==counts.pass||counts.pass!==passed.length||counts.fail||counts.cancelled||
    counts.skipped||counts.todo||lines.some(line=>/^not ok |^Bail out!/.test(line)))throw Error('Incomplete offline run');
 const result=['## Boustio owner review','',sha,'',
  counts.pass+' isolated tests passed. All seven launch gates remain OPEN.',''];
 for(const [id,label,...names] of checks){
  if(names.some(name=>passed.filter(value=>value===name).length!==1))throw Error(id+' missing or duplicate result');
  result.push('- **'+id+'** '+label+' — offline check passed');
 }
 result.push('','[Samsung checklist](https://github.com/nathanboustead85-bit/SalonBook-Pro/blob/'+sha+'/docs/BOUSTIO-OWNER-REVIEW.md)',
  '','No staging verification, independent sign-off or launch approval.','');
 return result.join('\n');
}
if(require.main===module){
 const report=summarize(fs.readFileSync(process.argv[2],'utf8'),process.env.GITHUB_SHA);
 fs.appendFileSync(process.env.GITHUB_STEP_SUMMARY,report);
}
module.exports={summarize};
