'use strict';
// Test-only storage. No external input, production adapters or restore endpoint.
const test=require('node:test');
const assert=require('node:assert/strict');
const {DatabaseSync}=require('node:sqlite');
const {mkdtempSync,rmSync,existsSync}=require('node:fs');
const {tmpdir}=require('node:os');
const {join,dirname}=require('node:path');
const {spawnSync}=require('node:child_process');
const {createHash}=require('node:crypto');
const {rehearseRecovery,compareRecoveredExport}=require('../sync/migration-recovery.cjs');

const businessId='demo-recovery';
const customers=['fictional-a','fictional-b'].map(id=>({id,businessId,profile:{label:id}}));
const appointments=customers.map(({id},i)=>({
 id:'visit-'+i,businessId,customerId:id,staffId:'fictional-staff',status:'confirmed',
 date:'2027-01-08',startMinute:540+i*30,endMinute:570+i*30
}));
const source=JSON.stringify({schemaVersion:1,businessId,customers,appointments});
const hash=text=>createHash('sha256').update(text).digest('hex');
const digest=hash(source);
const inputs=[{uid:businessId,verified:true},businessId,source,
 {businessId,digest,sourceRevision:7,appointmentCount:2,customerCount:2},{revision:7,digest}];

function target(t){
 const dir=mkdtempSync(join(tmpdir(),'boustio-rehearsal-'));
 t.after(()=>rmSync(dir,{recursive:true,force:true}));
 const file=join(dir,'empty.db');
 const db=new DatabaseSync(file);
 try{
  db.exec('CREATE TABLE rows(kind TEXT, id TEXT, payload TEXT, PRIMARY KEY(kind,id))');
 }finally{db.close()}
 return file;
}
function read(db){
 const result={customers:[],appointments:[]};
 for(const {kind,id,payload} of db.prepare('SELECT kind,id,payload FROM rows ORDER BY id DESC').all()){
  if(kind!=='customers'&&kind!=='appointments')throw Error('Unexpected collection');
  const record=JSON.parse(payload);
  if(record?.id!==id)throw Error('Stored identity mismatch');
  // Use the parsed ID only for the key check. Preserve every original JSON token
  // for the backup validator, including repeated keys and exact decimal values.
  result[kind].push(payload);
 }
 return `{"schemaVersion":1,"businessId":${JSON.stringify(businessId)},"customers":[${result.customers.join(',')}],"appointments":[${result.appointments.join(',')}]}`;
}
function reopen(file){
 const db=new DatabaseSync(file,{readOnly:true});
 try{return read(db)}finally{db.close()}
}
function compare(snapshot){
 return compareRecoveredExport(...inputs,snapshot,hash(snapshot));
}
function attempt(file,{interrupt=false,reassign=false}={}){
 assert.equal(rehearseRecovery(...inputs).restoreAllowed,false);
 const db=new DatabaseSync(file);
 try{
  db.exec('BEGIN IMMEDIATE');
  if(db.prepare('SELECT 1 FROM rows LIMIT 1').get())throw Error('Target occupied');
  const insert=db.prepare('INSERT INTO rows VALUES (?,?,?)');
  const data=JSON.parse(source);
  if(reassign)data.appointments[0].customerId=data.customers[1].id;
  for(const kind of ['customers','appointments']){
   for(const row of data[kind]){
    insert.run(kind,row.id,JSON.stringify(row));
    if(interrupt&&kind==='appointments'){
     assert.equal(db.prepare('SELECT COUNT(*) AS n FROM rows').get().n,3);
     assertEmpty(file);
     return; // Close with an incomplete transaction.
    }
   }
  }
  assert.equal(compare(read(db)).state,'export-matched');
  db.exec('COMMIT');
 }finally{db.close()}
}
function assertEmpty(file){
 const data=JSON.parse(reopen(file));
 assert.deepEqual(data.customers,[]);
 assert.deepEqual(data.appointments,[]);
}

test('interrupted synthetic recovery exposes no partial records and retries into an empty database',t=>{
 const file=target(t);
 attempt(file,{interrupt:true});
 assertEmpty(file);
 attempt(file);
 const saved=reopen(file);
 assert.notEqual(saved,source); // Independent ordering.
 assert.deepEqual(compare(saved),{state:'export-matched',migrationAllowed:false,restoreAllowed:false,writes:0});
 assert.throws(()=>attempt(file),/Target occupied/);
 assert.equal(reopen(file),saved);
});

test('reassigned visit aborts the synthetic recovery transaction despite matching counts',t=>{
 const file=target(t);
 assert.throws(()=>attempt(file,{reassign:true}),/Recovery export mismatch/);
 assertEmpty(file);
});

// Run in the temporary directory prepared by target(). The child only opens
// empty.db and exits without calling close or any JavaScript cleanup handler.
function exitWriter(file,commit){
 assert.equal(rehearseRecovery(...inputs).restoreAllowed,false);
 const child=spawnSync(process.execPath,['-e',`
  const {DatabaseSync}=require('node:sqlite');
  const db=new DatabaseSync('empty.db');
  const data=JSON.parse(process.argv[1]);
  db.exec('PRAGMA journal_mode=DELETE');
  db.exec('BEGIN IMMEDIATE');
  const insert=db.prepare('INSERT INTO rows VALUES (?,?,?)');
  for(const kind of ['customers','appointments']){
   for(const row of data[kind])insert.run(kind,row.id,JSON.stringify(row));
  }
  if(db.prepare('SELECT COUNT(*) AS n FROM rows').get().n!==4)throw Error('Incomplete rehearsal');
  if(process.argv[2]==='before')process.exit(73);
  db.exec('COMMIT');
  process.exit(74);
 `,source,commit?'after':'before'],{cwd:dirname(file),timeout:10000});
 assert.ifError(child.error);
 assert.equal(child.signal,null);
 assert.equal(child.status,commit?74:73);
 assert.equal(existsSync(file+'-journal'),!commit);
}

test('writer exit before commit leaves no synthetic records and permits one recovery',t=>{
 const file=target(t);
 exitWriter(file,false);
 assertEmpty(file);
 attempt(file);
 assert.equal(compare(reopen(file)).state,'export-matched');
 assert.throws(()=>attempt(file),/Target occupied/);
});

test('writer exit immediately after commit preserves the complete export and blocks replacement',t=>{
 const file=target(t);
 exitWriter(file,true);
 const saved=reopen(file);
 assert.deepEqual(compare(saved),{state:'export-matched',migrationAllowed:false,restoreAllowed:false,writes:0});
 assert.throws(()=>attempt(file),/Target occupied/);
 assert.equal(reopen(file),saved);
});

test('reopening catches a misplaced appointment key even when the payload matches',t=>{
 const file=target(t);
 attempt(file);
 const db=new DatabaseSync(file);
 try{
  db.prepare("UPDATE rows SET id=? WHERE kind='appointments' AND id=?").run('wrong-key','visit-0');
 }finally{db.close()}
 assert.throws(()=>compare(reopen(file)),/Stored identity mismatch/);
 assert.throws(()=>attempt(file),/Target occupied/);
});

test('reopening cannot hide an unexpected collection from the two-collection rehearsal',t=>{
 const file=target(t);
 attempt(file);
 const db=new DatabaseSync(file);
 try{
  db.prepare('INSERT INTO rows VALUES (?,?,?)').run('unexpected','extra','{}');
 }finally{db.close()}
 assert.throws(()=>compare(reopen(file)),/Unexpected collection/);
 assert.throws(()=>attempt(file),/Target occupied/);
});

test('reopened SQLite rows preserve conflicting fields and fractional minutes for validation',t=>{
 const original=JSON.stringify(appointments[0]);
 for(const payload of [
  original.replace('"customerId":','"customerId":"fictional-b","customerId":'),
  original.replace('"startMinute":540','"startMinute":540.00000000000001')
 ]){
  // Parsing and re-serializing the row first would silently erase the discrepancy.
  assert.notEqual(payload,original);
  assert.deepEqual(JSON.parse(payload),appointments[0]);
  const file=target(t);
  attempt(file);
  const db=new DatabaseSync(file);
  try{
   assert.equal(db.prepare("UPDATE rows SET payload=? WHERE kind='appointments' AND id='visit-0'").run(payload).changes,1);
  }finally{db.close()}
  assert.throws(()=>compare(reopen(file)),/Recovery export mismatch/);
  assert.throws(()=>attempt(file),/Target occupied/);
 }
});

test('a separate SQLite restore detects a booking committed after the backup',t=>{
 const {copyFileSync,constants,readFileSync,writeFileSync}=require('node:fs');
 const file=target(t);
 attempt(file);
 const dir=dirname(file);
 const early=join(dir,'early.db'),latest=join(dir,'latest.db');
 const next={...appointments[1],id:'visit-2',startMinute:600,endMinute:630};
 const db=new DatabaseSync(file);
 try{
  // The source stays open, but each completed SQLite image stands alone.
  const snapshot=db.prepare('VACUUM INTO ?');
  snapshot.run(early);
  db.prepare('INSERT INTO rows VALUES (?,?,?)').run('appointments',next.id,JSON.stringify(next));
  snapshot.run(latest);
 }finally{db.close()}
 const current=JSON.stringify({...JSON.parse(source),appointments:[...appointments,next]});
 const currentDigest=hash(current);
 const checkCurrent=raw=>compareRecoveredExport(inputs[0],businessId,current,
  {businessId,digest:currentDigest,sourceRevision:8,appointmentCount:3,customerCount:2},
  {revision:8,digest:currentDigest},raw,hash(raw));
 const original=reopen(file);
 assert.equal(checkCurrent(original).state,'export-matched');
 const earlyHash=hash(readFileSync(early)),latestHash=hash(readFileSync(latest));
 const restore=(image,expected,destination)=>{
  assert.equal(hash(readFileSync(image)),expected);
  copyFileSync(image,destination,constants.COPYFILE_EXCL);
  assert.equal(hash(readFileSync(destination)),expected);
  const restored=new DatabaseSync(destination,{readOnly:true});
  try{
   assert.equal(restored.prepare('PRAGMA integrity_check').get().integrity_check,'ok');
   return read(restored);
  }finally{restored.close()}
 };
 const damaged=join(dir,'truncated.db'),unused=join(dir,'unused.db');
 writeFileSync(damaged,readFileSync(latest).subarray(0,-1),{flag:'wx'});
 assert.throws(()=>restore(damaged,latestHash,unused),{code:'ERR_ASSERTION'});
 assert.equal(existsSync(unused),false);
 const stale=join(dir,'restored-early.db');
 const older=restore(early,earlyHash,stale);
 assert.equal(compare(older).state,'export-matched');
 assert.throws(()=>checkCurrent(older),/Recovery export mismatch/);
 assert.throws(()=>restore(latest,latestHash,stale),{code:'EEXIST'});
 assert.equal(reopen(stale),older);

 const fresh=join(dir,'restored-latest.db');
 const start=process.hrtime.bigint();
 const recovered=restore(latest,latestHash,fresh);
 assert.equal(checkCurrent(recovered).state,'export-matched');
 const elapsed=process.hrtime.bigint()-start;
 assert.equal(reopen(file),original);
 assert.equal(hash(readFileSync(early)),earlyHash);
 assert.equal(hash(readFileSync(latest)),latestHash);
 t.diagnostic('SQLite only, fresh image through export comparison (microseconds) '+elapsed/1000n);
});

test('SQLite WAL snapshot keeps a committed reschedule and excludes a pending cancellation',t=>{
 const {copyFileSync,constants,statSync}=require('node:fs');
 const file=target(t);
 attempt(file);
 const mainOnly=join(dirname(file),'main-only.db');
 const snapshot=join(dirname(file),'snapshot.db');
 const moved={...appointments[0],startMinute:600,endMinute:630};
 const current=JSON.stringify({schemaVersion:1,businessId,customers,appointments:[moved,appointments[1]]});
 const currentDigest=hash(current);
 const verify=raw=>compareRecoveredExport(inputs[0],businessId,current,
  {...inputs[3],sourceRevision:8,digest:currentDigest},{revision:8,digest:currentDigest},raw,hash(raw));
 function inspect(path){
  const db=new DatabaseSync(path,{readOnly:true});
  try{
   assert.equal(db.prepare('PRAGMA integrity_check').get().integrity_check,'ok');
   return read(db);
  }finally{db.close()}
 }

 const writer=new DatabaseSync(file);
 try{
  assert.equal(writer.prepare('PRAGMA journal_mode=WAL').get().journal_mode,'wal');
  writer.exec('PRAGMA wal_autocheckpoint=0');
  const update=writer.prepare("UPDATE rows SET payload=? WHERE kind='appointments' AND id=?");
  assert.equal(update.run(JSON.stringify(moved),moved.id).changes,1);
  assert.ok(statSync(file+'-wal').size>0);
  // Negative control only. The writer is idle and no checkpoint can run.
  copyFileSync(file,mainOnly,constants.COPYFILE_EXCL);
  const stale=inspect(mainOnly);
  assert.equal(compare(stale).state,'export-matched');
  assert.throws(()=>verify(stale),/Recovery export mismatch/);

  writer.exec('BEGIN IMMEDIATE');
  assert.equal(update.run(JSON.stringify({...moved,status:'cancelled'}),moved.id).changes,1);
  assert.throws(()=>verify(read(writer)),/Recovery export mismatch/);
  const reader=new DatabaseSync(file);
  try{
   reader.prepare('VACUUM INTO ?').run(snapshot);
  }finally{reader.close()}
  writer.exec('ROLLBACK');
 }finally{writer.close()}

 const recovered=inspect(snapshot);
 assert.deepEqual(verify(recovered),{state:'export-matched',migrationAllowed:false,restoreAllowed:false,writes:0});
 assert.equal(reopen(file),recovered);
 assert.throws(()=>attempt(snapshot),/Target occupied/);
 assert.equal(reopen(snapshot),recovered);
});
