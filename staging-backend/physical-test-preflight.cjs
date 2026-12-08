'use strict';
const assert=require('node:assert/strict');
const plan=require('./permission-plan.json');
const writer=require('./writer-permission-plan.json');
const env=require('../docs/shared-staging-environment.json');
function blockers(e=env,p=plan,w=writer){
 const missing=[];
 if(e.projectId!=='boustio-staging'||e.origin!=='https://boustio-staging.web.app')missing.push('Verified staging project and HTTPS origin');
 if(e.authentication!=='verified')missing.push('Verified synthetic authentication');
 if(e.databasePermissions!=='verified')missing.push('Verified database isolation and effective IAM');
 if(p.activationApproved!==true||!e.approval)missing.push('Independent review and explicit staging approval');
 if(p.deploymentEnabled!==true||e.deployment!==true)missing.push('Separate staging deployment authorization');
 if(w.project!=='boustio-staging'||w.identity!=='boustio-staging-booking-writer@boustio-staging.iam.gserviceaccount.com'||w.databaseId!=='boustio-synthetic'||w.readerIdentityUnchanged!==true)missing.push('Separate restricted writer identity');
 if(w.activationApproved!==true||w.deploymentEnabled!==true)missing.push('Restricted writer independent verification and authorization');
 if(e.writerPermissions!=='verified')missing.push('Verified effective writer permissions and synthetic database isolation');
 for(const k of ['liveBookings','payments','messaging','devMigration'])if(e[k]!==false)missing.push('Unsafe flag: '+k);
 return missing;
}
if(require.main===module){
 const missing=blockers();
 assert.ok(missing.length>0,'Unexpected activation: independent review required');
 console.log('Physical connectivity BLOCKED:\n'+missing.join('\n'));
}
module.exports={blockers};
