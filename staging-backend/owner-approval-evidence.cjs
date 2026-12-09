'use strict';
const {iamChecks}=require('./physical-test-preflight.cjs');
const {createHash}=require('node:crypto');
const scope='synthetic-physical-demo';
const projectId='boustio-staging',databaseId='boustio-synthetic';
const identities=['calendar','booking-writer','auth-verifier'].map(role=>'boustio-staging-'+role+'@boustio-staging.iam.gserviceaccount.com');
const checks=[...Object.keys(iamChecks),'automatedRegression','externalAiAssessment','gateway','appointmentIntegrity'];
const present=v=>typeof v==='string'&&v.trim().length>0&&v.length<=2048;
const sha=v=>typeof v==='string'&&/^[0-9a-f]{40}$/.test(v);
const digest=v=>createHash('sha256').update(JSON.stringify(v)).digest('hex');
function timestamp(v){if(typeof v!=='string')return NaN;const t=Date.parse(v);return Number.isFinite(t)&&new Date(t).toISOString()===v?t:NaN;}
 // Offline structural validation only: references must be authenticated separately.
function assessOwnerEvidence(e,approval,{release,now,maxAgeMs=86400000}={}){
 const missing=[];
 if(!sha(release)||!Number.isSafeInteger(now)||!Number.isSafeInteger(maxAgeMs)||maxAgeMs<=0||maxAgeMs>86400000)return ['Invalid trusted review context'];
 const fresh=v=>{const t=timestamp(v);return Number.isFinite(t)&&t<=now&&now-t<=maxAgeMs;};
 if(e?.release!==release||e?.scope!==scope||e?.projectId!==projectId||e?.databaseId!==databaseId||JSON.stringify(e?.identities)!==JSON.stringify(identities))missing.push('Evidence scope or release mismatch');
 if(!fresh(e?.observedAt))missing.push('Stale or invalid evidence timestamp');
 for(const key of checks){const f=e?.checks?.[key];if(f?.status!=='verified'||f.release!==release||!present(f.reference)||!fresh(f.observedAt)||timestamp(f.observedAt)>timestamp(e?.observedAt))missing.push('Unverified evidence: '+key);}
 if(!present(approval?.owner)||!present(approval?.reference)||approval?.decision!=='approve-synthetic-only'||approval?.release!==release||approval?.scope!==scope||approval?.evidenceDigest!==digest(e??null)||!fresh(approval?.approvedAt)||timestamp(approval?.approvedAt)<timestamp(e?.observedAt))missing.push('Invalid release-bound owner approval');
 return missing;
}
module.exports={assessOwnerEvidence,checks,identities,scope,digest};
