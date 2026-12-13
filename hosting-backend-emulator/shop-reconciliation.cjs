'use strict';
// Server-side fixture only. No HTTP route, order updates or provider calls.
const {createHash}=require('node:crypto');
const {entitlement}=require('../commercial/subscription-entitlements.cjs');
async function reviewOrder(db,auth,simulation,token,slug,id,{saveSnapshot=false}={}){
  if(process.env.GCLOUD_PROJECT!=='demo-boustio-backend'||
     process.env.FIRESTORE_EMULATOR_HOST!=='127.0.0.1:8080'||
     process.env.FIREBASE_AUTH_EMULATOR_HOST!=='127.0.0.1:9099')throw Error('Emulator required');
  const actor=await auth.verifyIdToken(token,true);
  if(actor.previewBusiness||actor.firebase?.sign_in_provider!=='password'||
     slug!=='test-'+createHash('sha256').update(actor.uid).digest('hex').slice(0,32)||
     typeof id!=='string'||!/^[a-f0-9]{64}$/.test(id))throw Error('Forbidden');
  const business=db.collection('previewBusinesses').doc(slug);
  return db.runTransaction(async tx=>{
    const [profile,subscription,order]=await tx.getAll(business,
      business.collection('privatePreview').doc('subscription'),business.collection('practiceOrders').doc(id));
    const p=profile.data(),plan=subscription.data();
    if(p?.syntheticOwner!==actor.uid||p.business?.slug!==slug||p.business.acceptingBookings!==false||
       plan?.businessId!==slug||!entitlement(plan,slug,Date.now()).commercialAccess||!order.exists)
      throw Error('Unavailable');
    const {status,total,lines}=order.data();
    const result=simulation.reconcileShop({uid:actor.uid,businessId:slug,active:true},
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
module.exports={reviewOrder};
