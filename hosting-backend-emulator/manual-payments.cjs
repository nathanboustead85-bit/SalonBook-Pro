'use strict';
const {createHash}=require('node:crypto');
const {entitlement}=require('../commercial/subscription-entitlements.cjs');
const {matchesCheckoutSource}=require('./return-evidence.cjs');
const ledgerReadLimit=500;
const expenseCategories=['Rent','Utilities','Payroll','Marketing','Software','Fees','Other'];
const methods=['existing','stripe','square','sumup','paypal','worldpay','other','cash','bank'];
const hash=value=>createHash('sha256').update(value).digest('hex');
const denied={status:403},invalid={status:400},conflict={status:409};
const positive=n=>Number.isSafeInteger(n)&&n>0&&n<=99999999;
const exact=(body,keys)=>Object.keys(body).length===keys.length&&keys.every(k=>Object.hasOwn(body,k));

// A mismatched source could hide another sale and expose this one for
// duplicate recording. Never calculate totals from an ambiguous ledger.
function validReceipt(doc){
  const row=doc.data();
  if(!row||row.source!==doc.id||!/^[a-f0-9]{64}$/.test(doc.id)||
     typeof row.active!=='boolean'||!Number.isSafeInteger(row.version)||row.version<1)return false;
  // Void reasons belong only to inactive receipts. A correction replaces
  // the old record, so an active row with a reason is inconsistent.
  return !row.active||!Object.hasOwn(row,'reason')&&positive(row.amount)&&methods.includes(row.method)&&
    ['shop','appointment'].includes(row.kind)&&Number.isSafeInteger(row.at)&&row.at>0&&row.at<=8640000000000000;
}

// Both reporting paths read the same ledger. Missing or unusable input
// VAT remains unknown and does not remove a valid cost from gross expenses.
function validExpense(row,owner){
  if(!row||!require('./financial-report.cjs').date(row.day)||!positive(row.amount)||
     !expenseCategories.includes(row.category)||typeof row.voided!=='boolean')return false;
  const stamp=value=>Number.isSafeInteger(value)&&value>0&&value<=8640000000000000;
  if(Object.hasOwn(row,'actor')&&row.actor!==owner)return false;
  if(Object.hasOwn(row,'createdAt')&&!stamp(row.createdAt))return false;
  if(!row.voided)return !['reason','voidedBy','voidedAt'].some(key=>Object.hasOwn(row,key));
  return ['duplicate','incorrect'].includes(row.reason)&&row.voidedBy===owner&&
    stamp(row.voidedAt)&&row.voidedAt>=(row.createdAt??0);
}

// Manual attestations only. Neither source documents nor provider settlement records are updated.
async function manual(db,actor,body){
  if(process.env.FUNCTIONS_EMULATOR!=='true'||process.env.GCLOUD_PROJECT!=='demo-boustio-backend'||
     process.env.FIRESTORE_EMULATOR_HOST!=='127.0.0.1:8080')return denied;
  if(actor?.firebase?.sign_in_provider!=='password'||!/^[A-Za-z0-9_-]{1,128}$/.test(actor.uid))return denied;
  if(typeof body?.slug!=='string'||!/^test-[a-f0-9]{32}$/.test(body.slug))return invalid;
  const {slug,action,source,version,method,amount,reason}=body;
  const owner=!actor.previewBusiness&&slug==='test-'+hash(actor.uid).slice(0,32);
  if(!owner&&actor.previewBusiness!==slug)return denied;
  const fields=['action','slug'];
  if(action==='depositPolicy'||action==='setDeposit'){
    if(!owner)return denied;
    if(action==='setDeposit'){
      if(!exact(body,[...fields,'percent','version',...(Object.hasOwn(body,'rules')?['rules']:[])])||
         (Object.hasOwn(body,'rules')&&!require('./shop-reconciliation.cjs').validRules(body.rules))||!Number.isSafeInteger(version)||version<0||
         !Number.isInteger(body.percent)||body.percent<0||body.percent>100)return invalid;
    }else if(!exact(body,fields))return invalid;
  }else if(['expense','voidExpense'].includes(action)){
    if(!owner)return denied;
    if(typeof body.key!=='string'||!/^[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/.test(body.key))return invalid;
    if(action==='expense'){
      if(!exact(body,[...fields,'key','day','category','amount','input'])||
         !require('./financial-report.cjs').date(body.day)||!positive(amount)||
         !expenseCategories.includes(body.category)||
         !(body.input===null||Number.isSafeInteger(body.input)&&body.input>=0&&body.input<=amount))return invalid;
    }else if(!exact(body,[...fields,'key','reason'])||!['duplicate','incorrect'].includes(reason))return invalid;
  }else if(action==='loyalty'||action==='redeem'||action==='setRewards'){
    if(!owner)return denied;
    if(action!=='loyalty'&&(action==='setRewards'||'revision' in body)&&
       (!Number.isSafeInteger(body.revision)||body.revision<0))return invalid;
    if(action==='setRewards'){
      if(!exact(body,[...fields,'revision','reward','vipAt'])||
         ![body.reward,body.vipAt].every(n=>Number.isInteger(n)&&n>=1&&n<=100))return invalid;
    }else if(action==='redeem'){
      if(!exact(body,[...fields,'key','member','version',...('revision' in body?['revision']:[])])||typeof body.key!=='string'||
         !/^[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/.test(body.key)||
         typeof body.member!=='string'||!/^[a-f0-9]{64}$/.test(body.member)||!Number.isSafeInteger(version)||version<0)return invalid;
    }else if(!exact(body,fields))return invalid;
  }else if(action==='attendance'){
    if(!owner)return denied;
    if(!exact(body,[...fields,'key','version','outcome'])||typeof body.key!=='string'||!/^[a-f0-9]{64}$/.test(body.key)||
       !Number.isSafeInteger(version)||version<0||!['attended','missed','unknown'].includes(body.outcome))return invalid;
  }else if(action==='expenseSummary'){
    if(!owner)return denied;
    if(!exact(body,[...fields,'from','to'])||!body.from||!body.to||
       !require('./financial-report.cjs').validRange(body.from,body.to))return invalid;
  }else if(action==='report'||action==='reconciliationSummary'){
    if(!owner)return denied;
    if(action==='report'&&Object.hasOwn(body,'vat')){
      if(!['unknown','none','0','5','20'].includes(body.vat))return invalid;
      fields.push('vat');
    }
    if(!exact(body,[...fields,'from','to'])||!require('./financial-report.cjs').validRange(body.from,body.to))return invalid;
  }else if(action==='read'){
    if(!exact(body,fields))return invalid;
  }else{
    fields.push('source','version');
    if(typeof source!=='string'||!/^[a-f0-9]{64}$/.test(source)||!Number.isSafeInteger(version)||version<0)return invalid;
    if(action==='record'){
      if(Object.hasOwn(body,'directCost')){
        if(!owner)return denied;
        if(body.directCost!==0&&!positive(body.directCost))return invalid;
        fields.push('directCost');
      }
      if(!exact(body,[...fields,'amount','method'])||!positive(amount)||!methods.includes(method))return invalid;
    }else if(action==='void'){
      if(!exact(body,[...fields,'reason'])||!['wrong_amount','wrong_method','wrong_sale','duplicate'].includes(reason))return invalid;
    }else return invalid;
  }
  const business=db.collection('previewBusinesses').doc(slug);
  const ledger=business.collection('manualReceipts');
  return db.runTransaction(async tx=>{
    const [profile,sub]=await tx.getAll(business,business.collection('privatePreview').doc('subscription'));
    const p=profile.data(),plan=sub.data();
    // A transaction can cross the subscription boundary while loading its ledger.
    const hasAccess=(at=Date.now())=>entitlement(plan,slug,at).commercialAccess;
    if(!p?.syntheticOwner||'test-'+hash(p.syntheticOwner).slice(0,32)!==slug||p.business?.slug!==slug||
       p.business.acceptingBookings!==false||plan?.businessId!==slug||
       !hasAccess())return denied;
    if(action==='depositPolicy'||action==='setDeposit'){
      const ref=business.collection('practiceSettings').doc('deposit');
      const services=(p.services??[]).filter(s=>s.active===true).map(({id,name})=>({id,name}));
      let policy=await require('./shop-reconciliation.cjs').depositPolicy(tx,business);
      const at=Date.now();
      if(!hasAccess(at))return denied;
      if(action==='setDeposit'){
        if(policy.version!==version||version===Number.MAX_SAFE_INTEGER)return conflict;
        const rules=body.rules??policy.rules;
        if(rules.some(r=>r.scope.startsWith('service:')&&!services.some(s=>'service:'+s.id===r.scope)))return invalid;
        policy={percent:body.percent,version:version+1,rules};
        tx.set(ref,policy);
        tx.create(ref.collection('audit').doc(String(policy.version)),{...policy,actor:actor.uid,at});
      }
      return {status:200,body:{slug,synthetic:true,services,...policy}};
    }
    const expenses=business.collection('practiceExpenses');
    if(action==='expenseSummary'){
      const snapshot=await tx.get(expenses.limit(501));
      if(!hasAccess())return denied;
      if(snapshot.size>500)return {status:503};
      const costs=snapshot.docs.map(doc=>doc.data());
      const finance=require('./financial-report.cjs');
      if(!costs.every(row=>validExpense(row,actor.uid)))return {status:503};
      // Use the same UK calendar intervals as the website without reading orders or visits.
      const result=finance.report([],[],body.from,body.to,costs);
      if(!result.comparison)return invalid;
      const {from:priorFrom,to:priorTo,expenseTrend}=result.comparison;
      const categories=result.expenseCategories;
      const prior=categories.reduce((sum,row)=>sum+row.prior,0);
      return {status:200,body:{synthetic:true,verified:false,slug,currency:'GBP',from:body.from,to:body.to,
        priorFrom,priorTo,amount:result.summary.expenses,prior,categories,trend:expenseTrend}};
    }
    if(action==='expense'||action==='voidExpense'){
      const ref=expenses.doc(body.key);
      const old=(await tx.get(ref)).data();
      const checkedAt=Date.now();
      if(!hasAccess(checkedAt))return denied;
      if(old&&!validExpense(old,actor.uid))return conflict;
      if(action==='expense'){
        const record={day:body.day,category:body.category,amount,input:body.input};
        if(old){
          if(old.voided||Object.keys(record).some(k=>old[k]!==record[k]))return conflict;
        }else{
          const existing=await tx.get(expenses.limit(500));
          const createdAt=Date.now();
          if(!hasAccess(createdAt))return denied;
          if(existing.size>=500)return conflict;
          tx.create(ref,{...record,actor:actor.uid,createdAt,voided:false});
        }
      }else{
        if(!old||old.voided&&old.reason!==reason)return conflict;
        if(!old.voided){
          const patch={voided:true,reason,voidedBy:actor.uid,voidedAt:checkedAt};
          if(!validExpense({...old,...patch},actor.uid))return conflict;
          tx.update(ref,patch);
        }
      }
      return {status:200,body:{slug,synthetic:true,verified:false,action,key:body.key}};
    }
    let write=owner;
    if(!owner){
      const m=(await tx.get(business.collection('memberships').doc(actor.uid))).data();
      if(!hasAccess())return denied;
      if(m?.synthetic!==true||m.business!==slug||m.uid!==actor.uid||m.role!=='EMPLOYEE'||m.active!==true||
         !Array.isArray(m.grants)||!m.grants.includes('PAYMENTS_READ'))return denied;
      write=m.grants.includes('PAYMENTS_RECORD');
    }
    if((action==='record'&&!write)||(action==='void'&&!owner))return denied;
    const compact=action==='reconciliationSummary';
    const collections=['appointments','practiceOrders'];
    if(!compact)collections.push('manualReceipts');
    const snapshotsRead=await Promise.all(collections.map(name=>tx.get(business.collection(name).limit(ledgerReadLimit+1))));
    if(!hasAccess())return denied;
    if(snapshotsRead.some(s=>s.size>ledgerReadLimit))return {status:503};
    const [appointments,orders,entries]=snapshotsRead;
    if(['read','report','record','void'].includes(action)&&!entries.docs.every(validReceipt))
      return action==='read'||action==='report'?{status:503}:conflict;
    let activity,customerVisits,reportDay;
    if(['attendance','report','loyalty','redeem','setRewards'].includes(action)){
      const {activity:build}=require('./appointment-activity.cjs');
      const {today,register,visits,past}=visitRegister(business,appointments);
      if(action==='attendance'){
        if(!past.some(a=>a.key===body.key))return conflict;
        const ref=register.doc(body.key),old=(await tx.get(ref)).data();
        const at=Date.now();
        if(!hasAccess(at))return denied;
        if(old===undefined?version!==0:
           !old||old.version!==version||version<1||version===Number.MAX_SAFE_INTEGER)return conflict;
        const value={outcome:body.outcome,version:version+1,actor:actor.uid,at};
        tx.create(ref.collection('audit').doc(String(value.version)),value);
        tx.set(ref,value);
        return {status:200,body:{slug,synthetic:true,version:value.version}};
      }
      await loadOutcomes(tx,register,past);
      if(!hasAccess())return denied;
      if(action==='loyalty'||action==='redeem'||action==='setRewards')
        return require('./practice-loyalty.cjs').loyalty(tx,business,actor,body,past,hasAccess);
      activity=build(p,visits,body.from,body.to);
      reportDay=today;
      customerVisits=visits.map((v,i)=>({...v,source:hash(slug+':appointment:'+appointments.docs[i].id)}));
    }
    if(action==='report'||compact){
      const finance=require('./financial-report.cjs');
      const sales=orders.docs.map(doc=>({...doc.data(),orderCreated:doc.createTime.toMillis(),reference:doc.id.slice(0,8),source:hash(slug+':order:'+doc.id)}));
      // The order also feeds sales, costs and customer totals. Avoid partial reports.
      if(sales.some(o=>!matchesCheckoutSource(o,o.source)))return {status:503};
      const fulfilled=sales.filter(o=>o.status==='fulfilled');
      const checks=fulfilled.length?await tx.getAll(...fulfilled.map(o=>business.collection('practiceSettlements').doc(o.source))):[];
      if(!hasAccess())return denied;
      const statements=new Map(checks.map(d=>[d.id,d.data()]));
      const settlements=finance.settlements(sales,statements,body.from,body.to);
      const booked=appointments.docs.map(doc=>({...doc.data(),version:doc.updateTime,
        source:hash(slug+':appointment:'+doc.id)}));
      const snapshots=booked.length?await tx.getAll(...booked.map(v=>business.collection('practiceBookingReviews').doc(v.source))):[];
      if(!hasAccess())return denied;
      const reviews=new Map(snapshots.map(d=>[d.id,d.data()]));
      const appointmentPayments=finance.appointmentPayments(booked,reviews,body.from,body.to);
      if(compact){
        const groups=finance.reconciliationSummary(appointmentPayments,settlements);
        const bookingReasons={};
        for(const {reason} of appointmentPayments.exceptions)bookingReasons[reason]=(bookingReasons[reason]??0)+1;
        const orderReasons=Object.fromEntries(settlements.outstanding.map(({status,count})=>[status,count]));
        // Fee checks can overlap a flagged visit. Never add these populations together.
        return {status:200,body:{slug,synthetic:true,verified:false,from:body.from,to:body.to,
          groups,bookingReasons,orderReasons}};
      }
      const snapshot=await tx.get(expenses.limit(501));
      if(!hasAccess())return denied;
      if(snapshot.size>500)return {status:503};
      if(!snapshot.docs.every(doc=>validExpense(doc.data(),actor.uid)))return {status:503};
      const costs=snapshot.docs.map(doc=>{
        const {day,amount,input,category,voided}=doc.data();
        return {key:doc.id,day,amount,input,category,voided};
      });
      const receipts=entries.docs.map(doc=>doc.data());
      const result=finance.report(sales,receipts,body.from,body.to,costs,body.vat);
      result.settlements=settlements;
      result.appointmentPayments=appointmentPayments;
      result.combinedPayments=finance.combinedPayments(result.appointmentPayments,result.settlements);
      result.reconciliation=finance.reconciliationSummary(result.appointmentPayments,result.settlements);
      if(result.comparison){
        const {from,to}=result.comparison;
        const priorBookings=finance.appointmentPayments(booked,reviews,from,to);
        const priorShop=finance.settlements(sales,statements,from,to);
        const prior=finance.combinedPayments(priorBookings,priorShop);
        result.comparison.reconciliation=finance.reconciliationChanges(result.reconciliation,
          finance.reconciliationSummary(priorBookings,priorShop));
        result.paymentComparison={from,to,status:prior.status,changes:finance.paymentChanges(result.combinedPayments,prior)};
      }
      result.customers=finance.customerInsights(customerVisits,receipts,sales,result,reportDay);
      return {status:200,body:{synthetic:true,verified:false,slug,currency:'GBP',activity,...result}};
    }
    const available=new Map();
    const visits=new Map();
    for(const doc of appointments.docs){
      const a=doc.data();
      if(a.synthetic!==true||a.status!=='confirmed')continue;
      const id=hash(slug+':appointment:'+doc.id);
      visits.set(id,a);
      available.set(id,{source:id,kind:'appointment',label:a.date+' · '+a.start+' · '+id.slice(0,6),amount:null});
    }
    for(const doc of orders.docs){
      const o=doc.data();
      if(o.status!=='fulfilled'||!positive(o.total))continue;
      const id=hash(slug+':order:'+doc.id);
      if(!matchesCheckoutSource(o,id))continue;
      available.set(id,{source:id,kind:'shop',label:'Order '+doc.id.slice(0,8),amount:o.total});
    }
    const rows=new Map(entries.docs.map(doc=>[doc.id,doc.data()]));
    if(action!=='read'){
      const old=rows.get(source),sale=available.get(source);
      // Never write a 501st source that would make subsequent reads unavailable.
      // An existing source can still be voided or corrected at capacity.
      if(!old&&rows.size>=ledgerReadLimit)return conflict;
      if(old?.version===Number.MAX_SAFE_INTEGER)return conflict;
      if((old?.version??0)!==version)return conflict;
      if(action==='record'&&(!sale||old?.active||sale.amount!==null&&amount!==sale.amount))return conflict;
      if(action==='void'&&!old?.active)return conflict;
      const row=action==='record'?{...sale,amount,method,active:true}:{...old,active:false,reason};
      if(action==='record'){
        if(sale.kind!=='appointment'&&Object.hasOwn(body,'directCost'))return invalid;
        if(sale.kind==='appointment'){
          const a=visits.get(source);
          const capture=(list,id)=>{
            const item=typeof id==='string'&&list?.find(v=>v.id===id);
            return item?{id:item.id,name:item.name}:null;
          };
          row.attribution={service:capture(p.services,a.serviceId),professional:capture(p.staff,a.staffId),
            cost:body.directCost??null};
        }
      }
      row.version=version+1;
      row.at=Date.now();
      if(!hasAccess(row.at))return denied;
      const ref=ledger.doc(source);
      tx.create(ref.collection('audit').doc(String(row.version)),{...row,actor:actor.uid,action});
      tx.set(ref,row);
      rows.set(source,row);
    }
    const byMethod={},byKind={appointment:0,shop:0};
    for(const row of rows.values())if(row.active){
      available.delete(row.source);
      byMethod[row.method]=(byMethod[row.method]??0)+row.amount;
      byKind[row.kind]+=row.amount;
    }
    const choices=[...available.values()].map(s=>({...s,version:rows.get(s.source)?.version??0}));
    return {status:200,body:{slug,synthetic:true,verified:false,currency:'GBP',owner,write,choices,
      byMethod,byKind,total:byKind.appointment+byKind.shop,rows:[...rows.values()].map(({attribution,...receipt})=>receipt).sort((a,b)=>b.at-a.at)}};
  });
}
module.exports={manual};

function attendanceKey(slug,doc){
  const a=doc.data();
  return hash(JSON.stringify([slug,doc.id,doc.createTime.toMillis(),a.revision,a.staffId,a.serviceId,a.date,a.start,a.end]));
}
module.exports.attendanceKey=attendanceKey;

function visitRegister(business,appointments){
  const slug=business.id;
  const {minute}=require('./appointment-activity.cjs');
  const today=new Intl.DateTimeFormat('en-CA',{timeZone:'Europe/London',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date());
  const register=business.collection('practiceAttendance');
  const visits=appointments.docs.map(doc=>{
    const a=doc.data();
    if(a.synthetic===true&&a.status==='confirmed'&&require('./financial-report.cjs').date(a.date)&&
      a.date<today&&minute(a.start)<minute(a.end)){
      const key=attendanceKey(slug,doc);
      return {...a,key};
    }
    return {...a,key:null};
  });
  const past=visits.filter(a=>a.key);
  return {today,register,visits,past};
}

// Only reuse a mark for the exact visit object populated by this transaction.
// Keep audit metadata out of serialised visits and discard it with the visit.
const loadedAttendance=new WeakMap();
async function loadOutcomes(tx,register,past){
  if(past.length){
    const saved=await tx.getAll(...past.map(a=>register.doc(a.key)));
    const byKey=new Map(saved.map(d=>[d.id,d.data()]));
    for(const a of past){
      const value=byKey.get(a.key);
      loadedAttendance.set(a,{tx,path:register.doc(a.key).path,mark:value});
      a.outcome=value?.outcome??'unknown';a.version=value?.version??0;
    }
  }
}

async function verifiedAttendance(tx,attendance,visit){
  const loaded=loadedAttendance.get(visit);
  const mark=loaded&&loaded.tx===tx&&loaded.path===attendance.path
    ?loaded.mark:(await tx.get(attendance)).data();
  if(mark?.outcome!=='attended'||!Number.isSafeInteger(mark.version)||mark.version<=0||
     !Number.isSafeInteger(mark.at)||mark.at<=0||mark.at>Date.now()||
     typeof mark.actor!=='string'||!/^[A-Za-z0-9_-]{1,128}$/.test(mark.actor))return false;
  const [latest]=(await tx.get(attendance.collection('audit').orderBy('version','desc').limit(1))).docs;
  return latest?.id===String(mark.version)&&require('node:util').isDeepStrictEqual(latest.data(),mark);
}
module.exports.verifiedAttendance=verifiedAttendance;

async function customerVisits(tx,business,uid,before){
  const rows=await tx.get(business.collection('appointments').where('owner','==',uid).limit(501));
  if(rows.size>500)return null;
  const {register,past}=visitRegister(business,rows);
  await loadOutcomes(tx,register,past);
  // One verified earlier visit establishes returning status. A broken claim
  // must not silently switch the customer to a different deposit rate.
  const prior=past.find(v=>v.outcome==='attended'&&v.date<before);
  if(prior&&!await verifiedAttendance(tx,register.doc(prior.key),prior))return null;
  return past;
}
module.exports.customerVisits=customerVisits;

module.exports.visitRegister=visitRegister;
