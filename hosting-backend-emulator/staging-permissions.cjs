// Pure synthetic policy; no token verifier, network, database or transaction dispatch.
const {inspect}=require('./staging-boundary.cjs');
const actions=new Set(['CREATE','AMEND','CANCEL']);
function evaluate(request,verifiedFixture,membershipFixture,now){
 const status=inspect(request,verifiedFixture,now);
 if(status!==200)return status;
 if(!request.path.startsWith('/api/business-'))return 403;
 const m=membershipFixture;
 if(!m||m.active!==true||m.projectId!=='boustio-staging'||m.uid!==verifiedFixture.uid||m.business!==request.body.slug)return 403;
 const action=request.path==='/api/business-booking'?'CREATE':request.body.action==='cancel'?'CANCEL':'AMEND';
 if(m.role==='OWNER')return 200;
 if(m.role!=='EMPLOYEE'||!Array.isArray(m.grants)||!m.grants.every(x=>actions.has(x)||x==='READ_CALENDAR'||x==='READ_CUSTOMERS'))return 403;
 return m.grants.includes(action)?200:403;
}
function disabledEntry(){return {status:503,body:{error:'Unavailable',acceptingBookings:false}};}
module.exports={evaluate,disabledEntry};
