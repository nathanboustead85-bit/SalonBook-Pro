'use strict';
const assert=require('node:assert/strict');
const plan=require('./permission-plan.json');
const env=require('../docs/shared-staging-environment.json');
function blockers(e=env,p=plan){
 const missing=[];
 if(e.projectId!=='boustio-staging'||e.origin!=='https://boustio-staging.web.app')missing.push('Verified staging project and HTTPS origin');
 if(e.authentication!=='verified')missing.push('Verified synthetic authentication');
 if(e.databasePermissions!=='verified')missing.push('Verified database isolation and effective IAM');
 if(p.activationApproved!==true||!e.approval)missing.push('Independent review and explicit staging approval');
 if(p.deploymentEnabled!==true||e.deployment!==true)missing.push('Separate staging deployment authorization');
 for(const k of ['liveBookings','payments','messaging','devMigration'])if(e[k]!==false)missing.push('Unsafe flag: '+k);
 return missing;
}
if(require.main===module){
 const missing=blockers();
 assert.ok(missing.length>0,'Unexpected activation: independent review required');
 console.log('Physical connectivity BLOCKED:\n'+missing.join('\n'));
}
module.exports={blockers};
