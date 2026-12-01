// Pure contract validation. No cloud SDK, network, or deployment entry point.
const routes=new Set(['/api/synthetic-booking','/api/synthetic-manage','/api/business-booking','/api/business-manage']);
const id=x=>typeof x==='string'&&/^[a-zA-Z0-9-]{1,80}$/.test(x);
function inspect(request,session,now){
 if(!request||request.projectId!=='boustio-staging'||request.origin!=='https://boustio-staging.web.app'||request.method!=='POST'||request.contentType!=='application/json'||!routes.has(request.path))return 400;
 if(!session||session.verified!==true||session.revoked!==false||session.projectId!==request.projectId||!id(session.uid)||!Number.isFinite(now)||!Number.isFinite(session.expiresAt)||session.expiresAt<=now)return 401;
 const b=request.body;
 if(!b||Object.getPrototypeOf(b)!==Object.prototype||!['demo-boustio','kody-blends'].includes(b.slug))return 400;
 const business=request.path.startsWith('/api/business-'),booking=request.path.endsWith('booking');
 if(business?session.business!==b.slug:session.business!=null)return 403;
 const keys=booking?['slug','service','staff','date','start','key',...(business?['customer']:[])]:['slug','id','action','revision',...(b.action==='reschedule'?['date','start']:[])];
 if(Object.keys(b).length!==keys.length||keys.some(k=>!Object.hasOwn(b,k)))return 400;
 if(booking){if(![b.service,b.staff,b.key,...(business?[b.customer]:[])].every(id))return 400;}
 else if(typeof b.id!=='string'||!/^synthetic-[a-zA-Z0-9-]{1,80}$/.test(b.id)||!['cancel','reschedule'].includes(b.action)||!Number.isSafeInteger(b.revision)||b.revision<0)return 400;
 if(booking||b.action==='reschedule'){
 if(typeof b.date!=='string'||!/^\d{4}-\d{2}-\d{2}$/.test(b.date)||typeof b.start!=='string'||!/^([01]\d|2[0-3]):(00|15|30|45)$/.test(b.start))return 400;
 const d=new Date(b.date+'T00:00:00Z');if(!Number.isFinite(+d)||d.toISOString().slice(0,10)!==b.date)return 400;
 }
 return 200;
}
// Never dispatch a transaction from staging preparation. Session objects above are test fixtures,
// not authentication credentials. Real verification must be server-side before activation.
function stagingEntry(){return {status:503,body:{error:'Unavailable',acceptingBookings:false}};}
module.exports={inspect,stagingEntry};
