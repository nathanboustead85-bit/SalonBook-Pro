'use strict';
// Server-side fixture only. No HTTP route, order updates or provider calls.
const {createHash}=require('node:crypto');
const {entitlement}=require('../commercial/subscription-entitlements.cjs');
async function withOwner(db,auth,token,slug,collection,id,callback){
  if(process.env.GCLOUD_PROJECT!=='demo-boustio-backend'||
     process.env.FIRESTORE_EMULATOR_HOST!=='127.0.0.1:8080'||
     process.env.FIREBASE_AUTH_EMULATOR_HOST!=='127.0.0.1:9099')throw Error('Emulator required');
  const actor=await auth.verifyIdToken(token,true);
  if(actor.previewBusiness||actor.firebase?.sign_in_provider!=='password'||
     slug!=='test-'+createHash('sha256').update(actor.uid).digest('hex').slice(0,32))throw Error('Forbidden');
  const business=db.collection('previewBusinesses').doc(slug);
  return db.runTransaction(async tx=>{
    const [profile,subscription,order]=await tx.getAll(business,
      business.collection('privatePreview').doc('subscription'),business.collection(collection).doc(id));
    const p=profile.data(),plan=subscription.data();
    if(p?.syntheticOwner!==actor.uid||p.business?.slug!==slug||p.business.acceptingBookings!==false||
       plan?.businessId!==slug||!entitlement(plan,slug,Date.now()).commercialAccess||!order.exists)
      throw Error('Unavailable');
    return callback(tx,business,order,{uid:actor.uid,businessId:slug,active:true});
  });
}
async function reviewOrder(db,auth,simulation,token,slug,id,{saveSnapshot=false}={}){
  if(typeof id!=='string'||!/^[a-f0-9]{64}$/.test(id))throw Error('Forbidden');
  return withOwner(db,auth,token,slug,'practiceOrders',id,(tx,business,order,actor)=>{
    const {status,total,lines}=order.data();
    const result=simulation.reconcileShop(actor,
      {businessId:slug,id:order.id,status,total,lines});
    if(saveSnapshot){
      if(status!=='fulfilled')throw Error('Fulfilled orders only');
      tx.set(business.collection('practiceSettlements').doc(result.source),{
        ...result,orderCreated:order.createTime.toMillis(),resolvedAt:order.data().resolvedAt,checkedAt:Date.now()
      });
    }
    return result;
  });
}

// Test terms are provisioned separately by the server fixture. Never use a manual receipt as a price.
async function reviewAppointment(db,auth,simulation,token,slug,id){
  if(typeof id!=='string'||!/^synthetic-[a-zA-Z0-9-]{1,80}$/.test(id))throw Error('Forbidden');
  return withOwner(db,auth,token,slug,'appointments',id,async(tx,business,doc,actor)=>{
    const booking=doc.data();
    const terms=(await tx.get(business.collection('practiceBookingTerms').doc(id))).data();
    if(booking.synthetic!==true||terms?.businessId!==slug||terms.appointment!==id||
       !doc.updateTime.isEqual(terms.version))throw Error('Current test terms required');
    const result=simulation.reconcileAppointment(actor,{businessId:slug,id,synthetic:true,status:booking.status,
      totalMinor:terms.totalMinor,depositMinor:terms.depositMinor});
    const {deposit,balance,tip}=result.parts;
    tx.set(business.collection('practiceBookingReviews').doc(result.source),{
      source:result.source,version:doc.updateTime,checkedAt:Date.now(),simulation:true,
      total:result.totalMinor,deposit:deposit.paidMinor,balance:balance.paidMinor,
      refunds:result.serviceRefundMinor,tips:result.tipNetMinor,outstanding:result.outstandingMinor,
      review:result.reviewRequired||[deposit,balance,tip].some(p=>p.pendingRefundMinor>0||['failed','pending'].includes(p.status))
    });
    return result;
  });
}
module.exports={reviewOrder,reviewAppointment};
