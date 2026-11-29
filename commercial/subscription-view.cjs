'use strict';
const {policy}=require('./subscription-policy.cjs');
const {statusAt}=require('./subscription-lifecycle.cjs');
function subscriptionView(record,now){
 const status=statusAt(record,now),end=record?.endsAt??null;
 return Object.freeze({price:'£'+(policy.monthlyPriceMinor/100).toFixed(2),trialDays:policy.trialDays,status,daysRemaining:status==='trial'?Math.ceil((end-now)/86400000):0,endDate:end===null?null:new Date(end).toISOString().slice(0,10),cancelAtEnd:record?.cancelAtEnd===true,canPreviewCancel:['trial','active'].includes(status)&&!record.cancelAtEnd,liveBillingEnabled:false});
}
module.exports={subscriptionView};
