'use strict';
// Local contract fixtures only. No transport, credentials, entitlement writes or real funds.
const {createHash,createHmac,timingSafeEqual}=require('node:crypto');
const {sandboxCheckout}=require('./payment-foundation.cjs');
const {startTrial,cancel,statusAt}=require('./subscription-lifecycle.cjs');
const hash=value=>createHash('sha256').update(value).digest('hex');
const paymentKey=(businessId,lane,id)=>hash(JSON.stringify([businessId,lane,id]));
const operationKey=(key,operation)=>hash(JSON.stringify(['refund',key,operation]));
function connectRefundKey(businessId,id,operation){
  return operationKey(paymentKey(businessId,'connect',id),operation);
}
function check(ok){if(!ok)throw Error('Rejected simulation');}
const valid=id=>typeof id==='string'&&/^[A-Za-z0-9_-]{1,128}$/.test(id);

// Internal evidence from the verified header, never from a payload field.
const signedAt=Symbol('signedAt');
function verify(raw,header,secret,now){
  check(Buffer.isBuffer(raw)&&raw.length<=65536&&typeof header==='string'&&header.length<=2048);
  const parts=header.split(',');
  const timestamps=parts.filter(x=>x.startsWith('t='));
  check(timestamps.length===1&&/^t=[0-9]{10}$/.test(timestamps[0]));
  const t=timestamps[0].slice(2);
  check(Math.abs(now-Number(t)*1000)<=300000);
  const expected=createHmac('sha256',secret).update(t+'.').update(raw).digest();
  check(parts.some(x=>/^v1=[a-f0-9]{64}$/.test(x)&&timingSafeEqual(expected,Buffer.from(x.slice(3),'hex'))));
  // Authenticate the original bytes first. Never normalise a malformed delivery.
  const event=JSON.parse(new TextDecoder('utf-8',{fatal:true,ignoreBOM:true}).decode(raw));
  check(event?.livemode===false&&typeof event.type==='string'&&valid(event.id)&&valid(event.data?.object?.id));
  const object=event.data.object;
  // Retries can be signed long after the original event. The delivery window
  // applies to the signature, while reported transitions must predate or
  // coincide with the event snapshot.
  if(Object.hasOwn(event,'created')){
    check(Number.isSafeInteger(event.created)&&event.created>0&&event.created<=Number(t));
  }
  if(event.type==='invoice.paid'||event.type==='invoice.payment_failed'){
    // Without an event timestamp, transitions still cannot follow delivery.
    Object.defineProperty(event,signedAt,{value:Number(t)});
    const latest=event.created??event[signedAt];
    const times=object.status_transitions;
    for(const value of [times?.finalized_at,times?.marked_uncollectible_at,times?.paid_at]){
      if(value!=null)check(Number.isSafeInteger(value)&&value>0&&value<=latest);
    }
    if(Object.hasOwn(object,'created')){
      check(Number.isSafeInteger(object.created)&&object.created>0&&object.created<=latest);
    }
  }
  check(!Object.hasOwn(object,'livemode')||object.livemode===false);
  return event;
}

// Shared by the local simulator and Firestore emulator after signature verification.
const subscriptionId=id=>typeof id==='string'&&/^sub_[A-Za-z0-9_]{1,96}$/.test(id);
function checkPremiumInvoice(obj,status,amountMinor){
  check(status==='paid'||status==='failed');
  // Fixtures can use the older invoice.subscription or the newer invoice
  // parent. Never let a conflicting legacy field override the parent.
  let subscription=obj.subscription;
  if(Object.hasOwn(obj,'subscription'))check(subscriptionId(subscription));
  if(Object.hasOwn(obj,'parent')){
    const parent=obj.parent;
    check(parent?.type==='subscription_details'&&parent.quote_details==null);
    const id=parent.subscription_details?.subscription;
    check(subscriptionId(id)&&(subscription===undefined||subscription===id));
    subscription=id;
  }
  // Premium is collected by the platform. Only ordinary provider-collected
  // invoices can establish subscription revenue in this simulation.
  check(!Object.hasOwn(obj,'object')||obj.object==='invoice');
  check(!Object.hasOwn(obj,'issuer')||(obj.issuer?.type==='self'&&obj.issuer.account==null));
  check(obj.on_behalf_of==null&&obj.transfer_data==null&&obj.application_fee_amount==null);
  check(!Object.hasOwn(obj,'paid_out_of_band')||obj.paid_out_of_band===false);
  check(!Object.hasOwn(obj,'status')||obj.status===(status==='paid'?'paid':'open'));
  check(!Object.hasOwn(obj,'amount_remaining')||obj.amount_remaining===(status==='paid'?0:amountMinor));
  check(obj.amount_due===amountMinor);
  // This fixture models automatic renewal of one exact Premium invoice.
  if(Object.hasOwn(obj,'collection_method'))check(obj.collection_method==='charge_automatically');
  if(amountMinor===0){
    // An explicitly bound free trial is evidence of zero collection only.
    check(status==='paid'&&obj.billing_reason==='subscription_create'&&obj.total===0&&
      obj.status==='paid'&&obj.amount_remaining===0&&obj.attempted===false&&
      obj.attempt_count===0&&obj.collection_method==='charge_automatically');
  }else{
    // Legacy fixtures omit the reason. A supplied reason must describe the
    // recurring Premium cycle, even when another invoice has the same amount.
    if(Object.hasOwn(obj,'billing_reason'))check(obj.billing_reason==='subscription_cycle');
    if(Object.hasOwn(obj,'attempted'))check(obj.attempted===true);
    if(Object.hasOwn(obj,'attempt_count'))check(Number.isSafeInteger(obj.attempt_count)&&obj.attempt_count>0);
  }
  // A matching amount due can include balance adjustments. Only an exact
  // collection belongs in this fixture. Credits require separate reconciliation.
  if(Object.hasOwn(obj,'total'))check(obj.total===amountMinor);
  for(const field of ['amount_overpaid','starting_balance','ending_balance',
      'pre_payment_credit_notes_amount','post_payment_credit_notes_amount']){
    if(Object.hasOwn(obj,field))check(obj[field]===0);
  }
  // Older fixtures omit transition details. If supplied, they must agree
  // with an open retry or a completed collection before consuming the event.
  const timestamp=value=>Number.isSafeInteger(value)&&value>0;
  if(Object.hasOwn(obj,'created'))check(timestamp(obj.created));
  const earliest=obj.created??0;
  if(obj.next_payment_attempt!=null)check(status==='failed'&&timestamp(obj.next_payment_attempt)&&
    obj.next_payment_attempt>=earliest);
  if(Object.hasOwn(obj,'status_transitions')){
    const times=obj.status_transitions;
    check(times&&typeof times==='object'&&!Array.isArray(times));
    check(times.voided_at==null&&timestamp(times.finalized_at)&&times.finalized_at>=earliest);
    if(status==='paid')check(timestamp(times.paid_at)&&times.paid_at>=times.finalized_at);
    else check(times.paid_at==null);
    // A written-off invoice can subsequently be paid, but is no longer open.
    if(times.marked_uncollectible_at!=null){
      const marked=times.marked_uncollectible_at;
      check(status==='paid'&&timestamp(marked)&&times.finalized_at<=marked&&marked<=times.paid_at);
    }
    if(obj.next_payment_attempt!=null)check(obj.next_payment_attempt>=times.finalized_at);
  }
  if(status==='paid')check(obj.paid===true&&obj.amount_paid===amountMinor);
  // Partial invoice receipts need separate reconciliation outside this fixture.
  else check(obj.paid===false&&(!Object.hasOwn(obj,'amount_paid')||obj.amount_paid===0));
  return subscription;
}

// Delayed failures remain part of the history. An unnumbered event
// cannot erase the highest known attempt for this invoice.
function mergeInvoiceAttempt(previous=0,invoice){
  check(Number.isSafeInteger(previous)&&previous>=0);
  const count=invoice.attempt_count;
  if(count===undefined)return previous;
  if(invoice.paid)check(count>=previous);
  return Math.max(previous,count);
}

function mergeInvoiceTimes(prior,event){
  const obj=event.data.object;
  // Sparse retries may omit immutable invoice dates. Never erase earlier
  // evidence or accept a different chronology after reopening the journal.
  const created=obj.created??prior?.created;
  const finalized=obj.status_transitions?.finalized_at??prior?.finalized;
  if(prior?.created!==undefined)check(created===prior.created);
  if(prior?.finalized!==undefined)check(finalized===prior.finalized);
  if(created!==undefined&&finalized!==undefined)check(created<=finalized);
  // A failure already proves the invoice existed, even if that delivery
  // omitted the immutable dates. Earlier events can arrive on a later retry.
  let firstEvent=prior?.firstEvent;
  if(firstEvent!==undefined)check(Number.isSafeInteger(firstEvent)&&firstEvent>0);
  // Even an undated invoice event existed by its signed delivery time.
  const bound=event.created??event[signedAt];
  if(bound!==undefined)firstEvent=Math.min(firstEvent??bound,bound);
  // A late delivery can arrive after a scheduled retry. Retain the earliest
  // schedule as a chronology bound, independently of the current retry plan.
  let firstRetry=prior?.firstRetry;
  if(firstRetry!==undefined)check(Number.isSafeInteger(firstRetry)&&firstRetry>0);
  const next=obj.next_payment_attempt;
  if(next!=null)firstRetry=Math.min(firstRetry??next,next);
  const earliest=finalized??created;
  if(earliest!==undefined){
    if(firstEvent!==undefined)check(earliest<=firstEvent);
    if(firstRetry!==undefined)check(earliest<=firstRetry);
  }
  if(earliest===undefined&&firstEvent===undefined&&firstRetry===undefined)return null;
  return {...(created!==undefined?{created}:{}),...(finalized!==undefined?{finalized}:{}),
    ...(firstEvent!==undefined?{firstEvent}:{}),...(firstRetry!==undefined?{firstRetry}:{})};
}

// The fixture is server-owned. Never construct it from a client request.
function simulation(options){
  return engine(options,emptyState());
}
function emptyState(){
  return {jobs:new Map(),seen:new Map(),refundIds:new Set(),audit:[],trial:null};
}
function engine({businessId,owner,account,customer,billingSecret,connectSecret,clock=Date.now},state){
  const plan=sandboxCheckout(businessId);
  check(valid(owner)&&valid(account)&&account.startsWith('acct_')&&valid(customer)&&customer.startsWith('cus_'));
  check([billingSecret,connectSecret].every(s=>Buffer.isBuffer(s)&&s.length>=32)&&!billingSecret.equals(connectSecret));
  const {jobs,seen,refundIds,audit}=state;
  let trial=state.trial;
  function authorise(actor,permission){
    check(actor?.businessId===businessId&&valid(actor.uid)&&actor.active===true);
    check(actor.uid===owner||(permission!=='billing'&&actor.role==='EMPLOYEE'&&
      Array.isArray(actor.grants)&&actor.grants.includes(permission)));
  }
  function record(lane,id,status,source,details={}){
    audit.push(Object.freeze({businessId,lane,id,status,source,...details,at:clock()}));
  }
  function billing(actor,action){
    authorise(actor,'billing');
    check(['subscribe','cancel','payment_method_update','invoice_history'].includes(action));
    if(action==='subscribe'){
      if(!trial){
        state.trial=trial=startTrial(null,businessId,clock());
        record('billing',customer,'trial',actor.uid);
      }
      // Checkout uses whole seconds. Never reissue a trial that has already ended there.
      const now=clock();
      check(!trial.cancelAtEnd&&statusAt(trial,now)==='trial'&&Math.floor(trial.endsAt/1000)*1000>now);
      return {simulation:true,endpoint:'/v1/checkout/sessions',mode:'subscription',customer,
        idempotencyKey:hash('billing:'+businessId+':'+customer),
        price_data:{currency:'gbp',unit_amount:plan.amountMinor,recurring:{interval:plan.interval}},
        subscription_data:{trial_end:Math.floor(trial.endsAt/1000)}};
    }
    check(trial);
    if(action==='cancel'&&!trial.cancelAtEnd){
      // The portal remains available after expiry. A no-op is not a cancellation.
      const next=cancel(trial,clock());
      if(next.cancelAtEnd){
        state.trial=trial=next;
        record('billing',customer,'cancel_at_period_end',actor.uid);
      }
    }
    // Keep the update and confirmation on the provider's hosted pages.
    // Only a verified invoice event can establish payment after this flow.
    const request={simulation:true,endpoint:'/v1/billing_portal/sessions',customer,action};
    if(action==='payment_method_update')request.flow_data={
      type:'payment_method_update',after_completion:{type:'hosted_confirmation'}
    };
    return request;
  }
  // Trusted invoice or order snapshot. A retry must retain the original amount and identity.
  // A cleared inbox does not resolve conflicting provider IDs. Derive the
  // hold from the durable audit so older fixture files retain this protection.
  function intentMismatch(id){
    const job=jobs.get('connect:'+id);
    return claimedElsewhere(job,job?.paidCharge)||audit.some(entry=>entry.lane==='connect'&&entry.id===id&&entry.status==='intent_mismatch');
  }
  function prepare(actor,snapshot){
    const {id,kind,amountMinor}=snapshot;
    const lane=kind==='invoice'?'billing':'connect';
    authorise(actor,lane==='billing'?'billing':'PAYMENTS_CREATE');
    check(snapshot.businessId===businessId&&valid(id)&&Number.isSafeInteger(amountMinor)&&amountMinor>0);
    if(lane==='billing')check(trial&&!trial.cancelAtEnd&&amountMinor===plan.amountMinor);
    else check(state.access?.connected!==false&&['deposit','appointment','shop','tip'].includes(kind));
    const bound=lane==='billing'&&Object.hasOwn(snapshot,'subscription');
    if(bound)check(subscriptionId(snapshot.subscription));
    const key=lane+':'+id;
    const old=jobs.get(key);
    if(old){
      check(old.kind===kind&&old.amountMinor===amountMinor);
      if(bound)check(old.subscription===snapshot.subscription);
      // A signed delivery can outlive the response that supplied the intent ID.
      // Resolve the binding before issuing any further checkout instructions.
      check(!old.inbox?.length&&(lane!=='connect'||!intentMismatch(id)));
      if(old.basketDigest||old.visit)check(['pending','failed'].includes(old.status));
      return old.request;
    }
    const request=Object.freeze({simulation:true,currency:'gbp',amountMinor,
      idempotencyKey:paymentKey(businessId,lane,id),
      ...(lane==='billing'?{customer}:{stripeAccount:account,mode:'payment',endpoint:'/v1/checkout/sessions'})});
    jobs.set(key,{kind,amountMinor,request,status:'pending',
      ...(bound?{subscription:snapshot.subscription}:{})});
    record(lane,id,'pending',actor.uid);
    return request;
  }
  // Trusted practice appointment terms, in GBP pennies. Do not accept a browser balance.
  function appointmentState(visit){
    const {id,totalMinor,depositMinor}=visit;
    check(visit.businessId===businessId&&valid(id)&&visit.synthetic===true);
    check(['confirmed','cancelled'].includes(visit.status));
    check(Number.isSafeInteger(totalMinor)&&totalMinor>0&&totalMinor<=99999999);
    check(Number.isSafeInteger(depositMinor)&&depositMinor>=0&&depositMinor<=totalMinor);
    const source=hash(businessId+':appointment:'+id);
    const parts={};
    for(const part of ['deposit','balance','tip']){
      const reference=hash(JSON.stringify([source,part]));
      const job=jobs.get('connect:'+reference);
      if(job)check(job.visit?.source===source&&job.visit.totalMinor===totalMinor&&job.visit.depositMinor===depositMinor);
      const paid=['paid','partially_refunded','refunded'].includes(job?.status);
      parts[part]={reference,status:intentMismatch(reference)?'intent_mismatch':job?.inbox?.length?'awaiting_binding':job?.status??'absent',requestedMinor:job?.amountMinor??0,
        paidMinor:paid?job.amountMinor:0,refundedMinor:job?.refunded??0,pendingRefundMinor:job?.pendingRefund?.amount??0};
    }
    const {deposit,balance,tip}=parts;
    const servicePaidMinor=deposit.paidMinor+balance.paidMinor;
    const serviceRefundMinor=deposit.refundedMinor+balance.refundedMinor;
    const cancelled=visit.status==='cancelled';
    const needsBindingReview=Object.values(parts).some(part=>['awaiting_binding','intent_mismatch'].includes(part.status));
    const review=needsBindingReview||cancelled||serviceRefundMinor>0||deposit.pendingRefundMinor>0||balance.pendingRefundMinor>0||tip.pendingRefundMinor>0;
    return {simulation:true,source,parts,totalMinor,servicePaidMinor,serviceRefundMinor,
      outstandingMinor:cancelled?0:totalMinor-servicePaidMinor,
      serviceNetMinor:servicePaidMinor-serviceRefundMinor,tipNetMinor:tip.paidMinor-tip.refundedMinor,
      reviewRequired:review};
  }
  // Use the request key only to pair events internally. Return no provider identifiers.
  function trackRefund(attempts,entry,kind){
    const {requestKey,status,at,amountMinor}=entry;
    if(status==='refund_requested'){
      attempts.set(requestKey,{...(kind?{kind}:{}),requestedAt:at,resolvedAt:null,amountMinor,status:'pending'});
      return false;
    }
    const success=status==='partially_refunded'||status==='refunded';
    if(!success&&status!=='refund_failed'&&status!=='refund_canceled')return false;
    const attempt=attempts.get(requestKey);
    check(attempt?.status==='pending'&&attempt.amountMinor===amountMinor&&attempt.kind===kind);
    attempt.resolvedAt=at;
    attempt.status=success?'succeeded':status.slice('refund_'.length);
    return success;
  }
  function reconcileAppointment(actor,visit){
    authorise(actor,'PAYMENTS_READ');
    const result=appointmentState(visit);
    const references=new Map(Object.entries(result.parts).map(([kind,p])=>[p.reference,kind]));
    // Missing or stale signed statements must never contribute a partial settlement.
    const posted=[];
    for(const [kind,part] of Object.entries(result.parts)){
      if(['intent_mismatch','awaiting_binding'].includes(part.status))posted.push([kind,null]);
      else if(part.paidMinor>0)posted.push([kind,settlement(jobs.get('connect:'+part.reference))]);
    }
    result.unreconciledParts=posted.filter(([,statement])=>!statement).map(([kind])=>kind);
    const total=field=>result.unreconciledParts.length?null:
      posted.reduce((sum,[,statement])=>sum+statement[field],0);
    result.appointmentFeeMinor=total('fee');
    result.appointmentNetSettlementMinor=total('net');
    const attempts=new Map();
    result.transactions=[];
    for(const entry of audit){
      if(entry.lane!=='connect'||!references.has(entry.id))continue;
      const kind=references.get(entry.id);
      const refund=trackRefund(attempts,entry,kind);
      if(entry.status!=='paid'&&!refund)continue;
      const amountMinor=refund?-entry.amountMinor:result.parts[kind].paidMinor;
      result.transactions.push({kind,amountMinor,at:entry.at});
    }
    result.refundAttempts=[...attempts.values()];
    // Each part can have an independent refund in progress. A successful
    // tip refund cannot clear a failed service refund (or vice versa).
    const latest=new Map(result.refundAttempts.map(({kind,status})=>[kind,status]));
    result.refundReviewParts=Object.keys(result.parts).filter(kind=>
      latest.has(kind)&&latest.get(kind)!=='succeeded');
    if(result.refundReviewParts.length)result.reviewRequired=true;
    return result;
  }
  function prepareAppointment(actor,visit,part,tipMinor){
    authorise(actor,'PAYMENTS_CREATE');
    check(['deposit','balance','tip'].includes(part)&&visit.status==='confirmed');
    const report=appointmentState(visit);
    check(!report.reviewRequired);
    const {deposit,balance}=report.parts;
    const {source,totalMinor,outstandingMinor}=report;
    const {depositMinor}=visit;
    const {reference,status}=report.parts[part];
    check(['absent','pending','failed'].includes(status));
    let amountMinor;
    if(part==='tip'){
      check(outstandingMinor===0&&Number.isSafeInteger(tipMinor)&&tipMinor>0&&tipMinor<=99999999);
      amountMinor=tipMinor;
    }else{
      check(tipMinor===undefined);
      if(part==='deposit'){
        check(balance.status==='absent'&&depositMinor>0);
        amountMinor=depositMinor;
      }else{
        // An unresolved deposit may still succeed. Retry it instead of opening another charge.
        check(['absent','paid'].includes(deposit.status)&&outstandingMinor>0);
        amountMinor=outstandingMinor;
      }
    }
    const request=prepare(actor,{businessId,id:reference,kind:part==='balance'?'appointment':part,amountMinor});
    jobs.get('connect:'+reference).visit={source,totalMinor,depositMinor};
    return {reference,request};
  }
  // Trusted practiceOrders document snapshots only. Use the manual report's scoped source ID.
  function shopSource(order){
    check(order?.businessId===businessId&&typeof order.id==='string'&&/^[a-f0-9]{64}$/.test(order.id));
    check(['pending','fulfilled','cancelled'].includes(order.status));
    check(Number.isSafeInteger(order.total)&&order.total>0&&Array.isArray(order.lines)&&
      order.lines.length>0&&order.lines.length<=20);
    let sum=0;
    const products=new Set();
    for(const line of order.lines){
      check(valid(line.id)&&!products.has(line.id)&&Number.isSafeInteger(line.quantity)&&
        line.quantity>0&&line.quantity<=99&&Number.isSafeInteger(line.price)&&line.price>0);
      products.add(line.id);
      sum+=line.price*line.quantity;
    }
    check(sum===order.total);
    return hash(businessId+':order:'+order.id);
  }
  // Return quantities are indexed by line. Preserve order, excluding display labels.
  const basketDigest=order=>hash(JSON.stringify(order.lines.map(({id,quantity,price})=>[id,quantity,price])));
  function prepareShop(actor,order){
    authorise(actor,'PAYMENTS_CREATE');
    const id=shopSource(order);
    check(order.status==='pending');
    const digest=basketDigest(order);
    const previous=jobs.get('connect:'+id);
    check(!previous||previous.basketDigest===digest);
    const request=prepare(actor,{businessId,id,kind:'shop',amountMinor:order.total});
    if(!previous)jobs.get('connect:'+id).basketDigest=digest;
    return request;
  }
  function settlement(job){
    const value=job?.settlement;
    if(!value||value.refunded!==(job.refunded??0)||job.pendingRefund)return null;
    return value;
  }
  function reconcileShop(actor,order){
    authorise(actor,'PAYMENTS_READ');
    const source=shopSource(order);
    const job=jobs.get('connect:'+source);
    check(!job||job.kind==='shop');
    // Legacy amount-only fixtures have no line evidence. Keep amount exceptions visible.
    if(job?.basketDigest&&job.amountMinor===order.total)check(job.basketDigest===basketDigest(order));
    const paid=job&&['paid','refunded','partially_refunded'].includes(job.status)?job.amountMinor:0;
    const refunded=job?.refunded??0;
    const review=job&&job.amountMinor!==order.total?'amount_mismatch':
      intentMismatch(source)?'intent_mismatch':
      job?.pendingRefund?'refund_pending':
      order.status==='cancelled'&&paid>refunded?'cancelled_with_funds':
      job?.inbox?.length?'awaiting_binding':
      order.status==='fulfilled'&&!paid?'fulfilled_without_payment':job?.status??'unmatched';
    const posted=['amount_mismatch','intent_mismatch'].includes(review)?null:settlement(job);
    const attempts=new Map(),refundHistory=[];
    for(const entry of audit){
      if(entry.lane!=='connect'||entry.id!==source)continue;
      if(trackRefund(attempts,entry))refundHistory.push({at:entry.at,amountMinor:entry.amountMinor});
    }
    return {simulation:true,source,review,refundHistory,refundAttempts:[...attempts.values()],
      orderMinor:order.total,paidMinor:paid,
      feeMinor:posted?.fee??null,netSettlementMinor:posted?.net??null,
      refundedMinor:refunded,netBeforeFeesMinor:paid-refunded};
  }
  function claimedElsewhere(job,charge){
    if(!charge)return false;
    for(const other of jobs.values()){
      if(other===job)continue;
      if(other.paidCharge===charge||other.inbox?.some(item=>item.paidCharge===charge))return true;
    }
    return false;
  }
  function bind(actor,id,intent){
    authorise(actor,'PAYMENTS_CREATE');
    const job=jobs.get('connect:'+id);
    check(job&&valid(intent)&&intent.startsWith('pi_'));
    if(job.intent){check(job.intent===intent);return;}
    check(![...jobs.values()].some(j=>j.intent===intent));
    job.intent=intent;
    record('connect',id,'bound',intent);
    // Only the authorised binding can select which early notifications apply.
    for(const item of job.inbox??[]){
      // Matching intent IDs cannot resolve contradictory successful charges.
      // Old ledgers can already contain overlapping inboxes.
      if(item.intent!==intent||claimedElsewhere(job,item.paidCharge)||(item.paidCharge&&job.paidCharge&&item.paidCharge!==job.paidCharge)){
        record('connect',id,'intent_mismatch',item.eventId);
      }else if(job.status==='paid'||job.status===item.status){
        // A later signed description can supply a previously omitted charge.
        if(item.paidCharge)job.paidCharge=item.paidCharge;
        record('connect',id,'superseded',item.eventId);
      }else{
        if(item.paidCharge)job.paidCharge=item.paidCharge;
        job.status=item.status;
        record('connect',id,item.status,item.eventId);
      }
    }
    delete job.inbox;
  }
  const chargeId=id=>valid(id)&&/^ch_.+/.test(id);
  function checkPostedCharge(obj,job){
    // Older fixtures omit the charge. Supplied IDs must match the paid attempt.
    if(Object.hasOwn(obj,'charge'))check(chargeId(obj.charge)&&obj.charge===job.paidCharge);
  }
  function customerReference(value){
    if(value===null)return null;
    if(typeof value!=='string')check(value?.object==='customer');
    const id=typeof value==='string'?value:value.id;
    check(valid(id)&&/^cus_.+/.test(id));
    return id;
  }
  function checkLatestCharge(intent,paid){
    const charge=intent.latest_charge;
    if(charge==null)return;
    if(typeof charge==='string'){check(chargeId(charge));return charge;}
    // An expanded charge is additional evidence about the same direct charge.
    // Validate before queueing an early notification or consuming its event ID.
    check(charge.object==='charge'&&chargeId(charge.id)&&charge.livemode===false);
    check(charge.payment_intent===intent.id&&charge.currency===intent.currency&&charge.amount===intent.amount);
    // Only compare explicit Connect evidence. Sparse snapshots can omit
    // either field and the platform subscription customer is unrelated.
    if(Object.hasOwn(intent,'customer')&&Object.hasOwn(charge,'customer')){
      check(customerReference(intent.customer)===customerReference(charge.customer));
    }
    check(charge.application_fee==null&&(charge.application_fee_amount==null||charge.application_fee_amount===0));
    check(charge.transfer==null&&charge.transfer_data==null&&charge.on_behalf_of==null);
    check(charge.status===(paid?'succeeded':'failed')&&charge.paid===paid);
    check(charge.amount_captured===intent.amount_received);
    // A payment snapshot cannot establish the outcome of a separate refund
    // or dispute. Never expose the full amount as refundable on that basis.
    check(!Object.hasOwn(charge,'amount_refunded')||charge.amount_refunded===0);
    for(const field of ['refunded','disputed']){
      if(Object.hasOwn(charge,field))check(charge[field]===false);
    }
    check(charge.dispute==null);
    // A pending refund may be listed before the cumulative refunded amount changes.
    // Never infer an available balance from a partial list or post a refund from it.
    if(Object.hasOwn(charge,'refunds')){
      const list=charge.refunds;
      check(list?.object==='list'&&Array.isArray(list.data)&&list.data.length===0&&
        list.has_more===false&&(!Object.hasOwn(list,'total_count')||list.total_count===0));
    }
    if(paid)check(charge.captured===true&&charge.failure_code==null&&charge.failure_message==null);
    return charge.id;
  }
  function receive(lane,raw,header){
    check(['billing','connect'].includes(lane));
    const billing=lane==='billing';
    const e=verify(raw,header,billing?billingSecret:connectSecret,clock());
    const obj=e.data.object;
    check(billing?e.account===undefined&&obj.customer===customer:e.account===account);
    const key=lane+':'+e.id,digest=hash(raw);
    if(seen.has(key)){check(seen.get(key)===digest);return 'duplicate';}
    // Internal test snapshot only. An outstanding payment or refund can still
    // settle during disconnection, so block outgoing requests, not evidence.
    if(!billing&&e.type==='fixture.connect_access'){
      const {connected,revision}=obj;
      check(obj.id===account&&obj.businessId===businessId&&typeof connected==='boolean');
      check(Number.isSafeInteger(revision)&&revision>(state.access?.revision??0));
      state.access={connected,revision};
      const status=connected?'connected':'disconnected';
      seen.set(key,digest);
      record(lane,account,status,e.id,{revision});
      return status;
    }
    const refund=e.type==='refund.updated';
    const id=billing?obj.id:obj.metadata?.reference;
    check(valid(id)&&obj.currency==='gbp');
    const job=jobs.get(lane+':'+id);
    check(job);
    // Internal cumulative test statement only. This is not a Stripe webhook type.
    if(!billing&&['fixture.shop_statement','fixture.appointment_statement'].includes(e.type)){
      const eligible=e.type==='fixture.shop_statement'?job.kind==='shop':
        job.visit&&['deposit','appointment','tip'].includes(job.kind);
      check(eligible&&['paid','partially_refunded','refunded'].includes(job.status));
      check(!job.pendingRefund&&job.intent===obj.payment_intent&&obj.id.startsWith('txn_'));
      checkPostedCharge(obj,job);
      check(obj.amount===job.amountMinor&&obj.refunded===(job.refunded??0));
      check(Number.isSafeInteger(obj.fee)&&obj.fee>=0&&obj.fee<=obj.amount);
      check(obj.net===obj.amount-obj.refunded-obj.fee&&!settlement(job));
      const ids=state.statementIds??=new Set();
      check(!ids.has(obj.id));
      ids.add(obj.id);
      job.settlement={refunded:obj.refunded,fee:obj.fee,net:obj.net};
      seen.set(key,digest);
      record(lane,id,'statement_matched',e.id,{statement:obj.id,feeMinor:obj.fee,netSettlementMinor:obj.net});
      return 'matched';
    }
    if(refund&&!billing){
      check(!Object.hasOwn(obj,'object')||obj.object==='refund');
      check(obj.transfer_reversal==null&&obj.source_transfer_reversal==null);
      const pending=job.pendingRefund;
      check(pending&&obj.payment_intent===job.intent&&obj.amount===pending.amount);
      checkPostedCharge(obj,job);
      check(obj.metadata.operation===pending.metadata.operation);
      check(obj.id.startsWith('re_')&&!refundIds.has(obj.id));
      check(['succeeded','failed','canceled'].includes(obj.status));
      const success=obj.status==='succeeded';
      check(obj.pending_reason==null&&obj.next_action==null);
      if(success)check(obj.failure_reason==null&&obj.failure_balance_transaction==null);
      if(success){
        job.refunded=(job.refunded??0)+pending.amount;
        job.status=job.refunded===job.amountMinor?'refunded':'partially_refunded';
      }
      const outcome=success?job.status:'refund_'+obj.status;
      refundIds.add(obj.id);
      job.pendingRefund=null;
      seen.set(key,digest);
      record(lane,id,outcome,e.id,{amountMinor:pending.amount,refundId:obj.id,requestKey:pending.idempotencyKey});
      return outcome;
    }
    const transitions=billing?{'invoice.paid':'paid','invoice.payment_failed':'failed'}:
      {'payment_intent.succeeded':'paid','payment_intent.payment_failed':'failed'};
    check(Object.hasOwn(transitions,e.type));
    const status=transitions[e.type];
    let paidCharge,subscription,invoiceTimes,highestAttempt;
    if(billing){
      subscription=checkPremiumInvoice(obj,status,job.amountMinor);
      if(job.subscription!==undefined)check(subscription===job.subscription);
      invoiceTimes=mergeInvoiceTimes(job.invoiceTimes,e);
      highestAttempt=mergeInvoiceAttempt(job.highestAttempt,obj);
    }else{
      // Direct charges belong to the connected shop. Provider processing fees
      // are reconciled separately and never represent a Boustio commission.
      check(!Object.hasOwn(obj,'object')||obj.object==='payment_intent');
      check(obj.application_fee_amount==null||obj.application_fee_amount===0);
      check(obj.transfer_data==null&&obj.on_behalf_of==null);
      check(obj.id.startsWith('pi_')&&obj.amount===job.amountMinor);
      // Neither supported outcome can still require capture or be cancelled.
      check(obj.canceled_at==null&&obj.cancellation_reason==null&&obj.next_action==null);
      check(!Object.hasOwn(obj,'amount_capturable')||obj.amount_capturable===0);
      if(status==='paid')check(obj.status==='succeeded'&&obj.amount_received===job.amountMinor&&
        obj.last_payment_error==null);
      else check(obj.status==='requires_payment_method'&&obj.amount_received===0);
      const latest=checkLatestCharge(obj,status==='paid');
      if(status==='paid'){
        // Reserve the successful charge even before its intent is bound.
        check(!claimedElsewhere(job,latest));
        paidCharge=latest;
      }
      if(!job.intent){
        // Verify at receipt time. Persist only the decision inputs alongside the digest.
        const inbox=job.inbox??=[];
        check(inbox.length<32);
        inbox.push({eventId:e.id,intent:obj.id,status,paidCharge});
        seen.set(key,digest);
        record(lane,id,'awaiting_binding',e.id);
        return 'queued';
      }
      check(job.intent===obj.id);
      if(status==='failed'&&job.status!=='pending'){
        seen.set(key,digest);
        record(lane,id,'superseded',e.id);
        return 'superseded';
      }
    }
    // A renewal can fail repeatedly. Record each distinct signed delivery without
    // counting retries as revenue or reopening an invoice that has already been paid.
    check(job.status==='pending'||(job.status==='failed'&&(billing||status==='paid')));
    // Keep legacy fixtures usable until a validated delivery identifies the subscription.
    if(invoiceTimes)job.invoiceTimes=invoiceTimes;
    if(highestAttempt)job.highestAttempt=highestAttempt;
    if(subscription!==undefined)job.subscription=subscription;
    if(paidCharge)job.paidCharge=paidCharge;
    job.status=status;
    seen.set(key,digest);
    const details={};
    if(billing&&Object.hasOwn(obj,'attempt_count'))details.attemptCount=obj.attempt_count;
    if(billing&&obj.next_payment_attempt!=null)details.nextAttemptUnix=obj.next_payment_attempt;
    record(lane,id,status,e.id,details);
    return status;
  }
  // Explicit operations have stable identities even if the caller loses the response.
  function refund(actor,id,operation,amountMinor){
    authorise(actor,'PAYMENTS_REFUND');
    check(state.access?.connected!==false);
    const job=jobs.get('connect:'+id);
    // A later successful payment does not resolve conflicting provider identities.
    check(valid(id)&&job?.intent&&!intentMismatch(id));
    const full=operation===undefined&&amountMinor===undefined;
    if(full)amountMinor=job.amountMinor;
    else check(valid(operation)&&Number.isSafeInteger(amountMinor)&&amountMinor>0);
    const requests=job.refunds??=new Map();
    const prior=requests.get(operation);
    if(prior){
      check(prior.amount===amountMinor);
      return prior;
    }
    check(['paid','partially_refunded'].includes(job.status)&&!job.pendingRefund);
    check(amountMinor<=job.amountMinor-(job.refunded??0));
    const idempotencyKey=full?hash('refund:'+job.request.idempotencyKey):
      operationKey(job.request.idempotencyKey,operation);
    const request=Object.freeze({simulation:true,stripeAccount:account,payment_intent:job.intent,amount:amountMinor,
      metadata:Object.freeze(full?{reference:id}:{reference:id,operation}),idempotencyKey});
    requests.set(operation,request);
    job.pendingRefund=request;
    record('connect',id,'refund_requested',actor.uid,{amountMinor,requestKey:idempotencyKey});
    return request;
  }
  function report(actor,lane){
    check(['billing','connect'].includes(lane));
    authorise(actor,lane==='billing'?'billing':'PAYMENTS_READ');
    const history=audit.filter(entry=>entry.lane===lane);
    // Derive recovery from the existing journal so reopened ledgers need no migration.
    // A recovered invoice is already part of paid revenue.
    const exceptions=[];
    const disputed=new Set(),refundIssues=new Map();
    if(lane==='connect')for(const {id,status} of history){
      if(status==='intent_mismatch')disputed.add(id);
      // Only a new attempt supersedes a failed or cancelled refund.
      // Reconnection, a statement or a replay leaves the issue visible.
      if(status==='refund_failed'||status==='refund_canceled')refundIssues.set(id,status);
      if(status==='refund_requested'||status==='partially_refunded'||status==='refunded')refundIssues.delete(id);
    }
    // Delivery order is unreliable. Only show a reported retry time when
    // the highest numbered attempt agrees across all its deliveries.
    const failures=new Map(),retryEvidence=[];
    if(lane==='billing')for(const entry of history){
      if(entry.status!=='failed')continue;
      const {id,attemptCount=null,nextAttemptUnix=null}=entry;
      const prior=failures.get(id);
      if(attemptCount===null){
        // Unnumbered evidence cannot be ordered relative to any other failure.
        failures.set(id,{id,attemptCount:null,nextAttemptUnix:null});
      }else if(!prior||(prior.attemptCount!==null&&attemptCount>prior.attemptCount)){
        failures.set(id,{id,attemptCount,nextAttemptUnix});
      }else if(attemptCount===prior.attemptCount&&nextAttemptUnix!==prior.nextAttemptUnix){
        prior.nextAttemptUnix=null;
      }
    }
    const collections={pendingInvoices:0,failedInvoices:0,failedMinor:0,
      recoveredInvoices:0,recoveredMinor:0,paidInvoices:0};
    const shop={paidOrders:0,missingStatements:0,feeMinor:0,netSettlementMinor:0};
    const combined={charges:0,unresolved:0,feeMinor:null,netSettlementMinor:null};
    // Older files can contain a queued claim against a charge already
    // settled elsewhere. Index those claims once for the whole report.
    const queuedCharges=new Set();
    if(lane==='connect')for(const job of jobs.values()){
      for(const item of job.inbox??[])if(item.paidCharge)queuedCharges.add(item.paidCharge);
    }
    const sources=new Set(),settledCharges=new Set(),heldGroups=new Set();
    const appointments={paidVisits:0,paidParts:0,serviceNetMinor:0,tipNetMinor:0,
      missingStatements:0,feeMinor:0,netSettlementMinor:0};
    let paidMinor=0,refundedMinor=0,pendingRefundMinor=0,awaitingBinding=0,refundableMinor=0;
    for(const [key,job] of jobs)if(key.startsWith(lane+':')){
      const paid=['paid','partially_refunded','refunded'].includes(job.status);
      if(paid)paidMinor+=job.amountMinor;
      if(lane==='billing'){
        if(paid){
          collections.paidInvoices++;
          if(failures.has(key.slice('billing:'.length))){
            collections.recoveredInvoices++;
            collections.recoveredMinor+=job.amountMinor;
          }
        }else if(job.status==='failed'){
          retryEvidence.push(failures.get(key.slice('billing:'.length)));
          collections.failedInvoices++;
          collections.failedMinor+=job.amountMinor;
        }else collections.pendingInvoices++;
        continue;
      }
      // Keep signed statements in history, but withhold settlement totals during identity review.
      // Old ledgers may attribute one paid charge to two jobs. Neither
      // gross nor net can be inferred reliably by picking a winner.
      if(paid&&job.paidCharge){
        if(settledCharges.has(job.paidCharge))throw Error('Duplicate settled charge requires review');
        settledCharges.add(job.paidCharge);
      }
      const reference=key.slice('connect:'.length);
      const conflicting=disputed.has(reference)||queuedCharges.has(job.paidCharge);
      const linked=job.kind==='shop'||job.visit;
      const posted=paid&&linked&&!conflicting?settlement(job):null;
      if(paid)combined.charges++;
      // Count each held reference once, including early evidence before binding.
      const group=job.kind==='shop'?shop:appointments;
      if(conflicting||job.inbox?.length||(paid&&!posted)){
        combined.unresolved++;
        heldGroups.add(group);
      }
      // Return a single actionable reason per charge. Recompute on each read
      // so a recovered binding, refund or statement clears only its own issue.
      const reason=conflicting?'intent_mismatch':
        job.inbox?.length?'awaiting_binding':
        job.pendingRefund?'refund_pending':
        paid&&!linked?'missing_visit':
        paid&&!posted?
          (job.settlement?'stale_statement':'missing_statement'):refundIssues.get(reference);
      if(reason)exceptions.push({reference,kind:job.kind,reason});
      if(paid&&linked){
        if(job.visit){
          sources.add(job.visit.source);
          appointments.paidParts++;
          const field=job.kind==='tip'?'tipNetMinor':'serviceNetMinor';
          appointments[field]+=job.amountMinor-(job.refunded??0);
          check(Number.isSafeInteger(appointments[field]));
        }else shop.paidOrders++;
        if(posted){
          group.feeMinor+=posted.fee;
          group.netSettlementMinor+=posted.net;
          check(Number.isSafeInteger(group.feeMinor)&&Number.isSafeInteger(group.netSettlementMinor));
        }else group.missingStatements++;
      }
      if(paid&&!conflicting)
        refundableMinor+=job.amountMinor-(job.refunded??0)-(job.pendingRefund?.amount??0);
      refundedMinor+=job.refunded??0;
      pendingRefundMinor+=job.pendingRefund?.amount??0;
      awaitingBinding+=job.inbox?.length??0;
    }
    check([paidMinor,refundedMinor,pendingRefundMinor,collections.failedMinor,collections.recoveredMinor].every(Number.isSafeInteger));
    appointments.paidVisits=sources.size;
    // An unbound delivery can hold a subtotal even without a paid charge.
    // Keep the missing statement count limited to known paid items.
    for(const group of heldGroups)group.feeMinor=group.netSettlementMinor=null;
    if(!combined.unresolved){
      combined.feeMinor=shop.feeMinor+appointments.feeMinor;
      combined.netSettlementMinor=shop.netSettlementMinor+appointments.netSettlementMinor;
      check(Number.isSafeInteger(combined.feeMinor)&&Number.isSafeInteger(combined.netSettlementMinor));
    }
    // An access hold changes what can be requested, never settled money.
    const disconnectedRefundMinor=state.access?.connected===false?refundableMinor:0;
    refundableMinor-=disconnectedRefundMinor;
    return {history,paidMinor,refundedMinor,...(lane==='connect'?{
      access:{...(state.access??{revision:0,connected:true})},shop,appointments,settlement:combined,awaitingBinding,pendingRefundMinor,refundableMinor,disconnectedRefundMinor,exceptions}:{collections,retryEvidence}),netBeforeFeesMinor:paidMinor-refundedMinor};
  }
  return {billing,prepare,prepareAppointment,reconcileAppointment,prepareShop,reconcileShop,bind,receive,refund,report};
}
// One private SQLite file per synthetic tenant. Only initialise a new file explicitly.
// The MAC authenticates the tenant and state before deserialisation. No event bodies,
// webhook signing secrets or storage keys are part of the persisted state.
function persistentSimulation(options,file,storageKey,{create=false}={}){
  const {DatabaseSync}=require('node:sqlite');
  const {serialize,deserialize}=require('node:v8');
  const fs=require('node:fs');
  const config={...options};
  engine(config,emptyState());
  check(Buffer.isBuffer(storageKey)&&storageKey.length===32&&
    !storageKey.equals(config.billingSecret)&&!storageKey.equals(config.connectSecret));
  const key=Buffer.from(storageKey);
  const scope=JSON.stringify(['boustio-fixture-v1',config.businessId,config.owner,config.account,config.customer]);
  const sign=bytes=>createHmac('sha256',key).update(scope).update(bytes).digest();
  check(typeof file==='string'&&require('node:path').isAbsolute(file));
  if(create)fs.closeSync(fs.openSync(file,'wx',0o600));
  const stat=fs.lstatSync(file);
  check(stat.isFile()&&(stat.mode&0o077)===0);
  const db=new DatabaseSync(file);
  function read(){
    const row=db.prepare('SELECT payload, mac FROM fixture WHERE id=1').get();
    check(row&&row.mac.length===32&&timingSafeEqual(sign(row.payload),row.mac));
    return deserialize(Buffer.from(row.payload));
  }
  try{
    db.exec('PRAGMA busy_timeout=3000; PRAGMA synchronous=FULL;');
    if(create){
      db.exec('CREATE TABLE fixture(id INTEGER PRIMARY KEY CHECK(id=1),payload BLOB NOT NULL,mac BLOB NOT NULL) STRICT');
      const payload=serialize(emptyState());
      db.prepare('INSERT INTO fixture VALUES(1,?,?)').run(payload,sign(payload));
    }
    read();
  }catch(error){db.close();throw error;}
  function run(method,args){
    // Reconciliation projects a verified snapshot and never needs a writer reservation.
    const readOnly=method==='report'||method==='reconcileShop'||method==='reconcileAppointment';
    db.exec(readOnly?'BEGIN':'BEGIN IMMEDIATE');
    try{
      const state=read();
      const result=engine(config,state)[method](...args);
      if(!readOnly){
        const payload=serialize(state);
        check(db.prepare('UPDATE fixture SET payload=?,mac=? WHERE id=1').run(payload,sign(payload)).changes===1);
      }
      db.exec('COMMIT');
      return result;
    }catch(error){
      db.exec('ROLLBACK');
      throw error;
    }
  }
  const api={close(){db.close();key.fill(0);}};
  for(const method of ['billing','prepare','prepareAppointment','reconcileAppointment','prepareShop','reconcileShop','bind','receive','refund','report']){
    api[method]=(...args)=>run(method,args);
  }
  return api;
}
module.exports={connectRefundKey,simulation,persistentSimulation,verifyTestEvent:verify,checkPremiumInvoice,mergeInvoiceTimes,mergeInvoiceAttempt};
