"use strict";
const clock=n=>{if(!Number.isInteger(n)||n<0||n>=1440)throw Error("Invalid time");return String(Math.floor(n/60)).padStart(2,"0")+":"+String(n%60).padStart(2,"0");};
const label=s=>{if(typeof s!=="string"||!s.trim()||s.length>160||/[\x00-\x1f\x7f-\x9f]/.test(s))throw Error("Invalid label");return s;};
function projectCalendar(businessId,records,catalogue){
 if(!Array.isArray(records)||records.length>500)throw Error("Invalid calendar");
 const ids=new Set();
 const appointments=records.map(a=>{
  if(a.businessId!==businessId||a.historical!==false||!["confirmed","cancelled"].includes(a.status)||!Number.isSafeInteger(a.revision)||a.revision<0||!/^\d{4}-\d{2}-\d{2}$/.test(a.date)||new Date(a.date+"T00:00:00Z").toISOString().slice(0,10)!==a.date||a.startMinute>=a.endMinute||ids.has(a.id))throw Error("Invalid appointment");
  ids.add(a.id);
  return {id:label(a.id),date:a.date,start:clock(a.startMinute),end:clock(a.endMinute),service:label(catalogue.services.find(s=>s.id===a.serviceId)?.name),staff:label(catalogue.staff.find(s=>s.id===a.staffId)?.name),status:a.status,revision:a.revision};
 });
 appointments.sort((a,b)=>(a.date+a.start).localeCompare(b.date+b.start));
 return {synthetic:true,acceptingBookings:false,appointments};
}
module.exports={projectCalendar};
