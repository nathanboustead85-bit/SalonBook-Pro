// Pure in-memory schema validation. No database SDK, persistence or cloud access.
const id=x=>typeof x==='string'&&/^[A-Za-z0-9-]{1,80}$/.test(x);
const exact=(o,keys)=>o!=null&&Object.getPrototypeOf(o)===Object.prototype&&Object.keys(o).length===keys.length&&keys.every(k=>Object.hasOwn(o,k));
const grants=new Set(['READ_CALENDAR','READ_CUSTOMERS','CREATE','AMEND','CANCEL']);
function validate(snapshot){
 if(!exact(snapshot,['projectId','businesses','memberships','customers','appointments'])||snapshot.projectId!=='boustio-staging')return false;
 const {businesses,memberships,customers,appointments}=snapshot;
 if(![businesses,memberships,customers,appointments].every(Array.isArray))return false;
 const scope=new Set(), members=new Set(), clients=new Set(), bookings=new Set();
 for(const b of businesses){
  if(!exact(b,['slug','synthetic','acceptingBookings'])||!['kody-blends','demo-boustio'].includes(b.slug)||b.synthetic!==true||b.acceptingBookings!==false||scope.has(b.slug))return false;
  scope.add(b.slug);
 }
 for(const m of memberships){
  if(!exact(m,['business','uid','role','active','grants','synthetic'])||!scope.has(m.business)||!id(m.uid)||!['OWNER','EMPLOYEE'].includes(m.role)||typeof m.active!=='boolean'||m.synthetic!==true||!Array.isArray(m.grants)||!m.grants.every(g=>grants.has(g))||new Set(m.grants).size!==m.grants.length)return false;
  const key=m.business+'/'+m.uid;if(members.has(key))return false;members.add(key);
 }
 for(const c of customers){
  if(!exact(c,['business','uid','synthetic'])||!scope.has(c.business)||!id(c.uid)||c.synthetic!==true)return false;
  const key=c.business+'/'+c.uid;if(clients.has(key)||members.has(key))return false;clients.add(key);
 }
 for(const a of appointments){
  if(!exact(a,['business','id','owner','staff','revision','status','synthetic'])||!scope.has(a.business)||!id(a.id)||!a.id.startsWith('synthetic-')||!clients.has(a.business+'/'+a.owner)||!members.has(a.business+'/'+a.staff)||!Number.isSafeInteger(a.revision)||a.revision<0||!['confirmed','cancelled'].includes(a.status)||a.synthetic!==true)return false;
  const key=a.business+'/'+a.id;if(bookings.has(key))return false;bookings.add(key);
 }
 return true;
}
function customerHistory(snapshot,business,uid){
 if(!validate(snapshot)||!snapshot.customers.some(c=>c.business===business&&c.uid===uid))return [];
 return snapshot.appointments.filter(a=>a.business===business&&a.owner===uid).map(a=>({...a}));
}
function disabledDatabase(){throw new Error('Staging database not approved');}
module.exports={validate,customerHistory,disabledDatabase};
