'use strict';
const {policy}=require('./subscription-policy.cjs');
function sandboxCheckout(businessId){if(typeof businessId!=='string'||!/^[A-Za-z0-9_-]{1,128}$/.test(businessId))throw Error('Invalid business');return Object.freeze({businessId,mode:'simulation',currency:policy.currency,amountMinor:policy.monthlyPriceMinor,interval:'month',trialDays:policy.trialDays,liveBillingEnabled:false});}
function evaluateSandboxPayment(intent,event){
  if(!intent)throw Error('Invalid intent');
  const plan=sandboxCheckout(intent.businessId);
  if(Object.keys(plan).some(key=>intent[key]!==plan[key]))throw Error('Invalid intent');

  // Minimal events omit plan details. Any supplied terms must agree with checkout.
  const optionalTerms=['interval','trialDays','liveBillingEnabled'];
  if(!event||event.mode!==plan.mode||event.businessId!==plan.businessId||
     event.currency!==plan.currency||event.amountMinor!==plan.amountMinor||
     optionalTerms.some(key=>Object.hasOwn(event,key)&&event[key]!==plan[key])||
     !['succeeded','failed','pending'].includes(event.status)){
    throw Error('Invalid simulated event');
  }
  return Object.freeze({status:event.status,simulationOnly:true,grantPaidAccess:false,chargeCustomer:false});
}
module.exports={sandboxCheckout,evaluateSandboxPayment};
