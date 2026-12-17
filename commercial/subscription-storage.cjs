'use strict';
const {startTrial}=require('./subscription-lifecycle.cjs');
// Server-only adapter; caller must supply verified authentication and trusted clock.
async function activateTrial(db,uid,businessId,clock){
 for(const id of [uid,businessId])if(typeof id!=='string'||! /^[A-Za-z0-9_-]{1,128}$/.test(id))throw new Error('Invalid identity');
 const owner=db.collection('businesses').doc(businessId);
 const sub=db.collection('commercialSubscriptions').doc(businessId);
 return db.runTransaction(async tx=>{
 const business=await tx.get(owner);
 if(!business.exists||business.data().ownerUid!==uid)throw new Error('Forbidden');
 const current=await tx.get(sub);
 // Re-sample after both reads on each retry. Existing records retain their
 // original start and end even when another request wins the race.
 const now=typeof clock==='function'?clock():clock;
 const record=startTrial(current.exists?current.data():null,businessId,now);
 if(!current.exists)tx.create(sub,record);
 return record;
 });
}
module.exports={activateTrial};
