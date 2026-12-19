const {createHash}=require('node:crypto');
const {validCalendarText,catalogueEntry}=require('./staging-calendar-contract.cjs');
const {verifySession}=require('./staging-auth-adapter.cjs');
const OWNER='E5sYhpGqSbbUERwRm72GGP8LA0o2';
const hash=s=>createHash('sha256').update(s).digest('hex');
const slug='test-'+hash(OWNER).slice(0,32);
const project='boustio-staging';
const validId=s=>typeof s==='string'&&/^[A-Za-z0-9_-]{1,80}$/.test(s);
// Match the shared UK availability rule for new slots in this standalone writer.
const londonHour=new Intl.DateTimeFormat('en-GB',{timeZone:'Europe/London',hour:'2-digit',hourCycle:'h23'});
function overlapsSpringGap(date,start,end){
 return start<120&&end>60&&londonHour.format(new Date(date+'T00:00:00Z'))==='00'&&
  londonHour.format(new Date(date+'T01:00:00Z'))==='02';
}
function createSyntheticBooking({db,auth,clock,environment,verify=verifySession}){
 if(db?.databaseId!=='boustio-synthetic'||db?.projectId!==project||(verify===verifySession&&auth?.app?.options?.projectId!==project)||typeof verify!=='function'||typeof clock!=='function'||environment?.GCLOUD_PROJECT!==project||environment.FIRESTORE_EMULATOR_HOST||environment.FIREBASE_AUTH_EMULATOR_HOST)throw Error('Wrong project');
 return async req=>{
  if(req.method!=='POST'||req.url!=='/api/synthetic-booking'||req.origin!=='https://boustio-staging.web.app')return {status:403};
  let session,started;
  try{
   started=clock();
   if(!Number.isFinite(started)||started<0)return {status:503};
   session=await verify(req.authorization,auth,started);
  }catch{return {status:503};}
  if(session?.uid!==OWNER||session.projectId!==project||session.verified!==true||session.revoked!==false||session.emailVerified!==true||session.provider!=='password'||!Number.isFinite(session.expiresAt)||session.expiresAt<=started)return {status:401};
  const expired=new Error('Session no longer current');
  function requireCurrent(){
   const now=clock();
   if(!Number.isFinite(now)||now<started||now>=session.expiresAt)throw expired;
  }
  try{requireCurrent();}catch(error){return {status:error===expired?401:503};}
  const b=req.body;
  if(!b||Object.keys(b).sort().join(',')!=='date,requestId,serviceId,staffId,start'||![b.requestId,b.serviceId,b.staffId].every(validId)||typeof b.date!=='string'||!/^20\d\d-\d\d-\d\d$/.test(b.date)||typeof b.start!=='string'||!/^([01]\d|2[0-3]):[0-5]\d$/.test(b.start))return {status:400};
  const date=new Date(b.date+'T00:00:00Z');
  if(!Number.isFinite(+date)||date.toISOString().slice(0,10)!==b.date)return {status:400};
  const business=db.collection('previewBusinesses').doc(slug);
  const setup=db.collection('syntheticBusinessSetup').doc(OWNER);
  const id=hash(OWNER+':'+b.requestId),fingerprint=hash(JSON.stringify([b.date,b.start,b.serviceId,b.staffId]));
  const receipt=business.collection('bookingRequests').doc(id),appointment=business.collection('appointments').doc(id);
  try{
   const result=await db.runTransaction(async tx=>{
    // Firestore may retry the callback after waiting for another writer.
    requireCurrent();
    async function read(ref){
     const snapshot=await tx.get(ref);
     requireCurrent();
     return snapshot;
    }
    const s=(await read(setup)).data(),c=(await read(business)).data();
    if(!s?.details||c?.syntheticOwner!==OWNER||c.business?.slug!==slug||c.business?.acceptingBookings!==false||c.syntheticBookingTest!==true)return {status:403};
    const previous=(await read(receipt)).data();
    if(previous&&(previous.synthetic!==true||previous.fingerprint!==fingerprint))return {status:409};
    const service=catalogueEntry(c.services,b.serviceId),staff=catalogueEntry(c.staff,b.staffId);
    if(!previous&&(!service||!staff))return {status:400};
    // Both new visits and recovered receipts need labels in the current calendar.
    if(!validCalendarText(service?.name)||!validCalendarText(staff?.name))return {status:503};
    if(previous){
     const saved=(await read(appointment)).data();
     if(!saved||saved.synthetic!==true||saved.status!=='confirmed'||saved.date!==b.date||saved.start!==b.start||saved.staffId!==b.staffId||saved.serviceId!==b.serviceId)return {status:503};
     // A confirmed replay must still be readable by the Android calendar.
     if(!Number.isSafeInteger(saved.revision)||saved.revision<0)return {status:503};
     if(typeof saved.end!=='string'||!/^([01][0-9]|2[0-3]):[0-5][0-9]$/.test(saved.end))return {status:503};
     const minute=value=>Number(value.slice(0,2))*60+Number(value.slice(3));
     const from=minute(saved.start),to=minute(saved.end);
     if(from%5||to%5||to<=from||to-from>180)return {status:503};
     if(Object.hasOwn(previous,'durationMinutes')&&previous.durationMinutes!==to-from)return {status:503};
     // A neighbouring slot can belong to another visit, never this one.
     // Check within the same day, even when the receipt includes a duration.
     for(const minute of [from-5,to]){
      if(minute<0||minute>=1440)continue;
      const boundary=business.collection('bookingLocks').doc(hash(b.date+':'+b.staffId+':'+minute));
      if((await read(boundary)).data()?.appointmentId===id)return {status:503};
     }
     for(let t=from;t<to;t+=5){
      const lock=(await read(business.collection('bookingLocks').doc(hash(b.date+':'+b.staffId+':'+t)))).data();
      if(lock?.synthetic!==true||lock.appointmentId!==id)return {status:503};
     }
     return {status:200,body:{synthetic:true,appointmentId:id,acceptingBookings:false}};
    }
    if(!Number.isInteger(service.durationMinutes)||service.durationMinutes<5||service.durationMinutes>180)return {status:400};
    const slot=c.syntheticTestSlots?.find(x=>x.date===b.date&&x.start===b.start&&x.staffId===b.staffId&&x.serviceId===b.serviceId);
    if(!slot)return {status:409};
    const [h,m]=b.start.split(':').map(Number),start=h*60+m,end=start+service.durationMinutes;
    if(end>1440||start%5||end%5||end===1440)return {status:400};
    if(overlapsSpringGap(b.date,start,end))return {status:400};
    const locks=[];
    for(let t=start;t<end;t+=5)locks.push(business.collection('bookingLocks').doc(hash(b.date+':'+b.staffId+':'+t)));
    for(const lock of locks)if((await read(lock)).exists)return {status:409};
    if((await read(appointment)).exists)return {status:409};
    requireCurrent();
    for(const lock of locks)tx.create(lock,{synthetic:true,appointmentId:id});
    tx.create(appointment,{synthetic:true,date:b.date,start:b.start,end:String(Math.floor(end/60)).padStart(2,'0')+':'+String(end%60).padStart(2,'0'),serviceId:b.serviceId,staffId:b.staffId,status:'confirmed',revision:1});
    tx.create(receipt,{synthetic:true,fingerprint,durationMinutes:service.durationMinutes});
    return {status:200,body:{synthetic:true,appointmentId:id,acceptingBookings:false}};
   });
   // A commit can finish after expiry. A renewed session can recover by request ID.
   requireCurrent();
   return result;
  }catch(error){return {status:error===expired?401:503};}
 };
}
module.exports={createSyntheticBooking};
