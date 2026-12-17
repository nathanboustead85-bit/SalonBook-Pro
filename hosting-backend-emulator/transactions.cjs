const {advanceDays,appointmentRevision}=require('./booking-revisions.cjs');
const {forBusiness}=require('./business-queue.cjs');
const {withLease}=require('./booking-lease.cjs');
function serialise(db,slug,work){
 return forBusiness(slug,()=>withLease(db,slug,
   ()=>runWithContentionRecovery(db,work),
   error=>confirmConflict(db,work,error)));
}
const {getFirestore}=require('firebase-admin/firestore');
const {createHash}=require('node:crypto');
const fixed=slug=>['demo-boustio','kody-blends'].includes(slug);
const valid=slug=>typeof slug==='string'&&(fixed(slug)||/^test-[a-f0-9]{32}$/.test(slug));
const scoped=(c,slug)=>fixed(slug)||(typeof c?.syntheticOwner==='string'&&slug==='test-'+createHash('sha256').update(c.syntheticOwner).digest('hex').slice(0,32));
const minutes=s=>typeof s==='string'&&/^([01]\d|2[0-3]):[0-5]\d$/.test(s)?Number(s.slice(0,2))*60+Number(s.slice(3)):NaN;
const label=t=>String(Math.floor(t/60)).padStart(2,'0')+':'+String(t%60).padStart(2,'0');
async function allowed(tx,ref,actor,action){
 if(!actor||typeof actor.uid!=='string'||!/^[-a-zA-Z0-9]{1,128}$/.test(actor.uid)||actor.business!==ref.id)return false;
 const m=(await tx.get(ref.collection('memberships').doc(actor.uid))).data();
 return !!m&&m.synthetic===true&&m.active===true&&m.uid===actor.uid&&m.business===ref.id&&(m.role==='OWNER'||(m.role==='EMPLOYEE'&&Array.isArray(m.grants)&&m.grants.includes(action)));
}
const {confirmConflict}=require('./confirm-conflict.cjs');
// Retry only explicitly aborted transactions, never an unknown commit outcome.
async function runWithContentionRecovery(db,work){
 for(let attempt=0;;attempt++){
  try{return await db.runTransaction(work);}
  catch(error){
   if(attempt>=2||!(error?.code===10||error?.code==='ABORTED'||error?.code==='aborted'))return confirmConflict(db,work,error);
   await new Promise(resolve=>setTimeout(resolve,100*(attempt+1)));
  }
 }
}
async function book(input,uid,actor=null){
 if(process.env.FIRESTORE_EMULATOR_HOST!=='127.0.0.1:8080')throw Error('Emulator required');
 const {slug,service,staff,date,start,key}=input;
 if(!valid(slug)||![service,staff,key].every(x=>typeof x==='string'&&/^[a-zA-Z0-9-]{1,80}$/.test(x))||typeof date!=='string'||!/^\d{4}-\d{2}-\d{2}$/.test(date)||!Number.isFinite(minutes(start))||minutes(start)%15)return {status:400};
 const d=new Date(date+'T00:00:00Z');
 if(!Number.isFinite(+d)||d.toISOString().slice(0,10)!==date||date<=new Intl.DateTimeFormat('en-CA',{timeZone:'Europe/London',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date()))return {status:400};
 const db=getFirestore(),ref=db.collection('previewBusinesses').doc(slug),id=ref.collection('appointments').doc('synthetic-'+key),lock=ref.collection('bookingLocks').doc(staff+'_'+date);
 return serialise(db,slug,async (tx,checking)=>{
 const [business,existing,guard]=await Promise.all([tx.get(ref),tx.get(id),tx.get(lock)]);
 if(actor!==null&&!(await allowed(tx,ref,actor,'CREATE')))return {status:403};
 const c=business.data();
 if(!c||!scoped(c,slug)||c.business.slug!==slug||c.business.published!==true||c.business.acceptingBookings!==false)return {status:404};
 const checkout=input.checkout;
 if(checkout!==undefined&&(actor!==null||fixed(slug)||typeof checkout!=='string'))return {status:400};
 // Older clients can recover a matching booking without supplying checkout terms.
 // A supplied choice must match. This path never changes the stored booking.
 if(existing.exists){
   const a=existing.data();
   if(a.synthetic!==true||a.owner!==uid||a.serviceId!==service||a.staffId!==staff||
      a.date!==date||a.start!==start||(checkout!==undefined&&a.checkout?.choice!==checkout))return {status:409};
   if(appointmentRevision(a)===null)return {status:409};
   // Never acknowledge a cancelled appointment as a successful active booking.
   if(a.status==='cancelled')return {status:410};
   if(Object.hasOwn(a,'checkout')&&!require('./shop-reconciliation.cjs').consistentCheckout(a.checkout))return {status:409};
   return a.status==='confirmed'?{status:200,id:id.id}:{status:409};
 }
 const s=c.services.find(x=>x.id===service&&x.active===true),m=c.staff.find(x=>x.id===staff&&x.active===true&&x.serviceIds.includes(service));
 if(!s||!m||!Number.isInteger(s.durationMinutes)||s.durationMinutes<=0)return {status:400};
 const day=['sunday','monday','tuesday','wednesday','thursday','friday','saturday'][d.getUTCDay()],h=(m.weeklySchedule||c.workingHours)[day],a=minutes(start),end=a+s.durationMinutes;
 if(!h||!(a>=minutes(h.open)&&end<=minutes(h.close)))return {status:409};
 const records=await tx.get(ref.collection('appointments').where('date','==',date));
 // The staff calendar counts every row, including cancelled visits.
 if(fixed(slug)&&records.docs.length>=500)return {status:409};
 const blocks=[...(m.weeklyBreaks||[]).filter(x=>x.day===day),...(m.timeOff||[]).filter(x=>x.date===date),...records.docs.map(x=>x.data()).filter(x=>x.staffId===staff&&x.status!=='cancelled')];
 if(blocks.some(x=>!(minutes(x.start)<minutes(x.end))||a<minutes(x.end)&&end>minutes(x.start)))return {status:409};
 // Protect the existing unpaged preview views. Project document IDs only,
 // and check after replay handling so a retry never consumes another slot.
 const visits=ref.collection('appointments');
 const historyRows=await tx.get(visits.where('owner','==',uid).limit(100).select());
 if(historyRows.size>=100)return {status:409};
 if(!fixed(slug)){
   const calendarRows=await tx.get(visits.limit(500).select());
   if(calendarRows.size>=500)return {status:409};
 }
 let agreed;
 if(checkout!==undefined){
   const {depositPolicy,selectDeposit,needsVisitHistory}=require('./shop-reconciliation.cjs');
   const plan=(await tx.get(ref.collection('privatePreview').doc('subscription'))).data();
   if(plan?.businessId!==slug||!require('../commercial/subscription-entitlements.cjs').entitlement(plan,slug,Date.now()).commercialAccess)return {status:403};
   const policy=await depositPolicy(tx,ref);
   const totalMinor=Math.round(s.price*100);
   if(typeof s.price!=='number'||!Number.isSafeInteger(totalMinor)||totalMinor<0||totalMinor>99999999||
      Math.abs(s.price*100-totalMinor)>0.00001)return {status:400};
   const needsHistory=needsVisitHistory(policy,service);
   const history=await require('./manual-payments.cjs').customerVisits(tx,ref,uid,needsHistory?date:undefined);
   if(!history)return {status:503};
   const returning=history.some(v=>v.outcome==='attended'&&v.date<date);
   const {depositMinor}=selectDeposit(policy,totalMinor,service,returning);
   const version=policy.version;
   const quote={totalMinor,depositMinor,version};
   if(checkout==='preview')return {status:200,quote};
   const mode=checkout.split(':')[0];
   if(!['required','full'].includes(mode)||checkout!==[mode,version,totalMinor,depositMinor].join(':'))return {status:412};
   agreed={...quote,choice:checkout,selectedMinor:mode==='full'?totalMinor:depositMinor};
 }
 if(!advanceDays(tx,[guard]))return {status:409};
 tx.create(id,{synthetic:true,serviceId:service,staffId:staff,date,start,end:label(end),status:'confirmed',owner:uid,revision:0,...(agreed?{checkout:agreed}:{})});
 return {status:201,id:id.id};
 });
}
async function manage(input,uid,businessScope=null){
 if(process.env.FIRESTORE_EMULATOR_HOST!=='127.0.0.1:8080')throw Error('Emulator required');
 const {slug,id,action,date,start,revision}=input;
 const owner=uid;
 if(!valid(slug)||!/^synthetic-[a-zA-Z0-9-]{1,80}$/.test(id)||typeof owner!=='string'||!owner||!['cancel','reschedule'].includes(action)||!Number.isSafeInteger(revision)||revision<0)return {status:400};
 const db=getFirestore(),ref=db.collection('previewBusinesses').doc(slug),doc=ref.collection('appointments').doc(id);
 return serialise(db,slug,async (tx,checking)=>{
 const [business,snap]=await Promise.all([tx.get(ref),tx.get(doc)]);
 if(businessScope!==null&&!(await allowed(tx,ref,businessScope,action==='cancel'?'CANCEL':'AMEND')))return {status:403};
 const c=business.data(),a=snap.data();
 if(!c||!scoped(c,slug)||c.business.slug!==slug||c.business.acceptingBookings!==false||!a||a.synthetic!==true||(businessScope!==null?false:a.owner!==owner))return {status:404};
 const rev=appointmentRevision(a);
 if(rev===null)return {status:409};
 // A retry can refer to an older revision, never one the diary has not reached.
 if(action==='cancel'&&a.status==='cancelled')return revision>rev?{status:409}:{status:200,revision:rev};
 // A matching move may have committed before the transport failed.
 if(checking&&action==='reschedule'&&rev!==revision&&a.date===date&&a.start===start)
   return {status:503};
 if(a.status!=='confirmed'||rev!==revision||rev===Number.MAX_SAFE_INTEGER)return {status:409};
 const oldLock=ref.collection('bookingLocks').doc(a.staffId+'_'+a.date);
 if(action==='cancel'){
 const guard=await tx.get(oldLock);
 if(!advanceDays(tx,[guard]))return {status:409};
 tx.update(doc,{status:'cancelled',revision:rev+1});
 return {status:200,revision:rev+1};
 }
 if(typeof date!=='string'||!/^\d{4}-\d{2}-\d{2}$/.test(date)||!Number.isFinite(minutes(start))||minutes(start)%15)return {status:400};
 const d=new Date(date+'T00:00:00Z');
 if(!Number.isFinite(+d)||d.toISOString().slice(0,10)!==date||date<=new Intl.DateTimeFormat('en-CA',{timeZone:'Europe/London',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date()))return {status:400};
 const s=c.services.find(x=>x.id===a.serviceId&&x.active===true),m=c.staff.find(x=>x.id===a.staffId&&x.active===true&&x.serviceIds.includes(a.serviceId));
 if(!s||!m||!Number.isInteger(s.durationMinutes)||s.durationMinutes<=0)return {status:409};
 const day=['sunday','monday','tuesday','wednesday','thursday','friday','saturday'][d.getUTCDay()],h=(m.weeklySchedule||c.workingHours)[day],t=minutes(start),end=t+s.durationMinutes;
 if(!h||!(t>=minutes(h.open)&&end<=minutes(h.close)))return {status:409};
 const newLock=ref.collection('bookingLocks').doc(a.staffId+'_'+date);
 const locks=oldLock.path===newLock.path?[oldLock]:[oldLock,newLock].sort((x,y)=>x.path.localeCompare(y.path));
 const guards=await Promise.all(locks.map(x=>tx.get(x)));
 const records=await tx.get(ref.collection('appointments').where('date','==',date));
 // Only a cross-day move consumes a new destination row.
 if(fixed(slug)&&a.date!==date&&records.docs.length>=500)return {status:409};
 const blocks=[...(m.weeklyBreaks||[]).filter(x=>x.day===day),...(m.timeOff||[]).filter(x=>x.date===date),...records.docs.filter(x=>x.id!==id).map(x=>x.data()).filter(x=>x.staffId===a.staffId&&x.status!=='cancelled')];
 if(blocks.some(x=>!(minutes(x.start)<minutes(x.end))||t<minutes(x.end)&&end>minutes(x.start)))return {status:409};
 if(!advanceDays(tx,guards))return {status:409};
 tx.update(doc,{date,start,end:label(end),revision:rev+1});
 return {status:200,revision:rev+1};
 });
}
module.exports={book,manage,allowed};
