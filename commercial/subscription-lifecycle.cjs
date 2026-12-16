'use strict';
const {trialEnd}=require('./subscription-policy.cjs');
function timestamp(n){if(!Number.isSafeInteger(n)||n<0)throw new TypeError('Invalid timestamp');return n;}
function startTrial(existing,businessId,now){timestamp(now);if(typeof businessId!=='string'||!businessId.trim())throw new TypeError('Invalid business');if(existing){if(existing.businessId!==businessId)throw new Error('Business mismatch');return existing;}return Object.freeze({businessId,status:'trial',startedAt:now,endsAt:trialEnd(now),cancelAtEnd:false});}
function statusAt(record,now){
  timestamp(now);
  if(!record)return 'none';
  timestamp(record.endsAt);
  if(!['trial','active','cancelled','expired'].includes(record.status))throw new Error('Invalid status');
  if(record.status==='cancelled'||record.status==='expired')return record.status;
  if(now>=record.endsAt)return record.cancelAtEnd?'cancelled':'expired';
  const start=record.startedAt;
  if(!Number.isSafeInteger(start)||start<0||now<start)return 'none';
  // A later stored end cannot extend the single trial. Paid periods have
  // their own renewal dates and are not subject to the trial length.
  if(record.status==='trial'&&record.endsAt>trialEnd(start))return 'none';
  return record.status;
}
function cancel(record,now){
  const status=statusAt(record,now);
  // The continuity handler only persists a changed record.
  if(!['trial','active'].includes(status)||record.cancelAtEnd===true)return record;
  return Object.freeze({...record,cancelAtEnd:true});
}
function simulateRenewal(record,now,endsAt){timestamp(now);timestamp(endsAt);if(statusAt(record,now)!=='active'||record.cancelAtEnd||endsAt<=record.endsAt)throw new Error('Renewal not permitted');return Object.freeze({...record,endsAt});}
module.exports={startTrial,statusAt,cancel,simulateRenewal};
