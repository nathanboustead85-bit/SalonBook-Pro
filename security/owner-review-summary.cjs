'use strict';
const fs=require('node:fs');
// Public labels only. Never echo raw test output into a rendered review.
const checks=[
 ['G1','Project checks before reads and SDK startup',
  'staging review trust requires every recorded condition independently',
  'staging review subject and protected workflow match the approved reader revision',
  'staging needs an explicit protected inventory and separately recorded project evidence',
  'IAM review excludes conflicting project labels and invisible evidence references',
  'wrong project and scope rejected before reads',
  'all three runtime loaders reject wrong project and emulator environments before SDK initialization'],
 ['G2','Session boundaries and interrupted account changes',
  'page exit clears private history and ignores an unfinished renewal',
  'offline and hidden previews discard in-flight history until a fresh server response',
  'a previous customer history body finishing after account switch cannot replace the new view',
  'expiry while final verification is pending withholds populated and empty calendars',
  'revocation during read clears result',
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
 ['G3','Owner and database scope',
  'missing service or staff IDs cannot join an appointment to an unnamed catalogue key',
  'foreign business prevents appointment reads',
  'each emulator rules file matches its own reviewed checksum and configuration',
  'post-read identity changes discard both empty and populated calendar outcomes',
  'calendar entry rejects default, missing and other database IDs before Firestore access'],
 ['G4','App Check register and dependency report parser',
  'Android provider inventory rejects edges outside the requested report',
  'No live activation or Android appointment mutation',
  'Android inventory distinguishes Play Integrity from the debug provider',
  'provider evidence belongs to one module and a completed Gradle invocation',
  'a blank line cannot hide later provider edges from the inventory',
  'a second configuration cannot supply ambiguous provider evidence',
  'network emulator and staging preview each require their own Android dependency report'],
 ['G5','Booking recovery, receipts and locks',
  'broken calendar characters never replace a valid appointment on Android',
  'reauthentication after committed response expiry retains one booking',
  'calendar text accepted for delivery is readable by Android',
  'fresh submission after a lost confirmation cannot duplicate the visit or claim the original receipt',
  'a shortened appointment cannot confirm the original longer reservation',
  'recovery checks the original duration even when trailing locks are missing',
  'a legacy booking can still be recovered beside an adjacent visit',
  'overlap and changed replay rejected without writes',
  'rescheduling requires a coherent date and time range before returning a calendar',
  'equal receipt counts cannot hide wrong request scope, revision or client acknowledgement',
  'incomplete lock snapshots cannot be treated as free appointment times',
  'an incomplete receipt, catalogue or appointment is never a new booking',
  'single reads distinguish an absent document from a missing document body',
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
  'synthetic booking preserves adjacent London slots and replay across seasonal changes',
  'reported calendar size must match the documents before projecting appointments',
  'an incomplete appointment snapshot cannot be reported as an empty owner calendar'],
 ['G6','Messaging limits and disabled payment flag',
  'practice payment responses respect the session that requested them',
  'a fresh message acknowledgement must match the transaction timestamp',
  'media cannot be sent without verified upload backend',
  'release gates remain open; no live Firebase integration',
  'invalid quota timestamps cannot authorise a synthetic message through another adapter',
  'quota recovers at one minute and a replay never consumes a slot',
  'image and voice limits are checked while all media remain unavailable',
  'a replay needs a valid stored timestamp and keeps the original time',
  'business message replay requires the original customer on the same thread'],
 ['G7','Stop, restore, rollback and recovery checks',
  'an invisible reference cannot count as verified release evidence',
  'delivery verification needs a visible single-line alert reference',
  'recovery evidence requires visible plan and reviewer details',
  'emergency stop needs every worker exit and a subsequent idle observation',
  'recovery objectives accept equality across offsets without approving any action',
  'late health and stale recovery point are independent, even within one millisecond',
  'recovery objectives require a distinct advance plan for the same synthetic exercise',
  'writer exit before commit leaves no synthetic records and permits one recovery',
  'writer exit immediately after commit preserves the complete export and blocks replacement',
  'matching recovery exports cannot confirm a visit with a contradictory booked duration',
  'interrupted synthetic recovery exposes no partial records and retries into an empty database',
  'a matching rollback inventory permits review only, including an unchanged backend',
  'a correct receipt with a missing or swapped replay fingerprint fails reconciliation',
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
  'backup preview rejects malformed JSON and non-array payloads in each field',
  'pilot checklist cannot infer scope, stop criteria or fallback from general readiness']
];
// Additional review links use the job revision and fixed public descriptions.
// Test numbers are resolved from this run, never carried over from a prior run.
const details=[
 ['G5','Same-slot timeouts','phase78-7-performance.md#check-same-slot-requests-after-a-timeout',
  'a timed-out contender finishing first cannot hide a still-running slot holder',
  'an earlier holder finishing cannot release waiters while a timed-out contender is active'],
 ['G6','Incomplete message text','phase78-8-review-handover.md#g6-owner-check-on-samsung',
  'incomplete emoji are rejected before storage while complete pairs fit the text limit'],
 ['G7','Recovery run ID','phase78-5-recovery.md#compare-recovery-time-and-recovery-point-on-samsung',
  'recovery evidence requires a visible run ID even when plan and report agree'],
 ['G7','Reschedule in the write-ahead log','phase78-5-recovery.md#check-a-reschedule-in-the-sqlite-write-ahead-log-on-samsung',
  'SQLite WAL snapshot keeps a committed reschedule and excludes a pending cancellation'],
 ['G7','Worker inventory','phase78-4-cloud-stop-verification.md#compare-the-worker-inventory-on-samsung',
  'a stop report cannot omit a worker from the separate inventory at the same instant'],
 ['G7','Paired dispatch','phase78-7-performance.md#separate-dispatch-order-from-booking-outcome-at-100-clients',
  'paired dispatch preserves all 100 users and places both contenders for each slot together']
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
 if(plans.length!==1||plans.some(line=>line!=='1..'+counts.tests)||
    lines.filter(line=>/^ok /.test(line)).some((line,i)=>!line.startsWith('ok '+(i+1)+' - ')||/\s#\s*(skip|todo)\b/i.test(line)))
  throw Error('Incomplete or ambiguous test numbering');
 const result=['## Boustio owner review','',sha,'',
  counts.pass+' isolated tests passed. All seven launch gates remain OPEN.',''];
 const docs='https://github.com/nathanboustead85-bit/SalonBook-Pro/blob/'+sha+'/docs/';
 function references(id,names){
  const numbers=names.map(name=>{
   const index=passed.indexOf(name);
   if(index<0||index!==passed.lastIndexOf(name))throw Error(id+' missing or duplicate result');
   return index+1;
  });
  return numbers.sort((a,b)=>a-b).map(n=>'`ok '+n+' -`').join(', ');
 }
 for(const [id,label,...names] of checks){
  result.push('- **'+id+'** '+label+' — offline check passed. Find '+references(id,names)+'.');
  for(const [gate,title,path,...results] of details){
   if(gate===id)result.push('  - ['+title+']('+docs+path+') — '+references(id,results)+'.');
  }
 }
 result.push('','[Samsung checklist]('+docs+'BOUSTIO-OWNER-REVIEW.md)',
  '','No staging verification, independent sign-off or launch approval.','');
 return result.join('\n');
}
if(require.main===module){
 const report=summarize(fs.readFileSync(process.argv[2],'utf8'),process.env.GITHUB_SHA);
 fs.appendFileSync(process.env.GITHUB_STEP_SUMMARY,report);
}
const requiredResults=Object.freeze([...checks.map(row=>row.slice(2)),...details.map(row=>row.slice(3))].flat());
module.exports={summarize,requiredResults};
