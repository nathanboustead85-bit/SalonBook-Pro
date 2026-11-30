'use strict';
// Checklist only, not an authorization mechanism.
const required=Object.freeze(['security','billing','monitoring','restore','rollback','runtime','load','ownerConsent','businessConsent','support','privacy','bookingAcceptance']);
function assess(e={}){
 const missing=required.filter(k=>!Object.hasOwn(e||{},k)||e[k]!==true);
 return {missing,checklistComplete:missing.length===0,pilotAuthorized:false,productionAuthorized:false};
}
module.exports={required,assess};
