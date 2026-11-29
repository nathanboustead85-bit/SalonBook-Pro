'use strict';
const {authenticate}=require('../backend/integration-auth.cjs');
const {cancel,statusAt}=require('./subscription-lifecycle.cjs');
function createContinuityHandler({db,verifyIdToken,clock=Date.now}){
 return async ({authorization,businessId,action})=>{
 const {uid}=await authenticate(authorization,verifyIdToken);
 if(typeof businessId!=='string'||!/^[A-Za-z0-9_-]{1,128}$/.test(businessId)||!['status','cancel'].includes(action))throw Error('Invalid request');
 return db.runTransaction(async tx=>{
 const owner=await tx.get(db.collection('businesses').doc(businessId));
 if(!owner.exists||owner.data().ownerUid!==uid)throw Error('Forbidden');
 const ref=db.collection('commercialSubscriptions').doc(businessId),snap=await tx.get(ref),record=snap.exists?snap.data():null,now=clock();
 if(record&&record.businessId!==businessId)throw Error('Forbidden');
 const next=action==='cancel'?cancel(record,now):record;
 if(next!==record)tx.set(ref,next);
 return {status:statusAt(next,now),endsAt:next?.endsAt??null,cancelAtEnd:next?.cancelAtEnd===true,historyAccessPolicy:'retain',liveBillingEnabled:false};
 });
 };
}
module.exports={createContinuityHandler};
