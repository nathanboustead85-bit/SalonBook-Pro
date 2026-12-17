'use strict';
const {createHash}=require('node:crypto');
const hash=s=>createHash('sha256').update(s).digest('hex');
const memberKey=(slug,uid)=>hash(JSON.stringify([slug,'practice-loyalty',uid]));
function balances(slug,visits,events,vipAt=10){
  const members=new Map();
  function member(id){
    if(!members.has(id))members.set(id,{id,earned:0,redeemed:0,lastVisit:null});
    return members.get(id);
  }
  const seen=new Set();
  for(const visit of visits){
    if(!visit.key||seen.has(visit.key)||visit.synthetic!==true||visit.status!=='confirmed'||
      visit.outcome!=='attended'||typeof visit.owner!=='string'||!visit.owner.trim())continue;
    seen.add(visit.key);
    const m=member(memberKey(slug,visit.owner));
    m.earned++;
    if(!m.lastVisit||m.lastVisit<visit.date)m.lastVisit=visit.date;
  }
  for(const event of events)member(event.member).redeemed+=event.points;
  return [...members.values()].map(m=>({...m,balance:m.earned-m.redeemed,vip:m.earned>=vipAt}))
    .sort((a,b)=>b.earned-a.earned||a.id.localeCompare(b.id));
}
// Never display a partial balance or spend points when an attended visit
// disagrees with its latest audit record. Limit concurrent reads per shop.
async function verifiedVisits(tx,business,visits){
  const {verifiedAttendance}=require('./manual-payments.cjs');
  const register=business.collection('practiceAttendance');
  const eligible=new Map(visits.filter(v=>v.key&&v.outcome==='attended'&&
    v.synthetic===true&&v.status==='confirmed'&&typeof v.owner==='string'&&v.owner.trim()).map(v=>[v.key,v]));
  const keys=[...eligible.keys()];
  for(let offset=0;offset<keys.length;offset+=16){
    const batch=keys.slice(offset,offset+16);
    const checks=await Promise.all(batch.map(key=>verifiedAttendance(tx,register.doc(key),eligible.get(key))));
    if(!checks.every(Boolean))return false;
  }
  return true;
}
const validPoints=n=>Number.isInteger(n)&&n>=1&&n<=100;
async function validLedger(tx,business,events,rules){
  const slug=business.id;
  if(!rules||!validPoints(rules.reward)||!validPoints(rules.vipAt)||
      !Number.isSafeInteger(rules.revision)||rules.revision<0)return false;
  const now=Date.now();
  for(const event of events){
    if(!event||typeof event.member!=='string'||!/^[a-f0-9]{64}$/.test(event.member)||
       typeof event.actor!=='string'||'test-'+hash(event.actor).slice(0,32)!==slug||
       !Number.isSafeInteger(event.at)||event.at<=0||event.at>now||
       !Number.isSafeInteger(event.version)||event.version<0||!validPoints(event.points))return false;
    const revision=Object.hasOwn(event,'revision')?event.revision:0;
    if(!Number.isSafeInteger(revision)||revision<0||revision>rules.revision||
       (revision===rules.revision&&event.points!==rules.reward))return false;
  }
  // Resolve the actual price in points for each policy used, once per revision.
  const policies=new Map([[0,{reward:5,vipAt:10,revision:0,at:0}]]);
  const revisions=[...new Set(events.map(event=>event.revision??0))]
    .filter(n=>n!==0&&n!==rules.revision);
  const audit=business.collection('practiceSettings').doc('loyalty').collection('audit');
  // A matching older audit record cannot prove the current settings survived.
  const [latest]=(await tx.get(audit.orderBy('revision','desc').limit(1))).docs;
  if(rules.revision===0){
    if(latest)return false;
  }else{
    if(latest?.id!==String(rules.revision)||typeof rules.actor!=='string'||
       'test-'+hash(rules.actor).slice(0,32)!==slug||
       !Number.isSafeInteger(rules.at)||rules.at<=0||rules.at>now)return false;
    policies.set(rules.revision,latest.data());
  }
  for(let offset=0;offset<revisions.length;offset+=100){
    const refs=revisions.slice(offset,offset+100).map(n=>audit.doc(String(n)));
    for(const doc of await tx.getAll(...refs)){
      const policy=doc.data();
      if(!policy||String(policy.revision)!==doc.id||!validPoints(policy.reward)||!validPoints(policy.vipAt)||
         !Number.isSafeInteger(policy.at)||policy.at<=0||policy.at>now||
         typeof policy.actor!=='string'||'test-'+hash(policy.actor).slice(0,32)!==slug)return false;
      policies.set(policy.revision,policy);
    }
  }
  const current=policies.get(rules.revision);
  if(!current||current.reward!==rules.reward||current.vipAt!==rules.vipAt||
     (rules.revision>0&&!require('node:util').isDeepStrictEqual(current,rules)))return false;
  for(const event of events){
    const policy=policies.get(event.revision??0);
    if(!policy||event.points!==policy.reward||event.at<policy.at)return false;
  }
  // The version records points already spent, independent of later attendance corrections.
  const spent=new Map();
  for(const event of [...events].sort((a,b)=>a.version-b.version)){
    if(event.version!==(spent.get(event.member)??0))return false;
    spent.set(event.member,event.version+event.points);
  }
  return true;
}
async function loyalty(tx,business,actor,body,visits,hasAccessAt){
  if(!await verifiedVisits(tx,business,visits))return {status:409};
  const ledger=business.collection('practiceRewards');
  const snapshot=await tx.get(ledger.limit(501));
  if(snapshot.size>500)return {status:503};
  const events=snapshot.docs.map(d=>d.data());
  const conflict={status:409};
  const settings=business.collection('practiceSettings').doc('loyalty');
  const current=await tx.get(settings);
  const rules=current.exists?current.data():{reward:5,vipAt:10,revision:0};
  if(!await validLedger(tx,business,events,rules))return conflict;
  const at=Date.now();
  if(!hasAccessAt(at))return {status:403};
  let {reward,vipAt,revision}=rules;
  if(body.action==='setRewards'){
    if(body.revision!==revision||revision===Number.MAX_SAFE_INTEGER)return conflict;
    reward=body.reward;
    vipAt=body.vipAt;
    revision++;
    const change={reward,vipAt,revision,actor:actor.uid,at};
    tx.set(settings,change);
    tx.create(settings.collection('audit').doc(String(revision)),change);
  }
  let members=balances(body.slug,visits,events,vipAt);
  if(body.action==='redeem'){
    const existing=snapshot.docs.find(d=>d.id===body.key);
    if(existing){
      const old=existing.data();
      if(old.member!==body.member||old.version!==body.version||old.actor!==actor.uid||(old.revision??0)!==(body.revision??0))return conflict;
    }else{
      const member=members.find(m=>m.id===body.member);
      if((body.revision??0)!==revision||!member||member.balance<reward||member.redeemed!==body.version||events.length>=500)return conflict;
      const event={member:member.id,version:body.version,points:reward,revision,actor:actor.uid,at};
      tx.create(ledger.doc(body.key),event);
      events.push(event);
      members=balances(body.slug,visits,events,vipAt);
    }
  }
  const history=events.sort((a,b)=>b.at-a.at).slice(0,20).map(({member,points,at})=>({member,points,at}));
  return {status:200,body:{slug:body.slug,synthetic:true,reward,vipAt,revision,members,history}};
}
module.exports={balances,loyalty};

// Called inside the authenticated subscriber-shop transaction. Never accept a member ID.
module.exports.customer=async function customer(tx,business,uid,body,summary,hasAccessAt){
  const member=memberKey(business.id,uid);
  const ref=business.collection('practiceEnrolments').doc(member);
  const stored=(await tx.get(ref)).data();
  const [latest]=(await tx.get(ref.collection('audit').orderBy('revision','desc').limit(1))).docs;
  if(!hasAccessAt(Date.now()))return {status:403};
  if(stored===undefined){
    if(latest)return {status:409};
  }else if(!stored||typeof stored.active!=='boolean'||!Number.isSafeInteger(stored.revision)||
      stored.revision<1||stored.active!==(stored.revision%2===1)||
      !Number.isSafeInteger(stored.at)||stored.at<=0||stored.at>Date.now()||
      latest?.id!==String(stored.revision)||!require('node:util').isDeepStrictEqual(latest.data(),stored)){
    return {status:409};
  }
  const prior=stored??{active:false,revision:0};
  const edit=body.action!=='myRewards';
  const active=edit?body.action==='joinRewards':prior.active;
  // Only the most recent transition can acknowledge a lost response.
  const replay=active===prior.active&&prior.revision>0&&body.revision===prior.revision-1;
  if(edit&&body.revision!==prior.revision&&!replay)return {status:409};
  const revision=prior.revision+Number(active!==prior.active);
  if(!Number.isSafeInteger(revision))return {status:409};
  const result={...summary,active,revision};
  if(active){
    const visits=await require('./manual-payments.cjs').customerVisits(tx,business,uid);
    const events=await tx.get(business.collection('practiceRewards').where('member','==',member).limit(501));
    if(!visits||events.size>500)return {status:503};
    if(!await verifiedVisits(tx,business,visits))return {status:409};
    const settings=await tx.get(business.collection('practiceSettings').doc('loyalty'));
    const rules=settings.exists?settings.data():{reward:5,vipAt:10,revision:0};
    const records=events.docs.map(d=>d.data());
    if(!await validLedger(tx,business,records,rules))return {status:409};
    const {reward,vipAt}=rules;
    const [m]=balances(business.id,visits,records,vipAt);
    Object.assign(result,{reward,vipAt,balance:m?.balance??0,earned:m?.earned??0,vip:m?.vip??false});
  }
  const at=Date.now();
  if(!hasAccessAt(at))return {status:403};
  if(active!==prior.active){
    const change={active,revision,at};
    tx.set(ref,change);
    tx.create(ref.collection('audit').doc(String(revision)),change);
  }
  return {status:200,body:result};
};
