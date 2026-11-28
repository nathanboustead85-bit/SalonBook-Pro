'use strict';
const policy=Object.freeze({currency:'GBP',monthlyPriceMinor:1999,trialDays:30,directBookingCommissionMinor:0,liveBillingEnabled:false});
function trialEnd(start){if(!Number.isSafeInteger(start)||start<0)throw new TypeError('Invalid trial start');const end=start+policy.trialDays*86400000;if(!Number.isSafeInteger(end))throw new RangeError('Invalid trial end');return end;}
module.exports={policy,trialEnd};
