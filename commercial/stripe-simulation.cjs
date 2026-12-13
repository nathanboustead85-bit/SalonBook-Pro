'use strict';
// Local contract fixtures only. No transport, credentials, entitlement writes or real funds.
const {createHash,createHmac,timingSafeEqual}=require('node:crypto');
const {sandboxCheckout}=require('./payment-foundation.cjs');
const {startTrial,cancel}=require('./subscription-lifecycle.cjs');
const hash=value=>createHash('sha256').update(value).digest('hex');
function check(ok){if(!ok)throw Error('Rejected simulation');}
const valid=id=>typeof id==='string'&&/^[A-Za-z0-9_-]{1,128}$/.test(id);

function verify(raw,header,secret,now){
  check(Buffer.isBuffer(raw)&&raw.length<=65536&&typeof header==='string'&&header.length<=2048);
  const parts=header.split(',');
  const timestamps=parts.filter(x=>x.startsWith('t='));
  check(timestamps.length===1&&/^t=[0-9]{10}$/.test(timestamps[0]));
  const t=timestamps[0].slice(2);
  check(Math.abs(now-Number(t)*1000)<=300000);
  const expected=createHmac('sha256',secret).update(t+'.').update(raw).digest();
  check(parts.some(x=>/^v1=[a-f0-9]{64}$/.test(x)&&timingSafeEqual(expected,Buffer.from(x.slice(3),'hex'))));
  const event=JSON.parse(raw.toString('utf8'));
  check(event.livemode===false&&valid(event.id)&&valid(event.data?.object?.id));
  return event;
}

// The fixture is server-owned. Never construct it from a client request.
function simulation({businessId,owner,account,customer,billingSecret,connectSecret,clock=Date.now}){
  const plan=sandboxCheckout(businessId);
  check(valid(owner)&&valid(account)&&account.startsWith('acct_')&&valid(customer)&&customer.startsWith('cus_'));
  check([billingSecret,connectSecret].every(s=>Buffer.isBuffer(s)&&s.length>=32)&&!billingSecret.equals(connectSecret));
  const jobs=new Map(),seen=new Map(),refundIds=new Set(),audit=[];
  let trial=null;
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
        trial=startTrial(null,businessId,clock());
        record('billing',customer,'trial',actor.uid);
      }
      check(!trial.cancelAtEnd);
      return {simulation:true,endpoint:'/v1/checkout/sessions',mode:'subscription',customer,
        idempotencyKey:hash('billing:'+businessId+':'+customer),
        price_data:{currency:'gbp',unit_amount:plan.amountMinor,recurring:{interval:plan.interval}},
        subscription_data:{trial_end:Math.floor(trial.endsAt/1000)}};
    }
    check(trial);
    if(action==='cancel'&&!trial.cancelAtEnd){
      trial=cancel(trial,clock());
      record('billing',customer,'cancel_at_period_end',actor.uid);
    }
    return {simulation:true,endpoint:'/v1/billing_portal/sessions',customer,action};
  }
  // Trusted invoice or order snapshot. A retry must retain the original amount and identity.
  function prepare(actor,snapshot){
    const {id,kind,amountMinor}=snapshot;
    const lane=kind==='invoice'?'billing':'connect';
    authorise(actor,lane==='billing'?'billing':'PAYMENTS_CREATE');
    check(snapshot.businessId===businessId&&valid(id)&&Number.isSafeInteger(amountMinor)&&amountMinor>0);
    if(lane==='billing')check(trial&&!trial.cancelAtEnd&&amountMinor===plan.amountMinor);
    else check(['deposit','appointment','shop','tip'].includes(kind));
    const key=lane+':'+id;
    const old=jobs.get(key);
    if(old){
      check(old.kind===kind&&old.amountMinor===amountMinor);
      return old.request;
    }
    const request=Object.freeze({simulation:true,currency:'gbp',amountMinor,
      idempotencyKey:hash(JSON.stringify([businessId,lane,id])),
      ...(lane==='billing'?{customer}:{stripeAccount:account,mode:'payment',endpoint:'/v1/checkout/sessions'})});
    jobs.set(key,{kind,amountMinor,request,status:'pending'});
    record(lane,id,'pending',actor.uid);
    return request;
  }
  function bind(actor,id,intent){
    authorise(actor,'PAYMENTS_CREATE');
    const job=jobs.get('connect:'+id);
    check(job&&valid(intent)&&intent.startsWith('pi_'));
    if(job.intent){check(job.intent===intent);return;}
    check(![...jobs.values()].some(j=>j.intent===intent));
    job.intent=intent;
    record('connect',id,'bound',intent);
  }
  function receive(lane,raw,header){
    check(['billing','connect'].includes(lane));
    const billing=lane==='billing';
    const e=verify(raw,header,billing?billingSecret:connectSecret,clock());
    const obj=e.data.object;
    check(billing?e.account===undefined&&obj.customer===customer:e.account===account);
    const key=lane+':'+e.id,digest=hash(raw);
    if(seen.has(key)){check(seen.get(key)===digest);return 'duplicate';}
    const refund=e.type==='refund.updated';
    const id=billing?obj.id:obj.metadata?.reference;
    check(valid(id)&&obj.currency==='gbp');
    const job=jobs.get(lane+':'+id);
    check(job);
    if(refund&&!billing){
      const pending=job.pendingRefund;
      check(pending&&obj.payment_intent===job.intent&&obj.amount===pending.amount);
      check(obj.metadata.operation===pending.metadata.operation);
      check(obj.id.startsWith('re_')&&!refundIds.has(obj.id));
      check(['succeeded','failed','canceled'].includes(obj.status));
      const success=obj.status==='succeeded';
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
    if(billing){
      check(obj.amount_due===job.amountMinor);
      if(status==='paid')check(obj.paid===true&&obj.amount_paid===job.amountMinor);
      else check(obj.paid===false);
    }else{
      check(job.intent&&job.intent===obj.id&&obj.amount===job.amountMinor);
      if(status==='paid')check(obj.status==='succeeded'&&obj.amount_received===job.amountMinor);
    }
    check(job.status==='pending'||(job.status==='failed'&&status==='paid'));
    job.status=status;
    seen.set(key,digest);
    record(lane,id,status,e.id);
    return status;
  }
  // Explicit operations have stable identities even if the caller loses the response.
  function refund(actor,id,operation,amountMinor){
    authorise(actor,'PAYMENTS_REFUND');
    const job=jobs.get('connect:'+id);
    check(valid(id)&&job?.intent);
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
      hash(JSON.stringify(['refund',job.request.idempotencyKey,operation]));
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
    let paidMinor=0,refundedMinor=0,pendingRefundMinor=0;
    for(const [key,job] of jobs)if(key.startsWith(lane+':')){
      if(['paid','partially_refunded','refunded'].includes(job.status))paidMinor+=job.amountMinor;
      refundedMinor+=job.refunded??0;
      pendingRefundMinor+=job.pendingRefund?.amount??0;
    }
    return {history,paidMinor,refundedMinor,...(lane==='connect'?{pendingRefundMinor,refundableMinor:paidMinor-refundedMinor-pendingRefundMinor}:{}),netBeforeFeesMinor:paidMinor-refundedMinor};
  }
  return {billing,prepare,bind,receive,refund,report};
}
module.exports={simulation,verifyTestEvent:verify};
