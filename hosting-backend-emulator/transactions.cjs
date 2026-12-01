const {getFirestore}=require('firebase-admin/firestore');
const minutes=s=>typeof s==='string'&&/^([01]\d|2[0-3]):[0-5]\d$/.test(s)?Number(s.slice(0,2))*60+Number(s.slice(3)):NaN;
const label=t=>String(Math.floor(t/60)).padStart(2,'0')+':'+String(t%60).padStart(2,'0');
async function book(input){
 if(process.env.FIRESTORE_EMULATOR_HOST!=='127.0.0.1:8080')throw Error('Emulator required');
 const {slug,service,staff,date,start,key}=input;
 if(!['demo-boustio','kody-blends'].includes(slug)||![service,staff,key].every(x=>typeof x==='string'&&/^[a-zA-Z0-9-]{1,80}$/.test(x))||typeof date!=='string'||!/^\d{4}-\d{2}-\d{2}$/.test(date)||!Number.isFinite(minutes(start))||minutes(start)%15)return {status:400};
 const d=new Date(date+'T00:00:00Z');
 if(!Number.isFinite(+d)||d.toISOString().slice(0,10)!==date||date<=new Intl.DateTimeFormat('en-CA',{timeZone:'Europe/London',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date()))return {status:400};
 const db=getFirestore(),ref=db.collection('previewBusinesses').doc(slug),id=ref.collection('appointments').doc('synthetic-'+key),lock=ref.collection('bookingLocks').doc(staff+'_'+date);
 return db.runTransaction(async tx=>{
 const [business,existing,guard]=await Promise.all([tx.get(ref),tx.get(id),tx.get(lock)]);
 const c=business.data();
 if(!c||c.business.slug!==slug||c.business.published!==true||c.business.acceptingBookings!==false)return {status:404};
 if(existing.exists){const a=existing.data();return a.synthetic===true&&a.serviceId===service&&a.staffId===staff&&a.date===date&&a.start===start?{status:200,id:id.id}:{status:409};}
 const s=c.services.find(x=>x.id===service&&x.active===true),m=c.staff.find(x=>x.id===staff&&x.active===true&&x.serviceIds.includes(service));
 if(!s||!m||!Number.isInteger(s.durationMinutes)||s.durationMinutes<=0)return {status:400};
 const day=['sunday','monday','tuesday','wednesday','thursday','friday','saturday'][d.getUTCDay()],h=(m.weeklySchedule||c.workingHours)[day],a=minutes(start),end=a+s.durationMinutes;
 if(!h||!(a>=minutes(h.open)&&end<=minutes(h.close)))return {status:409};
 const records=await tx.get(ref.collection('appointments').where('date','==',date));
 const blocks=[...(m.weeklyBreaks||[]).filter(x=>x.day===day),...(m.timeOff||[]).filter(x=>x.date===date),...records.docs.map(x=>x.data()).filter(x=>x.staffId===staff&&x.status!=='cancelled')];
 if(blocks.some(x=>!(minutes(x.start)<minutes(x.end))||a<minutes(x.end)&&end>minutes(x.start)))return {status:409};
 tx.set(lock,{revision:(guard.data()?.revision||0)+1});
 tx.create(id,{synthetic:true,serviceId:service,staffId:staff,date,start,end:label(end),status:'confirmed'});
 return {status:201,id:id.id};
 });
}
module.exports={book};
