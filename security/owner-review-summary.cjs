'use strict';
const fs=require('node:fs');
// Public labels only. Never echo raw test output into a rendered review.
const checks=[
 ['G1','Project checks before reads and SDK startup','wrong project and scope rejected before reads',
  'all three runtime loaders reject wrong project and emulator environments before SDK initialization'],
 ['G2','Session boundaries and interrupted account changes','revocation during read clears result',
  'session loss during token refresh prevents booking submission',
  'verification withdrawal during token refresh prevents submission',
  'session change during successful booking hides reference and prevents repeat',
  'unchanged verified session displays successful booking reference',
  'invalid website inputs never reach booking transport',
  'malformed confirmation preserves request identity for recovery',
  'unapproved account and unverified account cannot submit form',
  'wrong website origin cannot send booking request',
  'lost account action replies advise sign-in and never resubmit automatically',
  'customer preview retains valid edits but clears private content on rejected access',
  'expiry during a new reservation or receipt read stops the transaction',
  'automatic retry after expiry cannot restage a discarded reservation',
  'expiry after commit withholds the receipt until a verified retry',
  'incomplete account replies cannot unlock a reset or claim a successful change'],
 ['G3','Owner and database scope','foreign business prevents appointment reads',
  'each emulator rules file matches its own reviewed checksum and configuration',
  'post-read identity changes discard both empty and populated calendar outcomes',
  'calendar entry rejects default, missing and other database IDs before Firestore access'],
 ['G4','App Check register and dependency report parser','No live activation or Android appointment mutation',
  'Android inventory distinguishes Play Integrity from the debug provider',
  'provider evidence belongs to one module and a completed Gradle invocation',
  'a blank line cannot hide later provider edges from the inventory',
  'a second configuration cannot supply ambiguous provider evidence'],
 ['G5','Booking recovery, receipts and locks','reauthentication after committed response expiry retains one booking',
  'calendar text accepted for delivery is readable by Android',
  'fresh submission after a lost confirmation cannot duplicate the visit or claim the original receipt',
  'a shortened appointment cannot confirm the original longer reservation',
  'recovery checks the original duration even when trailing locks are missing',
  'a legacy booking can still be recovered beside an adjacent visit',
  'overlap and changed replay rejected without writes',
  'rescheduling requires a coherent date and time range before returning a calendar',
  'equal receipt counts cannot hide wrong request scope, revision or client acknowledgement',
  'equal lock counts cannot hide wrong slot owners, foreign locks or missing intervals',
  'a recovered visit must have a revision the Android calendar can read',
  'stored duration protects partial slots while legacy visits retain their interval checks',
  'recovery rejects a visit holding either adjacent lock without touching the inventory',
  'London spring gap rejects missing starts and intervals spanning skipped minutes',
  'London spring gap leaves adjacent half-open slots and ordinary Sundays available',
  'confirmation requires service and staff labels the Android calendar can display',
  'lost confirmation waits for a readable catalogue and preserves the original receipt',
  'ambiguous service or staff IDs block confirmation and recovery in either catalogue order',
  'synthetic booking rejects the London spring gap even in a listed slot without writing',
  'synthetic booking preserves adjacent London slots and replay across seasonal changes'],
 ['G6','Messaging limits and disabled payment flag','media cannot be sent without verified upload backend',
  'release gates remain open; no live Firebase integration',
  'invalid quota timestamps cannot authorise a synthetic message through another adapter',
  'quota recovers at one minute and a replay never consumes a slot',
  'image and voice limits are checked while all media remain unavailable',
  'a replay needs a valid stored timestamp and keeps the original time',
  'business message replay requires the original customer on the same thread'],
 ['G7','Stop, restore, rollback and recovery checks','emergency stop needs every worker exit and a subsequent idle observation',
  'recovery objectives accept equality across offsets without approving any action',
  'late health and stale recovery point are independent, even within one millisecond',
  'recovery objectives require a distinct advance plan for the same synthetic exercise',
  'writer exit before commit leaves no synthetic records and permits one recovery',
  'writer exit immediately after commit preserves the complete export and blocks replacement',
  'matching recovery exports cannot confirm a visit with a contradictory booked duration',
  'interrupted synthetic recovery exposes no partial records and retries into an empty database',
  'a matching rollback inventory permits review only, including an unchanged backend',
  'post-burst booking adds exactly one complete visit without disturbing earlier wins',
  'timed ramp stops at the first late or missing confirmation without reading a higher stage',
  'reopening catches a misplaced appointment key even when the payload matches',
  'reopening cannot hide an unexpected collection from the two-collection rehearsal',
  'matched historical exports reject a contradictory booked duration without requiring a grid',
  'rollback evidence from different runs cannot be combined even for identical releases',
  'a rollback inventory recorded after the observed start cannot establish the intended targets',
  'a stop report cannot select its own confirmation limit',
  'reopened SQLite rows preserve conflicting fields and fractional minutes for validation',
  'a separate SQLite restore detects a booking committed after the backup',
  'backup preview distinguishes missing local data from a verified empty list',
  'one stop report cannot verify two different load stages',
  'backup preview rejects malformed JSON and non-array payloads in each field']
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
 const plans=lines.filter(line=>line.startsWith('1..'));
 if(plans.length>1||plans.some(line=>line!=='1..'+counts.tests)||
    lines.filter(line=>/^ok /.test(line)).some((line,i)=>!line.startsWith('ok '+(i+1)+' - ')||/\s#\s*(skip|todo)\b/i.test(line)))
  throw Error('Incomplete or ambiguous test numbering');
 const result=['## Boustio owner review','',sha,'',
  counts.pass+' isolated tests passed. All seven launch gates remain OPEN.',''];
 for(const [id,label,...names] of checks){
  if(names.some(name=>passed.filter(value=>value===name).length!==1))throw Error(id+' missing or duplicate result');
  const numbers=names.map(name=>passed.indexOf(name)+1).sort((a,b)=>a-b);
  result.push('- **'+id+'** '+label+' — offline check passed. Find '+numbers.map(n=>'`ok '+n+' -`').join(', ')+'.');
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
