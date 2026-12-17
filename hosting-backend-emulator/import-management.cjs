'use strict';
const {advanceDays}=require('./booking-revisions.cjs');
const {createHash,randomUUID}=require('node:crypto');
const {withLease}=require('./booking-lease.cjs');
const {entitlement}=require('../commercial/subscription-entitlements.cjs');
const hash=value=>createHash('sha256').update(value).digest('hex');
const canonical=value=>Array.isArray(value)?value.map(canonical):
  value&&typeof value==='object'?Object.fromEntries(Object.keys(value).sort().map(k=>[k,canonical(value[k])])):value;
const digest=value=>hash(JSON.stringify(canonical(value)));
const snapshot=item=>({id:item.id,signature:digest(item)});
const invalid={status:400},denied={status:403},conflict={status:409};
const ok=body=>({status:200,body:{synthetic:true,...body}});
const fold=name=>name.normalize('NFKC').trim().replace(/\s+/g,' ').toLowerCase();
const valid=name=>/^[\p{L}\p{N}][\p{L}\p{N}\p{M} &'().’-]{0,79}$/u.test(name);
function catalogue(profile,rows,token){
  const services=[],staff=[],issues=[];
  for(const [index,row] of rows.entries()){
    const issue=message=>issues.push({row:index+2,issue:message});
    const {service,staff:name,duration,price}=row;
    if(!valid(service)||!valid(name)||!/^\d{1,3}$/.test(duration)||+duration<15||+duration>480||
      !/^\d{1,6}(\.\d{1,2})?$/.test(price)){issue('Check names, minutes and GBP price');continue;}
    if(profile.staff.some(m=>fold(m.name)===fold(name))){issue('Staff name already exists');continue;}
    const matches=[...profile.services,...services].filter(s=>fold(s.name)===fold(service));
    let s=matches[0];
    if(matches.length>1||s&&(!s.active||s.durationMinutes!==+duration||s.price!==+price)){
      issue('Service details conflict');continue;
    }
    if(!s){
      s={name:service,durationMinutes:+duration,price:+price,active:true};
      s.id='service-'+hash(token+':'+fold(service)).slice(0,32);
      services.push(s);
    }
    let employee=staff.find(m=>fold(m.name)===fold(name));
    if(!employee){
      employee={id:'staff-'+hash(token+':'+fold(name)).slice(0,32),name,active:true,serviceIds:[]};
      staff.push(employee);
    }
    if(employee.serviceIds.includes(s.id)){issue('Duplicate staff and service pair');continue;}
    employee.serviceIds.push(s.id);
  }
  return {services,staff,issues};
}
// A consistency check for saved snapshots. Owner and tenant checks remain
// independent, and the live diary can change after approval.
function diaryFingerprint(token,uid,source,summary,manifest){
  return 'diary-v2:'+digest([token,uid,source,summary,manifest]);
}
function consistentManifest(row,token){
  const {manifest,result:r}=row;
  const catalogue=Object.hasOwn(r,'staff');
  if(Object.hasOwn(row,'kind')&&row.kind!==(catalogue?'catalogue':'diary'))return false;
  if(Object.hasOwn(row,'manifestVersion')&&
     (catalogue||row.manifestVersion!==2||typeof row.fingerprint!=='string'||!row.fingerprint.startsWith('diary-v2:')))return false;
  if(!catalogue&&Object.hasOwn(row,'fingerprint')){
    const key=row.fingerprint;
    if(typeof key!=='string')return false;
    // Pre-v2 fingerprints cover the raw plan and cannot be reconstructed here.
    if(!/^[a-f0-9]{64}$/.test(key)&&(!manifest||!token||
       key!==diaryFingerprint(token,row.uid,row.digest,row.summary,manifest)))return false;
  }
  // A catalogue fingerprint requires the reviewed snapshots even when
  // the manifest field was lost. Legacy receipts may have neither.
  if(catalogue&&Object.hasOwn(row,'fingerprint')&&
     (!manifest||row.fingerprint!==digest(manifest)))return false;
  if(manifest!==undefined){
    if(!manifest||Object.keys(manifest).length!==2||!Object.hasOwn(row,'kind'))return false;
    const groups=catalogue?
      [['staff',r.staff,/^staff-[a-f0-9]{32}$/],['services',r.services,/^service-[a-f0-9]{32}$/]]:
      [['contacts',r.customers,/^[a-f0-9]{64}$/],['visits',r.appointments??0,/^synthetic-[a-f0-9]{64}$/]];
    for(const [key,count,pattern] of groups){
      const items=manifest[key];
      if(!Array.isArray(items)||items.length!==count||
         items.some(item=>typeof item?.id!=='string'||!pattern.test(item.id)||
           typeof item.signature!=='string'||!/^[a-f0-9]{64}$/.test(item.signature))||
         new Set(items.map(item=>item.id)).size!==count)return false;
    }
  }
  return true;
}
function historyEntry(token,row,slug,uid,now){
  if(!row||row.uid!==uid||typeof token!=='string'||!/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/.test(token)||
     approvalReceipt(row,slug,false,token)?.status!==200||row.approvedAt>now)return null;
  const {approvedAt,undoneAt,manifest,result:r}=row;
  const undone=Object.hasOwn(row,'undoneAt');
  if(undone?(!Number.isSafeInteger(undoneAt)||undoneAt<approvedAt||undoneAt>now||row.undoneBy!==uid):
      Object.hasOwn(row,'undoneBy'))return null;
  return {token,approvedAt,undone,undoneAt:undoneAt??null,canUndo:!!manifest&&!undone,
    customers:r.customers??0,appointments:r.appointments??0,staff:r.staff??0,services:r.services??0};
}
async function undo(tx,business,profile,session,prior,uid,plan){
  const slug=business.id;
  if(!historyEntry(session.id,prior,slug,uid,Date.now())||!prior.manifest)return conflict;
  if(prior.undoneAt)return ok({slug,undone:true});
  const manifest=prior.manifest;
  const bookings=await tx.get(business.collection('appointments').limit(501));
  if(bookings.size>500)return conflict;
  // Check immediately before the first staged write in each branch.
  // Returning a denial after staging updates would still commit them.
  let undoneAt;
  if(prior.kind==='catalogue'){
    const services=new Set(manifest.services.map(s=>s.id)),staff=new Set(manifest.staff.map(m=>m.id));
    for(const key of ['staff','services']){
      // Removal filters by ID, so each saved snapshot must identify exactly
      // one current item. A matching first entry cannot vouch for a duplicate.
      if(!Array.isArray(profile[key]))return conflict;
      for(const saved of manifest[key]){
        const matches=profile[key].filter(item=>item?.id===saved.id);
        if(matches.length!==1||digest(matches[0])!==saved.signature)return conflict;
      }
    }
    if(bookings.docs.some(doc=>services.has(doc.data().serviceId)||staff.has(doc.data().staffId)))return conflict;
    // Keep owner pricing usable. Removing a service must never orphan its deposit rule.
    if(services.size){
      const policy=await require('./shop-reconciliation.cjs').depositPolicy(tx,business);
      if(policy.rules.some(rule=>rule.scope.startsWith('service:')&&services.has(rule.scope.slice(8))))return conflict;
    }
    const kept=profile.staff.filter(m=>!staff.has(m.id));
    if(kept.some(m=>m.serviceIds.some(id=>services.has(id))))return conflict;
    undoneAt=Date.now();
    if(!Number.isSafeInteger(undoneAt)||undoneAt<prior.approvedAt)return conflict;
    if(!entitlement(plan,slug,undoneAt).commercialAccess)return denied;
    tx.update(business,{staff:kept,services:profile.services.filter(s=>!services.has(s.id))});
  }else{
    const contacts=manifest.contacts.map(p=>business.collection('importContacts').doc(p.id));
    const people=contacts.length?await tx.getAll(...contacts):[];
    const owned=new Set(manifest.contacts.map(p=>'import-'+p.id));
    const visits=new Set(manifest.visits.map(v=>v.id));
    const changed=(doc,saved)=>!doc?.exists||!doc.createTime.isEqual(doc.updateTime)||
      doc.data().batch!==session.id||digest({...doc.data(),id:doc.id})!==saved.signature;
    if(people.some((doc,i)=>changed(doc,manifest.contacts[i])))return conflict;
    const docs=new Map(bookings.docs.map(d=>[d.id,d]));
    if(manifest.visits.some(v=>changed(docs.get(v.id),v)))return conflict;
    if(bookings.docs.some(d=>owned.has(d.data().owner)&&!visits.has(d.id)))return conflict;
    // An unedited visit can still have evidence in separate collections.
    const linked=[...visits].flatMap(id=>{
      const source=hash(slug+':appointment:'+id);
      const attendance=require('./manual-payments.cjs').attendanceKey(slug,docs.get(id));
      return [business.collection('manualReceipts').doc(source),
        business.collection('practiceBookingTerms').doc(id),
        business.collection('practiceBookingReviews').doc(source),
        business.collection('practiceAttendance').doc(attendance)];
    });
    for(let offset=0;offset<linked.length;offset+=100){
      if((await tx.getAll(...linked.slice(offset,offset+100))).some(d=>d.exists))return conflict;
    }
    const locks=new Set([...visits].map(id=>{const a=docs.get(id).data();return a.staffId+'_'+a.date;}));
    const refs=[...locks].sort().map(id=>business.collection('bookingLocks').doc(id));
    const guards=refs.length?await tx.getAll(...refs):[];
    undoneAt=Date.now();
    if(!Number.isSafeInteger(undoneAt)||undoneAt<prior.approvedAt)return conflict;
    if(!entitlement(plan,slug,undoneAt).commercialAccess)return denied;
    if(!advanceDays(tx,guards))return conflict;
    for(const id of visits)tx.delete(docs.get(id).ref);
    for(const doc of people)tx.delete(doc.ref);
  }
  tx.update(session,{undoneAt,undoneBy:uid});
  return ok({slug,undone:true});
}
// No unapproved import may outlive its ten-minute review window.
// Fingerprints cover the proposed writes. Also bind approval to the displayed
// totals and skipped row numbers, independent of Firestore map key order.
function matchesPreview(prior,fingerprint,summary){
  return prior.fingerprint===fingerprint&&digest(prior.summary)===digest(summary);
}
function activePreview(expiresAt,now){
  return Number.isSafeInteger(expiresAt)&&expiresAt>now&&expiresAt<=now+600000;
}
// No file content is stored in the recovery index. Require an exact mapped batch match.
// A completed import writes the approval time and the exact reviewed totals atomically.
function validSummary(summary,slug){
  if(!summary||summary.slug!==slug)return false;
  const has=key=>Object.hasOwn(summary,key);
  if(has('issues')&&(!Array.isArray(summary.issues)||summary.issues.length))return false;
  const count=(n,max)=>Number.isSafeInteger(n)&&n>=0&&n<=max;
  const only=keys=>Object.keys(summary).every(key=>keys.includes(key));
  if(has('staff')||has('services')){
    return only(['slug','issues','services','staff'])&&count(summary.staff,100)&&summary.staff>0&&
      count(summary.services,100);
  }
  if(!only(['slug','issues','synthetic','customers','appointments','skipped'])||
     (has('synthetic')&&summary.synthetic!==true)||!count(summary.customers,400)||
     (has('appointments')&&!count(summary.appointments,150))||
     !(summary.customers>0||summary.appointments>0))return false;
  if(!has('skipped'))return true;
  const skipped=summary.skipped;
  if(!Array.isArray(skipped))return false;
  // A visit may also create a contact. A skipped row contributes neither.
  const visits=summary.appointments??0;
  const lastRow=1+Math.min(400,summary.customers+visits+skipped.length);
  return Math.max(summary.customers,visits)+skipped.length<=400&&
    skipped.every((n,i)=>Number.isSafeInteger(n)&&n>=2&&n<=lastRow&&(!i||n>skipped[i-1]));
}
// History can describe an undone batch. Active recovery must never revive it.
function replayApproval(row,slug,recovered=false,now=Date.now(),token){
  if(!row||Object.hasOwn(row,'undoneAt')||Object.hasOwn(row,'undoneBy')||
     !Number.isSafeInteger(now)||row.approvedAt>now)return conflict;
  return approvalReceipt(row,slug,recovered,token);
}
// Preserve reviewed metadata independently of any later catalogue or diary
// edits. This checksum detects inconsistent storage, not caller identity.
function previewRecord(token,{uid,digest:source,fingerprint,summary,expiresAt}){
  const preview={uid,digest:source,fingerprint,summary,expiresAt};
  return {...preview,previewDigest:digest([token,preview])};
}
function approvalReceipt(row,slug,recovered=false,token){
  if(Object.hasOwn(row,'previewDigest')&&
     (!token||row.previewDigest!==previewRecord(token,row).previewDigest))return conflict;
  // The preview is returned to the browser even when there is no approval record.
  if(!validSummary(row.summary,slug))return conflict;
  if(!Object.hasOwn(row,'approvedAt')&&!Object.hasOwn(row,'result')){
    return Object.hasOwn(row,'manifest')||Object.hasOwn(row,'kind')||Object.hasOwn(row,'manifestVersion')?conflict:null;
  }
  const {summary,result,approvedAt}=row;
  if(!Number.isSafeInteger(approvedAt)||approvedAt<=0||!result||
     // Older receipts may lack expiry. Check recorded windows at approval, even on later retries.
     (Object.hasOwn(row,'expiresAt')&&!activePreview(row.expiresAt,approvedAt))||
     result.approved!==true||
     digest(result)!==digest({...summary,approved:true})||!consistentManifest(row,token))return conflict;
  return ok(recovered?{...result,recovered:true}:result);
}
// Compare saved counts with the submitted rows, without consulting a changed live diary.
const contactFields=['phone','preferredName','notes'];
function mappedContact(row){
  const person={name:row.name,email:row.email};
  for(const key of contactFields)if(row[key])person[key]=row[key];
  return person;
}
function matchesSource(summary,{rows,catalogue=false,skipExact=false,manifest,session}){
  if(!summary)return false;
  if(catalogue)return summary.staff===new Set(rows.map(r=>fold(r.staff))).size&&
    summary.services<=new Set(rows.map(r=>fold(r.service))).size;
  if(Object.hasOwn(summary,'skipped')!==skipExact)return false;
  const skipped=summary.skipped??[];
  if(!Array.isArray(skipped)||skipped.some(n=>!Number.isSafeInteger(n)||!rows[n-2]||rows[n-2].date))return false;
  // Only the first row for an email can create a customer. A skipped
  // first row proves that contact already existed at preview time.
  const ignored=new Set(skipped),seen=new Set();
  // Approval replay and recovery use the submitted file, never mutable live
  // contacts. Visit rows may reference a contact that already existed.
  const verifyContacts=manifest!==undefined;
  if(verifyContacts&&(!Array.isArray(manifest?.contacts)||typeof session!=='string'))return false;
  let position=0;
  let visits=0,required=0,possible=0;
  for(const [i,row] of rows.entries()){
    if(row.date)visits++;
    const first=!seen.has(row.email);
    seen.add(row.email);
    if(ignored.has(i+2))continue;
    if(first)possible++;
    if(first&&verifyContacts){
      const id=hash(summary.slug+':contact:'+row.email);
      const saved=manifest.contacts[position];
      if(saved?.id===id){
        if(saved.signature!==digest({id,...mappedContact(row),synthetic:true,batch:session}))return false;
        position++;
      }else if(!row.date)return false;
    }
    if(!row.date){
      if(!first)return false;
      required++;
    }
  }
  if(verifyContacts&&position!==manifest.contacts.length)return false;
  return (summary.appointments??0)===visits&&summary.customers>=required&&summary.customers<=possible;
}
async function restore(tx,business,uid,signature,clock,source){
  const pointer=(await tx.get(business.collection('importRecovery').doc(signature))).data();
  if(typeof pointer?.session!=='string'||!/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/.test(pointer.session))return conflict;
  const session=business.collection('practiceImports').doc(pointer.session);
  const row=(await tx.get(session)).data();
  if(!row||row.uid!==uid||row.digest!==signature||row.undoneAt||(source&&!matchesSource(row.summary,{...source,manifest:row.manifest,session:session.id})))return conflict;
  // Evaluate the recovery window only after both transaction reads.
  const now=typeof clock==='function'?clock():clock;
  const receipt=replayApproval(row,business.id,true,now,session.id);
  if(receipt)return receipt;
  if(!row.summary||!activePreview(row.expiresAt,now))return conflict;
  return ok({...row.summary,token:session.id,recovered:true,expiresAt:row.expiresAt});
}
// A recovery request can wait on a competing approval. Check the same
// subscription snapshot against the clock after the final read.
async function restoreWithAccess(tx,business,uid,signature,source,plan){
  const result=await restore(tx,business,uid,signature,Date.now,source);
  return entitlement(plan,business.id,Date.now()).commercialAccess?result:denied;
}
async function manage(db,business,uid,body){
  const {slug,action,token,rows}=body;
  if(process.env.FIRESTORE_EMULATOR_HOST!=='127.0.0.1:8080'||process.env.GCLOUD_PROJECT!=='demo-boustio-backend'||
     process.env.FUNCTIONS_EMULATOR!=='true'||slug!==business.id||slug!=='test-'+hash(uid).slice(0,32))return denied;
  const sessions=business.collection('practiceImports');
  const approve=action==='catalogApprove',mutate=approve||action==='undo';
  if(mutate&&(typeof token!=='string'||!/^[-a-f0-9]{36}$/.test(token)))return invalid;
  const paged=action==='history'&&body.paged===true;
  const continuation=paged&&Object.hasOwn(body,'cursor');
  if(continuation&&(typeof body.cursor!=='string'||!/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/.test(body.cursor)))return invalid;
  if(Object.keys(body).length!==({history:paged?(continuation?4:3):2,undo:3,catalogPreview:3,catalogApprove:4,catalogRecover:3})[action])return invalid;
  if(action==='catalogPreview'||action==='catalogRecover'||approve){
    if(!Array.isArray(rows)||!rows.length||rows.length>100||rows.some(row=>!row||Object.keys(row).length!==4||
      !['service','staff','duration','price'].every(k=>typeof row[k]==='string'&&row[k]===row[k].trim()&&row[k].length<=80)))return invalid;
  }
  const session=sessions.doc(continuation?body.cursor:mutate?token:randomUUID());
  const run=()=>db.runTransaction(async tx=>{
    const [businessDoc,plan,review]=await tx.getAll(business,business.collection('privatePreview').doc('subscription'),session);
    const p=businessDoc.data(),prior=review.data(),now=Date.now();
    if(p?.syntheticOwner!==uid||p.business?.slug!==slug||p.business.acceptingBookings!==false||
       plan.data()?.businessId!==slug||!entitlement(plan.data(),slug,now).commercialAccess)return denied;
    if(action==='history'){
      // A snapshot cursor includes the document ID tie-breaker. Resolve it
      // inside the authenticated business, in the same read as the page.
      let query=sessions.orderBy('approvedAt','desc');
      if(continuation){
        if(!historyEntry(review.id,prior,slug,uid,now))return conflict;
        query=query.startAfter(review);
      }
      const docs=(await tx.get(query.limit(paged?51:50))).docs;
      const readAt=Date.now();
      if(!entitlement(plan.data(),slug,readAt).commercialAccess)return denied;
      // The cursor was checked before the page read. A clock correction
      // can now put its last recorded change in the future.
      if(continuation&&(prior.undoneAt??prior.approvedAt)>readAt)return conflict;
      const history=docs.map(doc=>historyEntry(doc.id,doc.data(),slug,uid,readAt));
      if(history.includes(null))return conflict;
      if(!paged)return ok({slug,history});
      const nextCursor=history.length>50?history[49].token:null;
      return ok({slug,history:history.slice(0,50),nextCursor});
    }
    if(action==='undo')return undo(tx,business,p,session,prior,uid,plan.data());
    const signature=digest([slug,uid,rows]);
    if(action==='catalogRecover')return restoreWithAccess(tx,business,uid,signature,{rows,catalogue:true},plan.data());
    if(approve){
      if(!prior||prior.uid!==uid||prior.digest!==signature||prior.undoneAt||!matchesSource(prior.summary,{rows,catalogue:true}))return conflict;
      const receipt=replayApproval(prior,slug,false,now,session.id);
      if(receipt)return receipt;
      if(!activePreview(prior.expiresAt,now))return conflict;
    }
    const {services,staff,issues}=catalogue(p,rows,session.id);
    if(p.staff.length+staff.length>100||p.services.length+services.length>100)return conflict;
    const summary={slug,services:services.length,staff:staff.length,issues};
    if(issues.length)return approve?conflict:ok(summary);
    const manifest={services:services.map(snapshot),staff:staff.map(snapshot)};
    if(!approve){
      tx.set(business.collection('importRecovery').doc(signature),{session:session.id});
      tx.create(session,previewRecord(session.id,{uid,digest:signature,fingerprint:digest(manifest),summary,expiresAt:now+600000}));
      return ok({...summary,token:session.id});
    }
    if(!matchesPreview(prior,digest(manifest),summary))return conflict;
    const approvedAt=Date.now();
    if(!activePreview(prior.expiresAt,approvedAt))return conflict;
    if(!entitlement(plan.data(),slug,approvedAt).commercialAccess)return denied;
    tx.update(business,{services:p.services.concat(services),staff:p.staff.concat(staff)});
    const result={...summary,approved:true};
    // Another tab may have previewed the same file. Recover the committed receipt.
    tx.set(business.collection('importRecovery').doc(signature),{session:session.id});
    tx.update(session,{kind:'catalogue',approvedAt,result,manifest});
    return ok(result);
  });
  return mutate?withLease(db,slug,run):run();
}
module.exports={previewRecord,diaryFingerprint,mappedContact,contactFields,matchesSource,manage,historyEntry,snapshot,restore,restoreWithAccess,activePreview,replayApproval,matchesPreview};
