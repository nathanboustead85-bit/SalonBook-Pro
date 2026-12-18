'use strict';
// Server-side fixture only. No HTTP route or provider calls.
const {historyMatches,consistentCheckout}=require('./financial-report.cjs');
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
    if(collection==='practiceOrders'){
      const {matchesCheckoutSource,orderSource}=require('./return-evidence.cjs');
      if(!matchesCheckoutSource(order.data(),orderSource(slug,id)))throw Error('Unavailable');
    }
    const requireAccess=at=>{
      if(!timestamp(at)||at<plan.startedAt||!entitlement(plan,slug,at).commercialAccess)
        throw Error('Unavailable');
    };
    const result=await callback(tx,business,order,{uid:actor.uid,businessId:slug,active:true},requireAccess);
    // Throwing here aborts staged writes if other reads crossed the access boundary.
    requireAccess(Date.now());
    return result;
  });
}
// Called only by the isolated fixture runner. Never initiate a refund within a retryable Firestore transaction.
function resultId(attempt){
  return attempt===1?'refundResult':'refundResult-'+attempt;
}

const {connectRefundKey}=require('../commercial/stripe-simulation.cjs');
const refundOperation=attempt=>attempt===1?'shop-return':'shop-return-'+attempt;
const attemptKey=(actor,source,attempt)=>connectRefundKey(actor.businessId,source,refundOperation(attempt));

const {approvedAmount,timestamp}=require('./return-evidence.cjs');

// The owner must identify the failed attempt. A stale command cannot advance a later failure.
async function retryShopRefund(db,auth,simulation,token,slug,id,expected){
  if(typeof id!=='string'||!/^[a-f0-9]{64}$/.test(id)||!Number.isSafeInteger(expected)||expected<1||
     expected>=Number.MAX_SAFE_INTEGER)throw Error('Invalid retry');
  await withOwner(db,auth,token,slug,'practiceOrders',id,async(tx,business,doc,actor)=>{
    const {returnCase:item,status,total,lines}=doc.data();
    if(status!=='fulfilled'||item?.status!=='approved'||!item.queuedAt||
       (item.refundAttempt??1)!==expected||!['failed','cancelled'].includes(item.refundStatus))
      throw Error('Retry unavailable');
    const audit=doc.ref.collection('returnEvents');
    const prior=(await tx.get(audit.doc(resultId(expected)))).data();
    const result=simulation.reconcileShop(actor,{businessId:slug,id,status,total,lines});
    const amount=await approvedAmount(tx,doc,actor.uid);
    await retryEvidence(tx,doc,actor,simulation,result.source,expected,amount);
    const terminal=item.refundStatus==='failed'?'refund_failed':'refund_canceled';
    if(!prior?.requestKey||prior.actor!==actor.uid||prior.refundStatus!==item.refundStatus||prior.amount!==amount||
       prior.at!==item.refundAt||!['paid','partially_refunded'].includes(result.review)||
       result.paidMinor-result.refundedMinor<amount||
       !simulation.report(actor,'connect').history.some(e=>e.id===result.source&&e.requestKey===prior.requestKey&&
         e.status===terminal&&e.at===prior.at&&e.amountMinor===amount))throw Error('Review refund');
    await refundOutcome(tx,doc,actor,simulation,result.source,expected,amount);
    const {refundStatus,refundAt,retryRequestedAt,...queued}=item;
    const at=Date.now();
    if(at<(retryRequestedAt??refundAt))throw Error('Return evidence incomplete');
    tx.create(audit.doc('retry-'+expected),{actor:actor.uid,at,amount,previous:refundStatus,
      ...(retryRequestedAt===undefined?{}:{requestedAt:retryRequestedAt})});
    tx.update(doc.ref,{returnCase:{...queued,refundAttempt:expected+1}});
  });
}

// A changed attempt number selects a fresh refund key. Require evidence before using it.
async function retryEvidence(tx,doc,actor,simulation,source,attempt,amount){
  const events=doc.ref.collection('returnEvents'),item=doc.data().returnCase;
  const request=(await tx.get(events.doc('requestRetry-'+attempt))).data();
  if(request||Object.hasOwn(item,'retryRequestedAt')){
    if(!timestamp(item.retryRequestedAt)||!timestamp(item.refundAt)||item.retryRequestedAt<item.refundAt||
       request?.actor!==actor.uid||request.amount!==amount||request.at!==item.retryRequestedAt)
      throw Error('Return evidence incomplete');
  }
  if(attempt===1)return item.queuedAt;
  const [retry,prior,previousRequest]=(await tx.getAll(events.doc('retry-'+(attempt-1)),
    events.doc(resultId(attempt-1)),events.doc('requestRetry-'+(attempt-1))))
    .map(snapshot=>snapshot.data());
  if(retry?.actor!==actor.uid||retry.amount!==amount||!timestamp(retry.at)||
     !timestamp(prior?.at)||prior.at<item.queuedAt||retry.at<prior.at||
     (item.refundAt!=null&&item.refundAt<retry.at)||
     prior?.actor!==actor.uid||prior.amount!==amount||prior.requestKey!==attemptKey(actor,source,attempt-1)||prior.refundStatus!==retry.previous||
     !['failed','cancelled'].includes(retry.previous)||
     !simulation.report(actor,'connect').history.some(e=>e.id===source&&e.requestKey===prior.requestKey&&
       e.status===(retry.previous==='failed'?'refund_failed':'refund_canceled')&&e.at===prior.at&&e.amountMinor===amount))
    throw Error('Return evidence incomplete');
  // Direct fixture retries have no request. Older queued retries can have
  // a request without its time copied into the advancement record.
  if(previousRequest||Object.hasOwn(retry,'requestedAt')){
    if(previousRequest?.actor!==actor.uid||previousRequest.amount!==amount||
       !timestamp(previousRequest.at)||previousRequest.at<prior.at||previousRequest.at>retry.at||
       (Object.hasOwn(retry,'requestedAt')&&retry.requestedAt!==previousRequest.at))
      throw Error('Return evidence incomplete');
  }
  return retry.at;
}

// A replay must agree with both the terminal simulation event and the stored audit.
async function refundOutcome(tx,doc,actor,simulation,source,attempt,amount,key,earliest){
  const item=doc.data().returnCase;
  const saved=(await tx.get(doc.ref.collection('returnEvents').doc(resultId(attempt)))).data();
  const recorded=Object.hasOwn(item,'refundStatus')||Object.hasOwn(item,'refundAt');
  if(!recorded&&!saved&&!key)return null;
  const requestKey=key??saved?.requestKey;
  if(requestKey!==attemptKey(actor,source,attempt)||!!saved!==recorded)throw Error('Refund outcome incomplete');
  const events=simulation.report(actor,'connect').history.filter(e=>e.id===source&&e.requestKey===requestKey&&
    ['partially_refunded','refunded','refund_failed','refund_canceled'].includes(e.status));
  if(!events.length&&!recorded)return null;
  const event=events[0];
  if(events.length!==1||event.amountMinor!==amount||!timestamp(event.at)||event.at<(earliest??item.queuedAt))throw Error('Refund outcome inconsistent');
  const refundStatus=event.status==='refund_canceled'?'cancelled':event.status==='refund_failed'?'failed':'confirmed';
  if(recorded&&(saved.actor!==actor.uid||saved.requestKey!==requestKey||saved.at!==event.at||
     saved.amount!==amount||saved.refundStatus!==refundStatus||item.refundStatus!==refundStatus||
     item.refundAt!==event.at))throw Error('Refund outcome inconsistent');
  return {refundStatus,at:event.at};
}

async function processQueuedRefund(db,auth,simulation,token,slug,id){
  if(typeof id!=='string'||!/^[a-f0-9]{64}$/.test(id))throw Error('Forbidden');
  const [actor,source,amount,attempt,retryRequested]=await withOwner(db,auth,token,slug,'practiceOrders',id,async(tx,business,doc,actor)=>{
    const {returnCase:item,status,total,lines}=doc.data();
    if(status!=='fulfilled'||item?.status!=='approved'||!item.queuedAt)throw Error('Not queued');
    const result=simulation.reconcileShop(actor,{businessId:slug,id,status,total,lines});
    if(result.review==='amount_mismatch')throw Error('Amount changed');
    const attempt=item.refundAttempt??1;
    if(!Number.isSafeInteger(attempt)||attempt<1)throw Error('Invalid attempt');
    const amount=await approvedAmount(tx,doc,actor.uid);
    await retryEvidence(tx,doc,actor,simulation,result.source,attempt,amount);
    await refundOutcome(tx,doc,actor,simulation,result.source,attempt,amount);
    return [actor,result.source,amount,attempt,!!item.retryRequestedAt];
  });
  if(retryRequested){
    await retryShopRefund(db,auth,simulation,token,slug,id,attempt);
    return processQueuedRefund(db,auth,simulation,token,slug,id);
  }
  const request=simulation.refund(actor,source,refundOperation(attempt),amount);
  if(request.idempotencyKey!==attemptKey(actor,source,attempt)||request.amount!==amount)throw Error('Refund outcome inconsistent');
  await withOwner(db,auth,token,slug,'practiceOrders',id,async(tx,business,doc,who,requireAccess)=>{
    // Commit the settlement, return outcome and audit together, including on recovery.
    const order=doc.data(),item=order.returnCase;
    if((item?.refundAttempt??1)!==attempt||item?.status!=='approved'||!item.queuedAt||(item.amount??order.total)!==amount)
      throw Error('Return changed');
    if(await approvedAmount(tx,doc,who.uid)!==amount)throw Error('Return changed');
    const earliest=await retryEvidence(tx,doc,who,simulation,source,attempt,amount);
    const event=await refundOutcome(tx,doc,who,simulation,source,attempt,amount,request.idempotencyKey,earliest);
    const result=await reconcileOrder(tx,business,doc,who,simulation,slug,true,requireAccess);
    if(result.source!==source||result.review==='amount_mismatch')throw Error('Order changed');
    if(!event||item.refundStatus)return;
    const {refundStatus}=event;
    tx.create(doc.ref.collection('returnEvents').doc(resultId(attempt)),{requestKey:request.idempotencyKey,actor:who.uid,at:event.at,refundStatus,amount});
    tx.update(doc.ref,{returnCase:{...item,refundStatus,refundAt:event.at}});
  });
  return request;
}
async function reviewOrder(db,auth,simulation,token,slug,id,{saveSnapshot=false}={}){
  if(typeof id!=='string'||!/^[a-f0-9]{64}$/.test(id))throw Error('Forbidden');
  return withOwner(db,auth,token,slug,'practiceOrders',id,(tx,business,order,actor,requireAccess)=>{
    return reconcileOrder(tx,business,order,actor,simulation,slug,saveSnapshot,requireAccess);
  });
}
async function reconcileOrder(tx,business,order,actor,simulation,slug,saveSnapshot,requireAccess){
  const {status,total,lines}=order.data();
  const result=simulation.reconcileShop(actor,
    {businessId:slug,id:order.id,status,total,lines});
  if(saveSnapshot){
    if(status!=='fulfilled')throw Error('Fulfilled orders only');
    const ref=business.collection('practiceSettlements').doc(result.source);
    const {checkedAt,...previous}=(await tx.get(ref)).data()??{};
    const snapshot={...result,orderCreated:order.createTime.toMillis(),resolvedAt:order.data().resolvedAt};
    // Redelivery must not advance the evidence timestamp.
    const now=Date.now();
    requireAccess(now);
    // A clock correction cannot move the check before fulfilment or erase
    // newer evidence. Retry once the clock catches up.
    if(!timestamp(snapshot.resolvedAt)||snapshot.resolvedAt>now||
       (timestamp(checkedAt)&&checkedAt>now))throw Error('Settlement time inconsistent');
    if(!timestamp(checkedAt)||checkedAt<snapshot.resolvedAt||
       !require('node:util').isDeepStrictEqual(previous,snapshot))
      tx.set(ref,{...snapshot,checkedAt:now});
  }
  return result;
}

// Test terms are provisioned separately by the server fixture. Never use a manual receipt as a price.
async function reviewAppointment(db,auth,simulation,token,slug,id,inspectOnly=false){
  if(typeof id!=='string'||!/^synthetic-[a-zA-Z0-9-]{1,80}$/.test(id))throw Error('Forbidden');
  return withOwner(db,auth,token,slug,'appointments',id,async(tx,business,doc,actor,requireAccess)=>{
    const booking=doc.data();
    const agreed=Object.hasOwn(booking,'checkout');
    if(agreed&&!consistentCheckout(booking.checkout))throw Error('Current test terms required');
    const terms=agreed?{...booking.checkout,businessId:slug,appointment:id,version:doc.updateTime}:
      (await tx.get(business.collection('practiceBookingTerms').doc(id))).data();
    if(booking.synthetic!==true||terms?.businessId!==slug||terms.appointment!==id||
       !doc.updateTime.isEqual(terms.version))throw Error('Current test terms required');
    const result=simulation.reconcileAppointment(actor,{businessId:slug,id,synthetic:true,status:booking.status,
      totalMinor:terms.totalMinor,depositMinor:terms.depositMinor});
    if(inspectOnly)return result;
    const {deposit,balance,tip}=result.parts;
    const ref=business.collection('practiceBookingReviews').doc(result.source);
    const previous=(await tx.get(ref)).data();
    const snapshot={
      source:result.source,version:doc.updateTime,checkedAt:Date.now(),simulation:true,
      transactions:result.transactions,refundAttempts:result.refundAttempts,appointmentFeeMinor:result.appointmentFeeMinor,
      total:result.totalMinor,deposit:deposit.paidMinor,balance:balance.paidMinor,
      refunds:result.serviceRefundMinor,tips:result.tipNetMinor,tipStatus:tip.status,outstanding:result.outstandingMinor,
      review:result.reviewRequired||[deposit,balance,tip].some(p=>p.pendingRefundMinor>0||['failed','pending'].includes(p.status))
    };
    // Compare complete histories independent of Firestore map key order.
    // Keep the original check time only for a valid, unchanged review.
    const {checkedAt,version,...saved}=previous??{};
    const {checkedAt:now,version:current,...expected}=snapshot;
    // Preserve a later review across clock rollback. Out-of-range timestamps
    // are damaged evidence and still need repair on a valid retry.
    requireAccess(now);
    if(timestamp(checkedAt)&&checkedAt>now)throw Error('Appointment review time inconsistent');
    if(!timestamp(checkedAt)||
       !current.isEqual(version)||!require('node:util').isDeepStrictEqual(saved,expected))
      tx.set(ref,snapshot);
    return result;
  });
}
// Keep simulation changes outside retriable Firestore callbacks. An exact redelivery
// can repair an interrupted snapshot write without applying the payment twice.
async function receiveAppointment(db,auth,simulation,token,slug,id,raw,signature){
  const current=await reviewAppointment(db,auth,simulation,token,slug,id,true);
  if(!Buffer.isBuffer(raw)||raw.length>65536)throw Error('Invalid delivery');
  const event=JSON.parse(raw.toString('utf8'));
  const reference=event.data?.object?.metadata?.reference;
  if(!['payment_intent.succeeded','payment_intent.payment_failed','refund.updated','fixture.appointment_statement'].includes(event.type)||
     !Object.values(current.parts).some(p=>p.reference===reference))throw Error('Unrelated event');
  const outcome=simulation.receive('connect',raw,signature);
  await reviewAppointment(db,auth,simulation,token,slug,id);
  return outcome;
}
function validRules(rules){
  if(!Array.isArray(rules)||rules.length>103)return false;
  const seen=new Set();
  return rules.every(r=>{
    if(!r||typeof r.scope!=='string'||!/^(default|new|returning|service:[A-Za-z0-9_-]{1,128})$/.test(r.scope)||
       seen.has(r.scope)||Object.keys(r).length!==3||!Number.isInteger(r.value))return false;
    seen.add(r.scope);
    return r.mode==='fixed'?r.value>0&&r.value<=99999999:
      r.mode==='percent'&&r.scope!=='default'&&r.value>=0&&r.value<=100;
  });
}
function needsVisitHistory(policy,serviceId){
  return policy.rules.some(r=>['new','returning'].includes(r.scope))&&
    !policy.rules.some(r=>r.scope==='service:'+serviceId);
}
function selectDeposit(policy,total,serviceId,returning){
  for(const scope of ['service:'+serviceId,returning?'returning':'new','default']){
    const rule=policy.rules.find(r=>r.scope===scope);
    if(rule)return {scope,depositMinor:rule.mode==='fixed'?Math.min(total,rule.value):Math.floor((total*rule.value+50)/100)};
  }
  return {scope:'default',depositMinor:Math.floor((total*policy.percent+50)/100)};
}
async function depositPolicy(tx,business){
  const doc=await tx.get(business.collection('practiceSettings').doc('deposit'));
  const {percent,version,rules=[]}=doc.exists?doc.data():{percent:25,version:0};
  if(!Number.isInteger(percent)||percent<0||percent>100||!Number.isSafeInteger(version)||version<0)
    throw Error('Invalid deposit policy');
  if(!validRules(rules))throw Error('Invalid deposit rules');
  return {percent,version,rules};
}
// totalMinor comes from the server's synthetic price fixture, never the browser.
async function provisionTerms(db,auth,token,slug,id,totalMinor){
  if(typeof id!=='string'||!/^synthetic-[a-zA-Z0-9-]{1,80}$/.test(id)||
     !Number.isSafeInteger(totalMinor)||totalMinor<1||totalMinor>99999999)throw Error('Invalid booking terms');
  return withOwner(db,auth,token,slug,'appointments',id,async(tx,business,doc)=>{
    if(doc.data().synthetic!==true||doc.data().status!=='confirmed')throw Error('Unavailable');
    if(Object.hasOwn(doc.data(),'checkout'))throw Error('Checkout terms already agreed');
    const ref=business.collection('practiceBookingTerms').doc(id);
    const previous=await tx.get(ref);
    if(previous.exists){
      const old=previous.data();
      if(old.businessId!==slug||old.appointment!==id||old.totalMinor!==totalMinor||
         !doc.updateTime.isEqual(old.version))throw Error('Terms require review');
      return old;
    }
    const policy=await depositPolicy(tx,business);
    const booking=doc.data();
    let returning=false;
    if(needsVisitHistory(policy,booking.serviceId)&&typeof booking.owner==='string'&&booking.owner.trim()){
      const visits=await require('./manual-payments.cjs').customerVisits(tx,business,booking.owner,booking.date);
      if(!visits)throw Error('Review attendance history');
      returning=visits.some(v=>v.outcome==='attended'&&v.date<booking.date);
    }
    const applied=selectDeposit(policy,totalMinor,booking.serviceId||'',returning);
    const terms={businessId:slug,appointment:id,version:doc.updateTime,policy,totalMinor,...applied};
    tx.create(ref,terms);
    return terms;
  });
}
module.exports={needsVisitHistory,consistentCheckout,retryShopRefund,processQueuedRefund,reviewOrder,receiveAppointment,reviewAppointment,depositPolicy,provisionTerms,validRules,selectDeposit};

module.exports.customerSummary=async function customerSummary(db,actor,body){
  if(process.env.GCLOUD_PROJECT!=='demo-boustio-backend'||process.env.FIRESTORE_EMULATOR_HOST!=='127.0.0.1:8080'||
     actor?.firebase?.sign_in_provider!=='password'||actor.previewBusiness||!actor.uid)return {status:403};
  const {slug,id,tipMinor,version}=body??{};
  const save=tipMinor!==undefined;
  const validTip=value=>Number.isSafeInteger(value)&&value>0&&value<=99999999;
  const validVersion=value=>typeof value==='string'&&/^[a-f0-9]{64}$/.test(value);
  if(typeof slug!=='string'||!/^test-[a-f0-9]{32}$/.test(slug)||typeof id!=='string'||!/^[a-zA-Z0-9_-]{1,128}$/.test(id)||
    Object.keys(body).length!==(save?4:2)||save&&(!validTip(tipMinor)||!validVersion(version)))return {status:400};
  const hash=v=>createHash('sha256').update(v).digest('hex');
  const business=db.collection('previewBusinesses').doc(slug);
  const source=hash(slug+':appointment:'+id);
  const preference=business.collection('practiceTipChoices').doc(source);
  return db.runTransaction(async tx=>{
    const [profile,plan,doc,review,choice]=await tx.getAll(business,business.collection('privatePreview').doc('subscription'),
      business.collection('appointments').doc(id),business.collection('practiceBookingReviews').doc(source),preference);
    const p=profile.data(),a=doc.data(),r=review.data();
    if(!p?.syntheticOwner||'test-'+hash(p.syntheticOwner).slice(0,32)!==slug||p.business?.slug!==slug||
       p.business.published!==true||p.business.acceptingBookings!==false||plan.data()?.businessId!==slug||
       !entitlement(plan.data(),slug,Date.now()).commercialAccess||a?.synthetic!==true||a.owner!==actor.uid)return {status:403};
    const unavailable={status:409};
    if(!r||!require('./financial-report.cjs').appointmentPayments(
      [{...a,source,version:doc.updateTime}],new Map([[source,r]]),'','').matched)return unavailable;
    const {register,past}=require('./manual-payments.cjs').visitRegister(business,{docs:[doc]});
    const attended=past.length&&await require('./manual-payments.cjs').verifiedAttendance(tx,register.doc(past[0].key));
    // Attendance may have needed two more reads. Use one decision time
    // for disclosure, replay and any new synthetic tip selection.
    const decidedAt=Date.now();
    if(!entitlement(plan.data(),slug,decidedAt).commercialAccess)return {status:403};
    if(r.checkedAt>decidedAt||!historyMatches(r,decidedAt))return unavailable;
    // A refunded tip can net to zero. Never reopen tipping on a contradictory
    // status flag or while a refund attempt needs review.
    const eligible=!!attended&&r.review===false&&r.tipStatus==='absent'&&!r.outstanding&&!r.refunds&&!r.tips&&
      !r.transactions?.some(event=>event.kind==='tip')&&!r.refundAttempts?.length;
    const transactions=(r.transactions??[]).map(({kind,amountMinor,at})=>({kind,amountMinor,at}));
    const stamp=hash(JSON.stringify([source,review.updateTime.seconds,review.updateTime.nanoseconds]));
    const old=choice.data();
    if(old&&(old.uid!==actor.uid||!doc.createTime.isEqual(old.created)||
       !validTip(old.tipMinor)||!validVersion(old.version)||
       !Number.isSafeInteger(old.at)||old.at<=0||old.at>decidedAt))return unavailable;
    if(save){
      // A previous selection is historical after a new review, never a fresh confirmation.
      if(!eligible||version!==stamp||old&&(old.version!==version||old.tipMinor!==tipMinor))return unavailable;
      if(!old)tx.create(preference,{uid:actor.uid,created:doc.createTime,tipMinor,version,at:decidedAt});
    }
    return {status:200,body:{synthetic:true,slug,id,version:stamp,eligible:eligible&&!old&&!save,
      transactions,receipt:source.slice(0,16),business:p.business.name,date:a.date,start:a.start,
      selected:old?.tipMinor??tipMinor??null,total:r.total,deposit:r.deposit,balance:r.balance,
      refunds:r.refunds,tips:r.tips,outstanding:r.outstanding,checkedAt:r.checkedAt,review:r.review}};
  });
};
