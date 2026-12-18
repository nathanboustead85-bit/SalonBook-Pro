'use strict';
const {advanceDays}=require('./booking-revisions.cjs');
const {createHash,randomUUID}=require('node:crypto');
const {withLease}=require('./booking-lease.cjs');
const {entitlement}=require('../commercial/subscription-entitlements.cjs');
const hash=v=>createHash('sha256').update(v).digest('hex');
const fields=['name','email','date','start','service','staff'];
const {contactFields:extras,mappedContact}=require('./import-management.cjs');
const cleanPhone=value=>value.replace(/[ ()-]/g,'').replace(/^\+44/,'0');
const minutes=t=>typeof t==='string'&&/^([01]\d|2[0-3]):[0-5]\d$/.test(t)?Number(t.slice(0,2))*60+Number(t.slice(3)):NaN;
const label=n=>String(Math.floor(n/60)).padStart(2,'0')+':'+String(n%60).padStart(2,'0');
const match=(list,name)=>list.filter(x=>x.active===true&&x.name.trim().toLowerCase()===name.toLowerCase());
function overlap(a,b){
  const start=minutes(b.start),end=minutes(b.end);
  // A broken appointment, break or absence cannot establish availability.
  return !(start<end)||(minutes(a.start)<end&&start<minutes(a.end));
}
const denied={status:403},invalid={status:400},conflict={status:409};
// Firestore strings must round-trip as UTF-8 or the saved contact can
// disagree with the approved snapshot used for recovery and undo.
const invalidText=value=>/[\x00-\x1f\uD800-\uDFFF]/u.test(value);
function contactIssue(row){
  const {name,email}=row;
  if(!/^[\p{L}][\p{L}\p{M} .’'-]{0,79}$/u.test(name)||!/^\w[\w.+-]{0,62}@example\.test$/.test(email)){
    return 'Use a test name and an @example.test email';
  }
  if(row.phone&&!/^07700900\d{3}$/.test(row.phone)){return 'Use a fictional 07700 900000–900999 number';}
  if(row.preferredName&&!/^[\p{L}][\p{L}\p{M} .’'-]{0,59}$/u.test(row.preferredName)){
    return 'Invalid preferred name';
  }
  if(row.notes&&(/^[=+@-]/.test(row.notes)||/(?:\d[ -]?){12}/.test(row.notes))){
    return 'Remove formulas and long numbers from notes';
  }
}
function practiceContact(slug,id,row){
  if(row?.synthetic!==true)return false;
  const fields=['name','email',...extras.filter(k=>Object.hasOwn(row,k))];
  if(fields.some(k=>typeof row[k]!=='string'||row[k].trim()!==row[k]||
      row[k].length>(k==='notes'?300:100)||invalidText(row[k])))return false;
  return !contactIssue(row)&&id===hash(slug+':contact:'+row.email);
}
function inspect(slug,rows,catalog,existing,calendar,skipExact){
  const skipped=[];
  const contacts=new Map(),visits=new Map(),issues=[],days=new Set(),seen=new Map(),sourceRows=new Map();
  const today=new Intl.DateTimeFormat('en-CA',{timeZone:'Europe/London'}).format(new Date());
  // A stored number shared by multiple contacts has no unique owner.
  // Keep that ambiguity regardless of document order or batch position.
  const phones=new Map();
  for(const [id,person] of existing){
    if(typeof person?.phone!=='string'||!person.phone)continue;
    const phone=cleanPhone(person.phone);
    phones.set(phone,phones.has(phone)?null:id);
  }
  for(const [i,row] of rows.entries()){
    const problem=(issue,related)=>issues.push({row:i+2,issue,...(related?{related}:{})});
    const {name,email,date,start,service,staff}=row;
    const issue=contactIssue(row);
    if(issue){problem(issue);continue;}
    const id=hash(slug+':contact:'+email);
    // Recheck persisted contacts on approval as well as preview. Contacts
    // staged earlier in this file receive their marker only when written.
    if(existing.has(id)&&!practiceContact(slug,id,existing.get(id))){
      problem('Existing contact is unavailable for practice import');continue;
    }
    const prior=existing.get(id)||contacts.get(id);
    if(row.phone&&phones.has(row.phone)&&phones.get(row.phone)!==id){problem('Telephone matches a different contact');continue;}
    if(prior&&extras.some(k=>row[k]&&prior[k]!==row[k])){problem('Contact details differ. Existing data protected');continue;}
    const person=mappedContact(row);
    if(row.phone)phones.set(row.phone,id);
    if(prior&&(prior.name!==name||prior.email!==email)){problem('Email matches another name');continue;}
    if(!date&&!start&&!service&&!staff){
      if(prior){
        if(skipExact&&extras.every(k=>row[k]===prior[k])){
          skipped.push(i+2);
        }else problem('Duplicate contact');
        continue;
      }
      contacts.set(id,person);continue;
    }
    const missing=Object.entries({date,start,service,staff}).filter(([,value])=>!value).map(([field])=>field);
    if(missing.length){problem('Missing '+missing.join(' / '));continue;}
    const when=new Date(date+'T00:00:00Z'),t=minutes(start);
    if(!/^\d{4}-\d\d-\d\d$/.test(date)||!Number.isFinite(+when)||when.toISOString().slice(0,10)!==date||
       date<=today||!Number.isFinite(t)||t%15){problem('Choose a future date and a quarter-hour start');continue;}
    const services=match(catalog.services,service),team=match(catalog.staff,staff);
    if(services.length!==1||team.length!==1||!team[0].serviceIds.includes(services[0].id)){
      problem('Match one active service and professional');continue;
    }
    const s=services[0],m=team[0],end=t+s.durationMinutes;
    const day=['sunday','monday','tuesday','wednesday','thursday','friday','saturday'][when.getUTCDay()];
    const h=(m.weeklySchedule||catalog.workingHours)[day];
    if(!Number.isInteger(s.durationMinutes)||s.durationMinutes<=0||!h||!(t>=minutes(h.open)&&end<=minutes(h.close))){
      problem('Outside opening hours');continue;
    }
    const key='synthetic-'+hash(JSON.stringify([slug,id,date,start,s.id,m.id]));
    if(seen.has(key)||calendar.some(a=>a.id===key)){problem('Duplicate appointment',seen.get(key));continue;}
    seen.set(key,i+2);
    const visit={synthetic:true,owner:'import-'+id,serviceId:s.id,staffId:m.id,date,start,end:label(end),status:'confirmed',revision:0};
    const blocks=[...calendar,...visits.values()].filter(x=>x.date===date&&x.status!=='cancelled'&&
      (x.staffId===m.id||x.owner===visit.owner));
    blocks.push(...(m.weeklyBreaks||[]).filter(x=>x.day===day),...(m.timeOff||[]).filter(x=>x.date===date));
    const conflict=blocks.find(x=>overlap(visit,x));
    if(conflict){problem('Appointment or break conflict',sourceRows.get(conflict));continue;}
    sourceRows.set(visit,i+2);
    if(!prior)contacts.set(id,person);
    visits.set(key,visit);days.add(m.id+'_'+date);
  }
  return {contacts,visits,issues,days,skipped};
}
const validTemplateName=name=>typeof name==='string'&&name===name.trim()&&
  /^\p{L}[\p{L}\p{M}\d _-]{0,39}$/u.test(name);
const matchHash=value=>typeof value==='string'&&/^[a-f0-9]{64}$/.test(value);
function validMatches(entries,stored){
  if(!Array.isArray(entries)||entries.length<1||entries.length>200)return false;
  const seen=new Set();
  for(const entry of entries){
    if(!entry||Object.keys(entry).length!==3||!['service','staff'].includes(entry.kind)||
       !matchHash(entry.source)||seen.has(entry.source)||(stored&&!matchHash(entry.target)))return false;
    seen.add(entry.source);
  }
  return true;
}
function validTemplates(templates){
  if(!Array.isArray(templates)||templates.length>10)return false;
  const ids=new Set(),names=new Set();
  for(const item of templates){
    if(typeof item?.id!=='string'||!/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/.test(item.id)||
       ids.has(item.id)||!validTemplateName(item.name)||names.has(item.name.toLowerCase())||
       !validMatches(item.entries,true))return false;
    ids.add(item.id);
    names.add(item.name.toLowerCase());
  }
  return true;
}
async function processImport(db,uid,body){
  if(process.env.FUNCTIONS_EMULATOR!=='true'||process.env.GCLOUD_PROJECT!=='demo-boustio-backend'||
    process.env.FIRESTORE_EMULATOR_HOST!=='127.0.0.1:8080')return denied;
  const {slug,action,rows,token}=body;
  if(slug!=='test-'+hash(uid).slice(0,32))return denied;
  const business=db.collection('previewBusinesses').doc(slug);
  if(['history','undo','catalogPreview','catalogApprove','catalogRecover'].includes(action)){
    return require('./import-management.cjs').manage(db,business,uid,body);
  }
  const template=['saveMatches','loadMatches','deleteMatches'].includes(action);
  if(action==='contacts'||action==='appointmentDurations'||action==='appointmentChoices'||template){
    if(Object.keys(body).length!==(template?action==='saveMatches'?4:3:2))return invalid;
    return db.runTransaction(async tx=>{
      const [profile,plan]=await tx.getAll(business,business.collection('privatePreview').doc('subscription'));
      const c=profile.data();
      if(c?.syntheticOwner!==uid||c.business?.slug!==slug||c.business.acceptingBookings!==false||
        plan.data()?.businessId!==slug||!entitlement(plan.data(),slug,Date.now()).commercialAccess)return denied;
      if(action==='appointmentChoices'||template){
        const unique=list=>list.filter(x=>x.active===true&&match(list,x.name).length===1);
        const services=unique(c.services);
        const staff=unique(c.staff).map(m=>({name:m.name.trim(),
          services:services.filter(s=>m.serviceIds.includes(s.id)).map(s=>s.name.trim())}));
        const ref=business.collection('privatePreview').doc('appointmentTemplates');
        const stored=(await tx.get(ref)).data();
        if(!entitlement(plan.data(),slug,Date.now()).commercialAccess)return denied;
        const templates=stored===undefined?[]:stored?.templates;
        if(!validTemplates(templates))return conflict;
        const reply=(entries=[])=>({status:200,body:{slug,synthetic:true,staff,services:services.map(s=>s.name.trim()),
          templates:templates.map(t=>({id:t.id,name:t.name})),entries}});
        if(!template)return reply();
        const targets={service:services,staff:unique(c.staff)};
        const key=x=>hash(JSON.stringify([x.id,x.name.trim()]));
        if(action==='saveMatches'){
          const {name,entries}=body;
          if(!validTemplateName(name)||!validMatches(entries,false))return invalid;
          if(templates.length>=10||templates.some(t=>t.name.toLowerCase()===name.toLowerCase()))return conflict;
          const saved=[];
          for(const entry of entries){
            const target=targets[entry.kind].find(x=>x.name.trim()===entry.target);
            if(!target)return conflict;
            saved.push({kind:entry.kind,source:entry.source,target:key(target)});
          }
          templates.push({id:randomUUID(),name,entries:saved});
        }else{
          const index=templates.findIndex(t=>t.id===body.id);
          if(index<0)return conflict;
          if(action==='loadMatches')return reply(templates[index].entries.map(e=>({
            kind:e.kind,source:e.source,target:targets[e.kind].find(x=>key(x)===e.target)?.name.trim()??''
          })));
          templates.splice(index,1);
        }
        tx.set(ref,{templates},{merge:true});
        return reply();
      }
      if(action==='appointmentDurations'){
        const services=c.services.filter(s=>s.active===true).map(({name,durationMinutes})=>({name,durationMinutes}));
        return {status:200,body:{slug,synthetic:true,services}};
      }
      const records=await tx.get(business.collection('importContacts').limit(1001));
      if(!entitlement(plan.data(),slug,Date.now()).commercialAccess)return denied;
      if(records.size>1000)return conflict;
      const list=[];
      for(const doc of records.docs){
        const row=doc.data();
        if(row?.synthetic!==true)continue;
        if(!practiceContact(slug,doc.id,row))return conflict;
        list.push(mappedContact(row));
      }
      return {status:200,body:{slug,synthetic:true,contacts:list.sort((a,b)=>a.name.localeCompare(b.name))}};
    });
  }
  const commit=action==='approve',recover=action==='recover',extended=body.version===2;
  const skipExact=extended&&body.skipExact===true;
  const diaryStage=extended&&!skipExact&&Object.hasOwn(body,'appointmentBatch');
  const staged=skipExact&&Object.hasOwn(body,'stage');
  const availability=action==='checkAvailability';
  if(availability&&!diaryStage)return invalid;
  if(!['preview','approve','recover','checkAvailability'].includes(action)||Object.keys(body).length!==3+Number(commit)+Number(extended)+Number(skipExact)+Number(staged)+Number(diaryStage)||
    (diaryStage&&(!Number.isInteger(body.appointmentBatch)||body.appointmentBatch<0||body.appointmentBatch>3))||
    (staged&&(!Number.isInteger(body.stage)||body.stage<0||body.stage>3))||
    (commit&&(typeof token!=='string'||!/^[0-9a-f-]{36}$/.test(token)))||
    !Array.isArray(rows)||rows.length<1||rows.length>(extended?400:100))return invalid;
  const allowed=extended?[...fields,...extras]:fields;
  if(!rows.every(r=>r&&!Array.isArray(r)&&fields.every(k=>Object.hasOwn(r,k))&&
      Object.keys(r).every(k=>allowed.includes(k)&&typeof r[k]==='string'&&
        r[k].length<=(k==='notes'?300:100)&&!invalidText(r[k]))))return invalid;
  const normalized=rows.map(r=>{
    const row=Object.fromEntries(fields.map(k=>[k,k==='email'?r[k].trim().toLowerCase():r[k].trim()]));
    for(const key of extras)if(r[key]?.trim())row[key]=key==='phone'?cleanPhone(r[key]):r[key].trim();
    return row;
  });
  if(normalized.filter(r=>r.date||r.start||r.service||r.staff).length>150)return invalid;
  if(diaryStage&&((body.appointmentBatch===3&&rows.length>50)||normalized.some(r=>!r.date||!r.start||!r.staff||!r.service)))return invalid;
  if(staged&&(rows.length>250||normalized.some(r=>r.date||r.start||r.staff||r.service)))return invalid;
  // Two positions can contain identical rows. Their recovery pointers must remain independent.
  const digest=hash(JSON.stringify([slug,uid,normalized,...(skipExact?['skipExact']:[]),...(staged?[body.stage]:[]),...(diaryStage?['appointments',body.appointmentBatch]:[])]));
  const session=business.collection('practiceImports').doc(commit?token:randomUUID());
  const contacts=business.collection('importContacts'),appointments=business.collection('appointments');
  const run=()=>db.runTransaction(async tx=>{
    const [profile,plan,review]=await tx.getAll(business,business.collection('privatePreview').doc('subscription'),session);
    const c=profile.data(),prior=review.data(),now=Date.now();
    if(c?.syntheticOwner!==uid||c.business?.slug!==slug||c.business.acceptingBookings!==false||
       plan.data()?.businessId!==slug||!entitlement(plan.data(),slug,now).commercialAccess)return denied;
    if(recover)return require('./import-management.cjs').restoreWithAccess(tx,business,uid,digest,{rows:normalized,skipExact},plan.data());
    if(commit){
      if(!prior||prior.digest!==digest||prior.uid!==uid)return conflict;
      if(prior.undoneAt||!require('./import-management.cjs').matchesSource(prior.summary,{rows:normalized,skipExact,manifest:prior.manifest,session:token}))return conflict;
      const receipt=require('./import-management.cjs').replayApproval(prior,slug,false,now,token);
      if(receipt)return receipt;
      if(!require('./import-management.cjs').activePreview(prior.expiresAt,now))return conflict;
    }
    const [people,bookings]=await Promise.all([tx.get(contacts.limit(1001)),tx.get(appointments.limit(501))]);
    // Do not disclose conflicts or create a recovery pointer after a slow
    // diary read has crossed the end of the subscription.
    if(!entitlement(plan.data(),slug,Date.now()).commercialAccess)return denied;
    const result=inspect(slug,normalized,c,new Map(people.docs.map(d=>[d.id,d.data()])),bookings.docs.map(d=>({...d.data(),id:d.id})),skipExact);
    // An advisory result must respect the same read and capacity bounds as approval.
    if(people.size+result.contacts.size>1000||bookings.size+result.visits.size>500)return conflict;
    // Later batches are advisory only. Never mint an approval token or write recovery state.
    if(availability)return {status:200,body:{slug,synthetic:true,issues:result.issues}};
    const summary={slug,synthetic:true,customers:result.contacts.size,appointments:result.visits.size,issues:result.issues,...(skipExact?{skipped:result.skipped}:{})};
    // Keep approval and rollback within 500 Firestore writes, including day locks.
    if(result.contacts.size+result.visits.size+result.days.size>490)return invalid;
    if(result.issues.length)return commit?conflict:{status:200,body:summary};
    if(skipExact&&result.skipped.length===rows.length)return commit?conflict:{status:200,body:summary};
    const {snapshot,diaryFingerprint,previewRecord}=require('./import-management.cjs');
    const manifest={
      contacts:[...result.contacts].map(([id,p])=>snapshot({id,...p,synthetic:true,batch:session.id})),
      visits:[...result.visits].map(([id,a])=>snapshot({id,...a,batch:session.id}))
    };
    const fingerprint=diaryFingerprint(session.id,uid,digest,summary,manifest);
    if(!commit){
      tx.set(business.collection('importRecovery').doc(digest),{session:session.id});
      tx.create(session,previewRecord(session.id,{uid,digest,fingerprint,summary,expiresAt:now+600000}));
      return {status:200,body:{...summary,token:session.id}};
    }
    // An in-flight legacy preview must still match its original plan exactly.
    const expected=/^[a-f0-9]{64}$/.test(prior.fingerprint)?
      hash(JSON.stringify([[...result.contacts],[...result.visits],...(skipExact?[result.skipped]:[])])):fingerprint;
    if(!require('./import-management.cjs').matchesPreview(prior,expected,summary))return conflict;
    const locks=[...result.days].sort().map(id=>business.collection('bookingLocks').doc(id));
    const guards=locks.length?await tx.getAll(...locks):[];
    // The preview can expire while reading the diary or waiting for day locks.
    const approvedAt=Date.now();
    if(!require('./import-management.cjs').activePreview(prior.expiresAt,approvedAt))return conflict;
    if(!entitlement(plan.data(),slug,approvedAt).commercialAccess)return denied;
    if(!advanceDays(tx,guards))return conflict;
    for(const [id,p] of result.contacts)tx.create(contacts.doc(id),{...p,synthetic:true,batch:token});
    for(const [id,a] of result.visits)tx.create(appointments.doc(id),{...a,batch:token});
    const response={...summary,approved:true};
    // Another tab may have previewed the same file. Recover the committed receipt.
    tx.set(business.collection('importRecovery').doc(digest),{session:session.id});
    tx.update(session,{approvedAt,result:response,manifest,manifestVersion:2,fingerprint,kind:'diary'});
    return {status:200,body:response};
  });
  return commit?withLease(db,slug,run):run();
}
module.exports={processImport};
