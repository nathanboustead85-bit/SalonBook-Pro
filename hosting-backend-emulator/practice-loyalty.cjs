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
  const keys=[...new Set(visits.filter(v=>v.key&&v.outcome==='attended'&&
    v.synthetic===true&&v.status==='confirmed'&&typeof v.owner==='string'&&v.owner.trim()).map(v=>v.key))];
  for(let offset=0;offset<keys.length;offset+=16){
    const batch=keys.slice(offset,offset+16);
    const checks=await Promise.all(batch.map(key=>verifiedAttendance(tx,register.doc(key))));
    if(!checks.every(Boolean))return false;
  }
  return true;
}
async function loyalty(tx,business,actor,body,visits){
  if(!await verifiedVisits(tx,business,visits))return {status:409};
  const ledger=business.collection('practiceRewards');
  const snapshot=await tx.get(ledger.limit(501));
  if(snapshot.size>500)return {status:503};
  const events=snapshot.docs.map(d=>d.data());
  const conflict={status:409};
  const settings=business.collection('practiceSettings').doc('loyalty');
  const current=await tx.get(settings);
  let {reward,vipAt,revision}=current.exists?current.data():{reward:5,vipAt:10,revision:0};
  if(body.action==='setRewards'){
    if(body.revision!==revision)return conflict;
    reward=body.reward;
    vipAt=body.vipAt;
    revision++;
    const change={reward,vipAt,revision,actor:actor.uid,at:Date.now()};
    tx.set(settings,change);
    tx.create(settings.collection('audit').doc(String(revision)),change);
  }
  let members=balances(body.slug,visits,events,vipAt);
  if(body.action==='redeem'){
    const existing=snapshot.docs.find(d=>d.id===body.key);
    if(existing){
      const old=existing.data();
      if(old.member!==body.member||old.version!==body.version||old.actor!==actor.uid)return conflict;
    }else{
      const member=members.find(m=>m.id===body.member);
      if((body.revision??0)!==revision||!member||member.balance<reward||member.redeemed!==body.version||events.length>=500)return conflict;
      const event={member:member.id,version:body.version,points:reward,revision,actor:actor.uid,at:Date.now()};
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
module.exports.customer=async function customer(tx,business,uid,body,summary){
  const member=memberKey(business.id,uid);
  const ref=business.collection('practiceEnrolments').doc(member);
  const prior=(await tx.get(ref)).data()??{active:false,revision:0};
  const edit=body.action!=='myRewards';
  if(edit&&body.revision!==prior.revision)return {status:409};
  const active=edit?body.action==='joinRewards':prior.active;
  const revision=prior.revision+Number(active!==prior.active);
  const result={...summary,active,revision};
  if(active){
    const visits=await require('./manual-payments.cjs').customerVisits(tx,business,uid);
    const events=await tx.get(business.collection('practiceRewards').where('member','==',member).limit(501));
    if(!visits||events.size>500)return {status:503};
    if(!await verifiedVisits(tx,business,visits))return {status:409};
    const rules=(await tx.get(business.collection('practiceSettings').doc('loyalty'))).data();
    const reward=rules?.reward??5,vipAt=rules?.vipAt??10;
    const [m]=balances(business.id,visits,events.docs.map(d=>d.data()),vipAt);
    Object.assign(result,{reward,vipAt,balance:m?.balance??0,earned:m?.earned??0,vip:m?.vip??false});
  }
  if(active!==prior.active){
    const change={active,revision,at:Date.now()};
    tx.set(ref,change);
    tx.create(ref.collection('audit').doc(String(revision)),change);
  }
  return {status:200,body:result};
};
