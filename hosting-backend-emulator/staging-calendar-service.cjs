// Integration boundary only. No HTTP listener, initialized cloud SDK or activation.
const {verifySession}=require('./staging-auth-adapter.cjs');
const {inspect,projectCalendar}=require('./staging-calendar-contract.cjs');
const {createHash}=require('node:crypto');
async function readCalendar(request,authorization,{auth,store,clock}){
 try{
  const now=clock();
  const session=await verifySession(authorization,auth,now);
  const status=inspect(request,session,clock());
  if(status!==200)return {status};
  if(store?.projectId!=='boustio-staging')return {status:503};
  const slug='test-'+createHash('sha256').update(session.uid).digest('hex').slice(0,32);
  // Store adapter must provide one consistent, owner-scoped snapshot.
  const snapshot=await store.readOwnerSnapshot(session.uid,slug,501);
  // Even an absent calendar must pass the final session and expiry checks.
  const current=await verifySession(authorization,auth,clock());
  if(!current||current.uid!==session.uid)return {status:401};
  return projectCalendar(request,current,clock(),snapshot?.setup,snapshot?.catalogue,snapshot?.rows);
 }catch{return {status:503};}
}
function entry(){return {status:503,body:{error:'Unavailable',acceptingBookings:false}};}
module.exports={readCalendar,entry};
