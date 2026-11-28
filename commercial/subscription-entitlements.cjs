'use strict';
const {statusAt}=require('./subscription-lifecycle.cjs');
function entitlement(record,businessId,now){
 if(typeof businessId!=='string'||!businessId||!Number.isSafeInteger(now)||now<0)throw Error('Invalid context');
 if(record&&record.businessId!==businessId)throw Error('Forbidden');
 const status=statusAt(record,now);
 const enabled=status==='trial'||status==='active';
 return Object.freeze({status,commercialAccess:enabled,liveBillingEnabled:false,deleteCustomerData:false});
}
function requireEntitlement(record,businessId,now){const result=entitlement(record,businessId,now);if(!result.commercialAccess)throw Error('Subscription required');return result;}
module.exports={entitlement,requireEntitlement};
