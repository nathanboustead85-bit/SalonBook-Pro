'use strict';
// Admission is evaluated on every request, including warm instances.
// No authority is read from request data, process flags or billing records.
function admits(record, target, now) {
  if (!record || record.project !== 'boustio-staging' ||
      record.database !== 'boustio-synthetic' || record.region !== 'europe-west2' ||
      record.scope !== 'S1-private' || record.deploymentApproved !== true ||
      record.stopVerified !== true || record.billingVerified !== true ||
      record.effectivePolicyReviewed !== true || record.cleanupApproved !== true) return false;
  if (record.governance !== 'R1' || record.externalReviewer !== 'none-known' ||
      record.independentApproval !== false || 'independentDecision' in record ||
      record.residualRiskAccepted !== true || record.externalRequirementsMet !== true ||
      record.seedApproved !== true || typeof record.syntheticWritesApproved !== 'boolean') return false;
  const refs = [record.ownerDecision, record.governanceReference, record.stopReference,
    record.fixtureReference, record.iamReference, record.rollbackReference,
    record.notificationReference, record.residualRiskReference, record.githubEvidence,
    record.externalObligationsReference, record.costReference];
  if (!refs.every(x => typeof x === 'string' && /^[A-Za-z0-9_-]{4,100}$/.test(x)) ||
      new Set(refs.map(x=>x.toLowerCase())).size !== refs.length) return false;
  const {startMs,endMs} = record;
  if (![now,startMs,endMs].every(Number.isSafeInteger) || startMs < 0 ||
      endMs - startMs > 900000 || now < startMs || now >= endMs - 15000) return false;
  return target === 'stagingCalendar' ||
    (record.syntheticWritesApproved === true &&
     ['stagingBookingVerifier','stagingBookingWriter'].includes(target));
}
module.exports = {admits};
