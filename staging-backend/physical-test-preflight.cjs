'use strict';
const assert=require('node:assert/strict');
const plan=require('./permission-plan.json');
const writer=require('./writer-permission-plan.json');
const env=require('../docs/shared-staging-environment.json');
const project='boustio-staging';
const databaseId='boustio-synthetic';
const readerIdentity='boustio-staging-calendar@boustio-staging.iam.gserviceaccount.com';
const writerIdentity='boustio-staging-booking-writer@boustio-staging.iam.gserviceaccount.com';
const verifierIdentity='boustio-staging-auth-verifier@boustio-staging.iam.gserviceaccount.com';
const iamChecks=Object.freeze({
 inheritedPolicy:'Effective inherited grants, conditions, groups and denies',
 runtimeIdentities:'Actual reader, writer and separate verifier runtime identities',
 calendarReader:'Reader synthetic database access and write denial',
 bookingWriter:'Writer synthetic database access and forbidden permission denial',
 defaultDatabase:'Default database read, create, update and delete denial',
 verifier:'Revocation lookup and restricted verifier invocation',
 impersonation:'Keys, impersonation, token creation and deployment identity scope',
 federation:'Exact federation scope and independent negative cases',
 protectedProjects:'Effective DEV and production isolation',
 clientRules:'Published synthetic database rules and direct client denial'
});
const present=value=>typeof value==='string'&&value.trim().length>0;

function reviewedIam(evidence){
 return evidence?.projectId===project&&evidence.databaseId===databaseId&&
  evidence.readerIdentity===readerIdentity&&evidence.writerIdentity===writerIdentity&&
  evidence.verifierIdentity===verifierIdentity&&
  present(evidence.reviewer)&&present(evidence.reviewReference)&&
  typeof evidence.observedAt==='string'&&
  /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d{3})?Z$/.test(evidence.observedAt)&&
  !Number.isNaN(Date.parse(evidence.observedAt))&&
  new Date(evidence.observedAt).toISOString().replace('.000Z','Z')===evidence.observedAt.replace('.000Z','Z');
}

// Compare candidate plans only. Live grants and workload identities require separate evidence.
function exactList(actual,expected){
 return Array.isArray(actual)&&actual.length===expected.length&&expected.every(item=>actual.includes(item));
}

function blockers(e=env,p=plan,w=writer){
 const missing=[];
 if(e.projectId!=='boustio-staging'||e.origin!=='https://boustio-staging.web.app')missing.push('Verified staging project and HTTPS origin');
 if(e.authentication!=='verified')missing.push('Verified synthetic authentication');
 if(e.databasePermissions!=='verified')missing.push('Verified database isolation and effective IAM');
 if(p.project!==project||p.proposedRuntimeIdentity!==readerIdentity)missing.push('Dedicated staging calendar reader identity');
 if(p.region!=='europe-west2')missing.push('Reviewed staging calendar region');
 if(!exactList(p.proposedRuntimeRoles,['roles/datastore.viewer','roles/firebaseauth.viewer']))
  missing.push('Review changed calendar role plan');
 if(!exactList(w.proposedPermissions,['datastore.entities.get','datastore.entities.create',
    'datastore.entities.update','datastore.databases.get']))
  missing.push('Review changed booking writer permission plan');
 if(!Array.isArray(w.deniedExpected)||!['datastore.entities.delete','firebaseauth.users.update']
    .every(permission=>w.deniedExpected.includes(permission)))
  missing.push('Preserve booking writer denial checks');
 const evidence=e.iamEvidence;
 if(!reviewedIam(evidence))missing.push('Scoped independent IAM review reference and timestamp');
 for(const [key,label] of Object.entries(iamChecks)){
  const finding=evidence?.checks?.[key];
  if(finding?.status!=='verified'||!present(finding.reference))missing.push('IAM evidence: '+label);
 }
 const approval=e.approval;
 if(p.activationApproved!==true||approval?.projectId!==project||
    approval.scope!=='synthetic-physical-demo'||!present(approval.owner)||!present(approval.reference)||
    approval.owner===evidence?.reviewer||approval.reference===evidence?.reviewReference||
    !present(approval.iamReviewReference)||approval.iamReviewReference!==evidence?.reviewReference)
  missing.push('Independent review and explicit staging approval');
 if(p.deploymentEnabled!==true||e.deployment!==true)missing.push('Separate staging deployment authorization');
 if(w.project!==project||w.identity!==writerIdentity||w.databaseId!==databaseId||w.readerIdentityUnchanged!==true)missing.push('Separate restricted writer identity');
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
module.exports={blockers,iamChecks};
