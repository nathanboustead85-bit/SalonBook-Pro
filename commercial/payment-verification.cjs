'use strict';
const {createHmac,timingSafeEqual,createHash}=require('node:crypto');
const {sandboxCheckout,evaluateSandboxPayment}=require('./payment-foundation.cjs');
function createSandboxVerifier({db,secret,clock=Date.now}){
 if(typeof secret!=='string'||Buffer.byteLength(secret)<32)throw Error('Invalid sandbox secret');
 return async (raw,signature)=>{
 if(typeof raw!=='string'||Buffer.byteLength(raw)>8192||typeof signature!=='string'||!/^[a-f0-9]{64}$/.test(signature))throw Error('Invalid signature');
 const expected=createHmac('sha256',secret).update(raw).digest();
 if(!timingSafeEqual(expected,Buffer.from(signature,'hex')))throw Error('Invalid signature');
 const e=JSON.parse(raw);
 if(!e||typeof e.id!=='string'||!/^[A-Za-z0-9_-]{1,128}$/.test(e.id)||!Number.isSafeInteger(e.timestamp)||Math.abs(clock()-e.timestamp)>300000)throw Error('Invalid or stale event');
 const result=evaluateSandboxPayment(sandboxCheckout(e.businessId),e);
 const digest=createHash('sha256').update(raw).digest('hex');
 const ref=db.collection('sandboxPaymentReceipts').doc(e.id);
 return db.runTransaction(async tx=>{
 const old=await tx.get(ref);
 if(old.exists){if(old.data().digest!==digest)throw Error('Conflicting event');return {duplicate:true,...old.data().result};}
 tx.create(ref,{digest,result});return {duplicate:false,...result};
 });
 };
}
module.exports={createSandboxVerifier};
