const {URL}=require('node:url');
function validate(config, approval){
 const errors=[];
 if(!config||!approval)return {ready:false,errors:['Missing configuration or approval']};
 if(config.environment!=='staging')errors.push('Staging only');
 if(!/^boustio-staging(?:-fixture)?$/.test(config.projectId||'')||config.projectId!==approval.projectId)errors.push('Unapproved project');
 try{
  const u=new URL(config.origin);
  if((config.projectId==='boustio-staging'&&u.origin!=='https://boustio-staging.web.app')||u.protocol!=='https:'||u.username||u.password||u.port||u.pathname!=='/'||u.search||u.hash||u.origin!==config.origin||u.origin!==approval.origin)errors.push('Unapproved HTTPS origin');
 }catch{errors.push('Invalid origin');}
 for(const k of ['liveBookings','payments','messaging','deployment','devMigration'])if(config[k]!==false)errors.push(k+' must be disabled');
 for(const k of ['environmentIsolation','sessionExpiry','sessionRevocation','tenantIsolation','atomicConflicts','offlineRecovery','customerHistory'])if(approval[k]!==true)errors.push(k+' evidence missing');
 return {ready:errors.length===0,errors};
}
function sessionAllowed(session,slug,now){
 return !!session&&typeof slug==='string'&&slug.length>0&&session.business===slug&&session.verified===true&&session.revoked===false&&Number.isFinite(now)&&Number.isFinite(session.expiresAt)&&session.expiresAt>now;
}
// Readiness checks only; never grants network or deployment permission.
module.exports={validate,sessionAllowed};
