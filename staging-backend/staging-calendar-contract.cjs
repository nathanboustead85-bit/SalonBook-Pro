// Disabled staging read contract; no cloud calls or network listener.
const {createHash}=require('node:crypto');
const project='boustio-staging',origin='https://boustio-staging.web.app';
function inspect(request,session,now){
 if(!request||request.projectId!==project||request.origin!==origin||request.method!=='GET'||request.path!=='/api/business-setup?calendar=1'||request.body!=null)return 400;
 if(!session||session.projectId!==project||session.verified!==true||session.revoked!==false||!Number.isFinite(now)||!Number.isFinite(session.expiresAt)||session.expiresAt<=now||typeof session.uid!=='string'||!session.uid||session.uid.length>128)return 401;
 if(session.provider!=='password'||session.emailVerified!==true||session.business!=null)return 403;
 return 200;
}
// Never choose a label or duration by array order when an ID is ambiguous.
function catalogueEntry(rows,id){
 if(typeof id!=='string'||!id.trim())throw Error('Missing catalogue ID');
 let match;
 for(const row of rows??[]){
  if(row.id!==id)continue;
  if(match)throw Error('Ambiguous catalogue ID');
  match=row;
 }
 return match;
}
// Match CalendarPayload's UTF-16 limit, ISO controls and Java isBlank check.
function validCalendarText(value){
 return typeof value==='string'&&value.length<=160&&
  !/[\uD800-\uDFFF]/u.test(value)&&
  !/[\u0000-\u001f\u007f-\u009f]/.test(value)&&
  /[^\u0020\u1680\u2000-\u2006\u2008-\u200a\u2028\u2029\u205f\u3000]/.test(value);
}
function validInterval({date,start,end}){
 if(!/^\d{4}-\d{2}-\d{2}$/.test(date))return false;
 const day=new Date(date+'T00:00:00Z');
 if(!Number.isFinite(+day)||day.toISOString().slice(0,10)!==date)return false;
 const time=/^(?:[01]\d|2[0-3]):[0-5]\d$/;
 return time.test(start)&&time.test(end)&&start<end;
}
function projectCalendar(request,session,now,setup,catalogue,rows){
 const status=inspect(request,session,now);
 if(status!==200)return {status};
 const slug='test-'+createHash('sha256').update(session.uid).digest('hex').slice(0,32);
 if(!setup||setup.owner!==session.uid||setup.completed!==true||!catalogue||catalogue.syntheticOwner!==session.uid||catalogue.business?.slug!==slug||catalogue.business?.acceptingBookings!==false)return {status:404};
 if(!Array.isArray(rows)||rows.length>500)return {status:503};
 const ids=new Set(),appointments=[];
 for(const row of rows){
  if(!row||row.synthetic!==true||row.slug!==slug||ids.has(row.id)||!['confirmed','cancelled'].includes(row.status)||!Number.isSafeInteger(row.revision)||row.revision<0||!['id','date','start','end','service','staff'].every(k=>validCalendarText(row[k])))return {status:503};
  if(!validInterval(row))return {status:503};
  ids.add(row.id);
  const {id,date,start,end,service,staff,status,revision}=row;
  appointments.push({id,date,start,end,service,staff,status,revision});
 }
 return {status:200,body:{synthetic:true,acceptingBookings:false,appointments}};
}
// Deliberately disabled: fixture claims are not verified credentials.
function entry(){return {status:503,body:{error:'Unavailable',acceptingBookings:false}};}
module.exports={inspect,projectCalendar,entry,validCalendarText,catalogueEntry};
