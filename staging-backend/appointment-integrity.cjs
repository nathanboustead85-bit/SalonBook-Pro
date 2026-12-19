'use strict';
const {createHash}=require('node:crypto');
const hash=s=>createHash('sha256').update(s).digest('hex');
const id=s=>typeof s==='string'&&/^[0-9a-f]{64}$/.test(s);
const time=s=>typeof s==='string'&&/^([01][0-9]|2[0-3]):[0-5][0-9]$/.test(s);
const minute=s=>Number(s.slice(0,2))*60+Number(s.slice(3));
// Offline complete inventory only; never grants runtime list access.
function verifyAppointmentInventory({appointments,locks,receipts}={}){
 if(![appointments,locks,receipts].every(Array.isArray))throw Error('Missing inventory');
 const index=rows=>{const m=new Map();for(const row of rows){if(!id(row?.id)||row.synthetic!==true||m.has(row.id))throw Error('Invalid inventory record');m.set(row.id,row);}return m;};
 const a=index(appointments),l=index(locks),r=index(receipts),expected=new Map();
 for(const [key,row] of a){
  if(!Number.isSafeInteger(row.revision)||row.revision<0)throw Error('Invalid appointment revision');
  if(row.status!=='confirmed'||!time(row.start)||!time(row.end)||typeof row.date!=='string'||!/^20[0-9]{2}-[0-9]{2}-[0-9]{2}$/.test(row.date)||!['staffId','serviceId'].every(k=>typeof row[k]==='string'&&/^[A-Za-z0-9_-]{1,80}$/.test(row[k])))throw Error('Invalid appointment');
  const date=new Date(row.date+'T00:00:00Z');if(!Number.isFinite(+date)||date.toISOString().slice(0,10)!==row.date)throw Error('Invalid date');
  const start=minute(row.start),end=minute(row.end);
  if(start%5||end%5||end<=start||end-start>180)throw Error('Invalid duration');
  if(r.get(key)?.fingerprint!==hash(JSON.stringify([row.date,row.start,row.serviceId,row.staffId])))throw Error('Receipt mismatch');
  const receipt=r.get(key);
  if(Object.hasOwn(receipt,'durationMinutes')&&receipt.durationMinutes!==end-start)throw Error('Receipt duration mismatch');
  for(let t=start;t<end;t+=5){const lock=hash(row.date+':'+row.staffId+':'+t);if(expected.has(lock))throw Error('Overlapping appointments');expected.set(lock,key);}
 }
 if(r.size!==a.size||l.size!==expected.size)throw Error('Inventory count mismatch');
 for(const [key,owner] of expected)if(l.get(key)?.appointmentId!==owner)throw Error('Lock mismatch');
 return {appointments:a.size,locks:l.size,receipts:r.size};
}
module.exports={verifyAppointmentInventory};
