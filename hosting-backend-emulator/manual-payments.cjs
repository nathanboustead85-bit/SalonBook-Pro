'use strict';
const {createHash}=require('node:crypto');
const {entitlement}=require('../commercial/subscription-entitlements.cjs');
const methods=['existing','stripe','square','sumup','paypal','worldpay','other','cash','bank'];
const hash=value=>createHash('sha256').update(value).digest('hex');
const denied={status:403},invalid={status:400},conflict={status:409};
const positive=n=>Number.isSafeInteger(n)&&n>0&&n<=99999999;
const exact=(body,keys)=>Object.keys(body).length===keys.length&&keys.every(k=>Object.hasOwn(body,k));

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
  if(action==='report'){
    if(!owner)return denied;
    if(!exact(body,[...fields,'from','to'])||!require('./financial-report.cjs').validRange(body.from,body.to))return invalid;
  }else if(action==='read'){
    if(!exact(body,fields))return invalid;
  }else{
    fields.push('source','version');
    if(typeof source!=='string'||!/^[a-f0-9]{64}$/.test(source)||!Number.isSafeInteger(version)||version<0)return invalid;
    if(action==='record'){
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
    if(!p?.syntheticOwner||'test-'+hash(p.syntheticOwner).slice(0,32)!==slug||p.business?.slug!==slug||
       p.business.acceptingBookings!==false||plan?.businessId!==slug||
       !entitlement(plan,slug,Date.now()).commercialAccess)return denied;
    let write=owner;
    if(!owner){
      const m=(await tx.get(business.collection('memberships').doc(actor.uid))).data();
      if(m?.synthetic!==true||m.business!==slug||m.uid!==actor.uid||m.role!=='EMPLOYEE'||m.active!==true||
         !Array.isArray(m.grants)||!m.grants.includes('PAYMENTS_READ'))return denied;
      write=m.grants.includes('PAYMENTS_RECORD');
    }
    if((action==='record'&&!write)||(action==='void'&&!owner))return denied;
    const [appointments,orders,entries]=await Promise.all(['appointments','practiceOrders','manualReceipts']
      .map(name=>tx.get(business.collection(name).limit(501))));
    if([appointments,orders,entries].some(s=>s.size>500))return {status:503};
    if(action==='report'){
      const sales=orders.docs.map(doc=>({...doc.data(),reference:doc.id.slice(0,8),source:hash(slug+':order:'+doc.id)}));
      const result=require('./financial-report.cjs').report(sales,entries.docs.map(doc=>doc.data()),body.from,body.to);
      return {status:200,body:{synthetic:true,verified:false,slug,currency:'GBP',...result}};
    }
    const available=new Map();
    for(const doc of appointments.docs){
      const a=doc.data();
      if(a.synthetic!==true||a.status!=='confirmed')continue;
      const id=hash(slug+':appointment:'+doc.id);
      available.set(id,{source:id,kind:'appointment',label:a.date+' · '+a.start+' · '+id.slice(0,6),amount:null});
    }
    for(const doc of orders.docs){
      const o=doc.data();
      if(o.status!=='fulfilled'||!positive(o.total))continue;
      const id=hash(slug+':order:'+doc.id);
      available.set(id,{source:id,kind:'shop',label:'Order '+doc.id.slice(0,8),amount:o.total});
    }
    const rows=new Map(entries.docs.map(doc=>[doc.id,doc.data()]));
    if(action!=='read'){
      const old=rows.get(source),sale=available.get(source);
      if((old?.version??0)!==version)return conflict;
      if(action==='record'&&(!sale||old?.active||sale.amount!==null&&amount!==sale.amount))return conflict;
      if(action==='void'&&!old?.active)return conflict;
      const row=action==='record'?{...sale,amount,method,active:true}:{...old,active:false,reason};
      row.version=version+1;
      row.at=Date.now();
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
      byMethod,byKind,total:byKind.appointment+byKind.shop,rows:[...rows.values()].sort((a,b)=>b.at-a.at)}};
  });
}
module.exports={manual};
