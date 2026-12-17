'use strict';
const {authenticate}=require('../backend/integration-auth.cjs');
const {requireEntitlement}=require('./subscription-entitlements.cjs');
// Internal guard. Protected writes must execute within the same transaction.
function createCommercialGuard({db,verifyIdToken,clock=Date.now}){
 return async function guard({authorization,businessId},operation){
 const {uid}=await authenticate(authorization,verifyIdToken);
 if(typeof businessId!=='string'||!/^[A-Za-z0-9_-]{1,128}$/.test(businessId)||typeof operation!=='function')throw Error('Invalid request');
 return db.runTransaction(async tx=>{
 const owner=await tx.get(db.collection('businesses').doc(businessId));
 if(!owner.exists||owner.data().ownerUid!==uid)throw Error('Forbidden');
 const sub=await tx.get(db.collection('commercialSubscriptions').doc(businessId));
 const plan=sub.exists?sub.data():null;
 const access=requireEntitlement(plan,businessId,clock());
 const result=await operation(tx,Object.freeze({uid,businessId,status:access.status}));
 // The plan snapshot stays fixed for this attempt, but time can advance.
 // Reject inside the transaction so any staged changes are discarded.
 requireEntitlement(plan,businessId,clock());
 return result;
 });
 };
}
module.exports={createCommercialGuard};
