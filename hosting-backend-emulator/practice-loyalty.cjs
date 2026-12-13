'use strict';
const {createHash}=require('node:crypto');
const hash=s=>createHash('sha256').update(s).digest('hex');
const reward=5,vipAt=10;
function balances(slug,visits,events){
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
    const m=member(hash(JSON.stringify([slug,'practice-loyalty',visit.owner])));
    m.earned++;
    if(!m.lastVisit||m.lastVisit<visit.date)m.lastVisit=visit.date;
  }
  for(const event of events)member(event.member).redeemed+=event.points;
  return [...members.values()].map(m=>({...m,balance:m.earned-m.redeemed,vip:m.earned>=vipAt}))
    .sort((a,b)=>b.earned-a.earned||a.id.localeCompare(b.id));
}
async function loyalty(tx,business,actor,body,visits){
  const ledger=business.collection('practiceRewards');
  const snapshot=await tx.get(ledger.limit(501));
  if(snapshot.size>500)return {status:503};
  const events=snapshot.docs.map(d=>d.data());
  const conflict={status:409};
  let members=balances(body.slug,visits,events);
  if(body.action==='redeem'){
    const existing=snapshot.docs.find(d=>d.id===body.key);
    if(existing){
      const old=existing.data();
      if(old.member!==body.member||old.version!==body.version||old.actor!==actor.uid)return conflict;
    }else{
      const member=members.find(m=>m.id===body.member);
      if(!member||member.balance<reward||member.redeemed!==body.version||events.length>=500)return conflict;
      const event={member:member.id,version:body.version,points:reward,actor:actor.uid,at:Date.now()};
      tx.create(ledger.doc(body.key),event);
      events.push(event);
      members=balances(body.slug,visits,events);
    }
  }
  const history=events.sort((a,b)=>b.at-a.at).slice(0,20).map(({member,points,at})=>({member,points,at}));
  return {status:200,body:{slug:body.slug,synthetic:true,reward,vipAt,members,history}};
}
module.exports={balances,loyalty};
