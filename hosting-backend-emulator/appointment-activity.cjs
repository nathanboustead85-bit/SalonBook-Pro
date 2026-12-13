'use strict';
const {date}=require('./financial-report.cjs');
const days=['sunday','monday','tuesday','wednesday','thursday','friday','saturday'];
const minute=t=>typeof t==='string'&&/^([01]\d|2[0-3]):[0-5]\d$/.test(t)?Number(t.slice(0,2))*60+Number(t.slice(3)):NaN;
const rate=(n,d)=>d?Number((100*n/d).toFixed(1)):null;
const windowOf=a=>[minute(a.start),minute(a.end)];
function remaining(windows,block){
  const [x,y]=windowOf(block);
  if(!(x<y))return null;
  return windows.flatMap(([a,b])=>[[a,Math.min(b,x)],[Math.max(a,y),b]].filter(([i,j])=>i<j));
}
function capacity(person,profile,from,to,visits){
  if(!person?.active||!from||!to||Date.parse(to)-Date.parse(from)>365*86400000)return {};
  const hours=person.weeklySchedule||profile.workingHours;
  if(!hours)return {};
  const schedule=new Map();
  for(let day=Date.parse(from);day<=Date.parse(to);day+=86400000){
    const d=new Date(day),key=d.toISOString().slice(0,10),weekday=days[d.getUTCDay()],h=hours[weekday];
    if(!h)continue;
    const open=minute(h.open),close=minute(h.close);
    if(!(open<close))return {};
    let windows=[[open,close]];
    for(const block of [...(person.weeklyBreaks||[]).filter(b=>b.day===weekday),...(person.timeOff||[]).filter(b=>b.date===key)]){
      windows=remaining(windows,block);
      if(!windows)return {};
    }
    schedule.set(key,windows);
  }
  const duration=()=>[...schedule.values()].flat().reduce((sum,[a,b])=>sum+b-a,0);
  const available=duration();
  for(const a of visits){
    if(a.status==='cancelled')continue;
    const windows=remaining(schedule.get(a.date)||[],a);
    if(!windows)return {};
    schedule.set(a.date,windows);
  }
  const booked=available-duration();
  return {available,booked,utilisation:rate(booked,available)};
}
function activity(profile,visits,from,to){
  const people=new Map(profile.staff.map(p=>[p.id,p]));
  const groups=new Map(profile.staff.filter(p=>p.active).map(p=>[p.id,[]]));
  const register=[];
  for(const a of visits){
    if(a.synthetic!==true||!date(a.date)||(from&&a.date<from)||(to&&a.date>to))continue;
    const id=people.has(a.staffId)?a.staffId:null;
    if(!groups.has(id))groups.set(id,[]);
    groups.get(id).push(a);
    if(a.status==='confirmed'&&a.key)register.push({key:a.key,version:a.version,outcome:a.outcome,
      date:a.date,start:a.start,staff:people.get(id)?.name||'Unassigned',
      service:profile.services.find(s=>s.id===a.serviceId)?.name||'Service'});
  }
  const rows=[...groups].map(([id,list])=>{
    const person=people.get(id),cancelled=list.filter(a=>a.status==='cancelled').length;
    const past=list.filter(a=>a.status==='confirmed'&&a.key);
    const attended=past.filter(a=>a.outcome==='attended').length;
    const missed=past.filter(a=>a.outcome==='missed').length;
    return {name:person?.name||'Unassigned',total:list.length,cancelled,cancellationRate:rate(cancelled,list.length),
      attended,missed,unknown:past.length-attended-missed,noShowRate:rate(missed,attended+missed),
      ...capacity(person,profile,from,to,list)};
  });
  return {rows,register:register.sort((a,b)=>(b.date+b.start).localeCompare(a.date+a.start))};
}
module.exports={activity,minute};
