'use strict';
// Checklist only, not an authorization mechanism.
const required=Object.freeze(['security','billing','monitoring','restore','rollback','runtime','load','ownerConsent','businessConsent','support','privacy','bookingAcceptance',
 'pilotScope','stopCriteria','manualFallback']);
function assess(e={}){
 const records=e&&typeof e==='object'&&!Array.isArray(e)?e:{};
 const missing=required.filter(k=>Object.getOwnPropertyDescriptor(records,k)?.value!==true);
 return {missing,checklistComplete:missing.length===0,pilotAuthorized:false,productionAuthorized:false};
}
module.exports={required,assess};
