'use strict';
// Firestore emulator only. No transport, client events or entitlement writes.
const {createHash}=require('node:crypto');
const {sandboxCheckout}=require('../commercial/payment-foundation.cjs');
const {verifyTestEvent,checkPremiumInvoice,mergeInvoiceTimes,mergeInvoiceAttempt}=require('../commercial/stripe-simulation.cjs');
const {trialEnd}=require('../commercial/subscription-policy.cjs');
const hash=value=>createHash('sha256').update(value).digest('hex');
function requireValid(condition){
  if(!condition)throw Error('Invalid billing fixture');
}
function scope(db,slug){
  requireValid(process.env.GCLOUD_PROJECT==='demo-boustio-backend'&&
    process.env.FIRESTORE_EMULATOR_HOST==='127.0.0.1:8080'&&
    typeof slug==='string'&&/^test-[a-f0-9]{32}$/.test(slug));
  const business=db.collection('previewBusinesses').doc(slug);
  const privateData=business.collection('privatePreview');
  return {business,plan:privateData.doc('subscription'),ledger:privateData.doc('premiumBilling')};
}
const checkoutKey=(slug,startedAt)=>hash(JSON.stringify(['premium',slug,startedAt]));
const {cancel,statusAt}=require('../commercial/subscription-lifecycle.cjs');

// Private management state is independent of invoice settlement and cannot mark an invoice paid.
async function manage(tx,{ledger,plan},trial,current,uid,action,version){
  const ref=ledger.collection('management').doc('settings');
  const failed=current?.status==='failed';
  const requestRef=failed?ledger.collection('recovery').doc(current.invoice):null;
  const [settings,events,request]=await Promise.all([
    tx.get(ref),tx.get(ledger.collection('audit')),failed?tx.get(requestRef):null
  ]);
  // Sequence zero belongs only to the implicit state before the first
  // management action. Every persisted settings record has an audit entry.
  const control=settings.exists?settings.data():{sequence:0};
  requireValid(Number.isSafeInteger(control.sequence)&&control.sequence>=(settings.exists?1:0));
  // Settings and audit reads can straddle the end of the subscription period.
  const now=Date.now();
  const state=statusAt(trial,now);
  const open=['trial','active'].includes(state);
  const invoiceStatus=current?.status??'unprepared';
  // A later failed attempt may follow a valid review request on the same invoice.
  // Never acknowledge a missing request or silently overwrite an orphaned one.
  if(failed){
    requireValid(request.exists===(control.requestedFor===current.invoice));
    if(request.exists||action==='recover'){
      const saved=request.exists?request.data():{invoiceRevision:current.revision,requestedAt:now,actor:uid};
      requireValid(saved?.actor===uid&&Number.isSafeInteger(saved.requestedAt)&&
        saved.requestedAt>0&&saved.requestedAt<=now&&Number.isSafeInteger(saved.invoiceRevision)&&
        saved.invoiceRevision>0&&saved.invoiceRevision<=current.revision&&
        !Object.hasOwn(saved,'resolvedAt')&&!Object.hasOwn(saved,'resolvedRevision'));
      const matches=events.docs.map(doc=>doc.data()).filter(row=>row.revision===saved.invoiceRevision);
      requireValid(matches.length===1&&matches[0].slug===trial.businessId&&matches[0].invoice===current.invoice&&
        matches[0].status==='failed'&&Number.isSafeInteger(matches[0].at)&&matches[0].at>0&&
        matches[0].at<=saved.requestedAt);
    }
  }
  const stamp=()=>hash(JSON.stringify([trial.businessId,trial.endsAt,trial.cancelAtEnd,state,
    current?.revision??-1,control.sequence]));
  if(action!=='overview'){
    if(control.sequence===Number.MAX_SAFE_INTEGER||version!==stamp())return {conflict:true};
    if(!open)return null;
    if(action==='cancel'&&trial.cancelAtEnd===false){
      trial=cancel(trial,now);
      tx.update(plan,{cancelAtEnd:true});
    }else if(action==='resume'&&trial.cancelAtEnd===true){
      trial={...trial,cancelAtEnd:false};
      tx.update(plan,{cancelAtEnd:false});
    }else if(action==='recover'&&failed&&!trial.cancelAtEnd&&control.requestedFor!==current.invoice){
      control.requestedFor=current.invoice;
      // Internal review request only. A signed event is still required for settlement.
      tx.create(requestRef,{
        requestedAt:now,actor:uid,invoiceRevision:current.revision
      });
    }else return null;
    control.sequence++;
    tx.set(ref,control);
    tx.create(ref.collection('changes').doc(String(control.sequence)),{action,actor:uid,at:now});
  }
  const history=events.docs.map(doc=>doc.data()).filter(row=>row.invoice&&
    ['pending','failed','paid'].includes(row.status)).map(row=>({
      reference:hash(trial.businessId+':'+row.invoice).slice(0,12),
      cycle:row.cycle??1,periodStart:row.periodStart??current.trialEndsAt,
      ...(Number.isSafeInteger(row.attemptCount)?{attemptCount:row.attemptCount}:{}),
      at:row.at,status:row.status,amountMinor:row.amountMinor??current.amountMinor,revision:row.revision??1
    })).sort((a,b)=>b.revision-a.revision);
  // Newest revision wins. A failed attempt and its recovery share one invoice.
  const latest=new Map();
  for(const row of history){
    if(!latest.has(row.cycle))latest.set(row.cycle,{...row});
    const summary=latest.get(row.cycle);
    // Revision orders deliveries, not collection attempts. Keep the original
    // delivery history intact and omit ambiguous counts as in the simulator.
    if(summary.status!=='failed'||row.status!=='failed')continue;
    if(row.reference!==summary.reference||!(row.attemptCount>0)){
      delete summary.attemptCount;
    }else if(summary.attemptCount!==undefined){
      summary.attemptCount=Math.max(summary.attemptCount,row.attemptCount);
    }
  }
  const invoices=[...latest.values()];
  const {amountMinor,currency}=sandboxCheckout(trial.businessId);
  return {synthetic:true,liveBillingEnabled:false,slug:trial.businessId,amountMinor,currency,
    invoices,state,endsAt:trial.endsAt,cancelAtEnd:trial.cancelAtEnd,invoiceStatus,history,version:stamp(),
    recoveryRequested:failed&&control.requestedFor===current.invoice};
}
function summary(record){
  const {slug,status,trialEndsAt,amountMinor,currency,revision}=record;
  return {synthetic:true,liveBillingEnabled:false,slug,status,trialEndsAt,amountMinor,currency,revision};
}

// Called by the authenticated emulator route. Never accepts a price or provider ID.
async function ownerState(db,uid,slug,action,version){
  const {business,plan,ledger}=scope(db,slug);
  if('test-'+hash(uid).slice(0,32)!==slug)return null;
  return db.runTransaction(async tx=>{
    const [profile,subscription,saved]=await tx.getAll(business,plan,ledger);
    const p=profile.data(),trial=subscription.data(),current=saved.data();
    if(p?.syntheticOwner!==uid||p.business?.slug!==slug||p.business.acceptingBookings!==false||
       trial?.businessId!==slug)return null;
    if(current){
      requireValid(current.slug===slug&&current.owner===uid&&current.synthetic===true);
    }
    if(['overview','cancel','resume','recover'].includes(action))
      return manage(tx,{ledger,plan},trial,current,uid,action,version);
    if(current){
      return summary(current);
    }
    if(action==='read')return {synthetic:true,liveBillingEnabled:false,slug,status:'unprepared'};
    const now=Date.now();
    if(action!=='prepare'||trial.status!=='trial'||trial.cancelAtEnd!==false||
       trial.startedAt>now||trial.endsAt<=now||trialEnd(trial.startedAt)!==trial.endsAt)return null;
    const {amountMinor,currency,interval}=sandboxCheckout(slug);
    const record={synthetic:true,slug,owner:uid,status:'prepared',revision:0,
      amountMinor,currency,interval,trialEndsAt:trial.endsAt,createdAt:now,
      idempotencyKey:checkoutKey(slug,trial.startedAt)};
    tx.create(ledger,record);
    tx.create(ledger.collection('audit').doc('prepared'),{at:now,actor:uid,status:'prepared'});
    return summary(record);
  });
}

// Trusted fixture runner only. Reserve immutable provider IDs before consuming events.
async function bindFixture(db,slug,{customer,subscription,invoice,trialInvoice}){
  const {ledger,plan}=scope(db,slug);
  const ids=[customer,subscription,invoice];
  if(trialInvoice!==undefined){
    requireValid(trialInvoice!==invoice);
    ids.push(trialInvoice);
  }
  requireValid(ids.every((id,i)=>typeof id==='string'&&id.startsWith(['cus_','sub_','in_','in_'][i])&&
    /^[A-Za-z0-9_]{5,100}$/.test(id)));
  const refs=ids.map(id=>db.collection('syntheticBillingBindings').doc(id));
  return db.runTransaction(async tx=>{
    const [saved,...bindings]=await tx.getAll(ledger,...refs);
    const state=saved.data();
    requireValid(state?.synthetic===true&&state.slug===slug);
    if(state.status!=='prepared'){
      // Renewals replace the current invoice and request key. Only the first
      // binding and the original trial can identify the checkout being retried.
      const [bound,subscriptionPlan]=await tx.getAll(ledger.collection('audit').doc('bound'),plan);
      const trial=subscriptionPlan.data();
      requireValid(state.customer===customer&&state.subscription===subscription&&
        bound.data()?.invoice===invoice&&bound.data()?.trialInvoice===trialInvoice&&bindings.every(doc=>doc.data()?.slug===slug)&&
        trial?.businessId===slug&&trialEnd(trial.startedAt)===state.trialEndsAt);
      const original=checkoutKey(slug,trial.startedAt);
      if((state.cycle??1)===1)requireValid(state.invoice===invoice&&state.idempotencyKey===original);
      return original;
    }
    requireValid(bindings.every(doc=>!doc.exists));
    for(const ref of refs)tx.create(ref,{slug});
    tx.update(ledger,{customer,subscription,invoice,status:'pending',revision:1});
    tx.create(ledger.collection('audit').doc('bound'),{status:'pending',at:Date.now(),invoice,...(trialInvoice===undefined?{}:{trialInvoice})});
    return state.idempotencyKey;
  });
}

// UTC calendar arithmetic always starts at the original anchor to avoid February drift.
function boundary(anchor,months){
  requireValid(Number.isSafeInteger(anchor)&&Number.isSafeInteger(months)&&months>=0);
  const date=new Date(anchor);
  const day=date.getUTCDate();
  date.setUTCMonth(date.getUTCMonth()+months+1,0);
  date.setUTCDate(Math.min(day,date.getUTCDate()));
  requireValid(Number.isSafeInteger(date.getTime()));
  return date.getTime();
}

// Only the original invoice can lack a cycle number. Preserve safe integer
// audit ordering and reject damaged state before staging any writes.
function currentCycle(state){
  const cycle=Object.hasOwn(state,'cycle')?state.cycle:1;
  requireValid(Number.isSafeInteger(cycle)&&cycle>=1&&cycle<Number.MAX_SAFE_INTEGER&&
    Number.isSafeInteger(state.revision)&&state.revision>=1&&state.revision<Number.MAX_SAFE_INTEGER);
  // Legacy first invoices use the trial deadline directly. Later cycles
  // must agree with the original UTC anchor, including short months.
  if(cycle>1||Object.hasOwn(state,'periodStart')){
    requireValid(state.periodStart===boundary(state.trialEndsAt,cycle-1));
  }
  return cycle;
}

// Internal test-clock tick. No provider call and no automatic grant of access.
// Advance at most one paid cycle. Overdue periods wait for a signed settlement.
async function advanceFixture(db,slug,now){
  requireValid(Number.isSafeInteger(now)&&now>=0);
  const {ledger,plan}=scope(db,slug);
  return db.runTransaction(async tx=>{
    const [saved,subscription]=await tx.getAll(ledger,plan);
    const state=saved.data(),access=subscription.data();
    requireValid(state?.synthetic===true&&state.slug===slug&&access?.businessId===slug);
    if(access.cancelAtEnd!==false||!['trial','active'].includes(access.status))return 'stopped';
    if(state.status!=='paid')return 'unsettled';
    const cycle=currentCycle(state)+1;
    const periodStart=boundary(state.trialEndsAt,cycle-1);
    if(now<periodStart)return 'early';
    const idempotencyKey=hash(JSON.stringify(['renewal',slug,state.subscription,periodStart]));
    const invoice='in_'+idempotencyKey;
    const binding=db.collection('syntheticBillingBindings').doc(invoice);
    const revision=state.revision+1;
    const next={invoice,cycle,periodStart,status:'pending',revision,amountMinor:state.amountMinor};
    tx.create(binding,{slug});
    tx.create(ledger.collection('audit').doc('cycle_'+cycle),{...next,at:Date.now()});
    tx.update(ledger,{...next,idempotencyKey,invoiceTimes:null,highestAttempt:0});
    return 'created';
  });
}

// This is deliberately not an HTTP handler. Test fixtures supply a random signing key.
async function receiveFixture(db,slug,raw,signature,secret){
  const {ledger}=scope(db,slug);
  requireValid(Buffer.isBuffer(secret)&&secret.length>=32);
  const now=Date.now();
  const event=verifyTestEvent(raw,signature,secret,now);
  const invoice=event.data.object;
  const paid=event.type==='invoice.paid';
  requireValid((paid||event.type==='invoice.payment_failed')&&event.account===undefined&&
    /^evt_[A-Za-z0-9_]+$/.test(event.id)&&invoice.object==='invoice');
  const counted=Object.hasOwn(invoice,'attempt_count');
  const free=invoice.amount_due===0;
  const subscription=checkPremiumInvoice(invoice,paid?'paid':'failed',free?0:sandboxCheckout(slug).amountMinor);
  const receipt=db.collection('syntheticBillingEvents').doc(event.id);
  const digest=hash(raw);
  return db.runTransaction(async tx=>{
    const [saved,prior]=await tx.getAll(ledger,receipt);
    const state=saved.data();
    requireValid(state?.synthetic===true&&state.slug===slug&&
      state.customer===invoice.customer&&subscription!==undefined&&state.subscription===subscription&&
      invoice.currency===state.currency.toLowerCase()&&state.amountMinor===sandboxCheckout(slug).amountMinor);
    requireValid(invoice.amount_paid===(paid&&!free?state.amountMinor:0)&&invoice.paid===paid);
    if(free){
      const [bound,binding]=await tx.getAll(ledger.collection('audit').doc('bound'),
        db.collection('syntheticBillingBindings').doc(invoice.id));
      requireValid(bound.data()?.trialInvoice===invoice.id&&binding.data()?.slug===slug&&invoice.id!==state.invoice);
      const result={status:'trial_invoice',amountMinor:0,synthetic:true,liveBillingEnabled:false};
      if(prior.exists)requireValid(prior.data().digest===digest&&prior.data().slug===slug);
      else tx.create(receipt,{...result,slug,digest,invoice:invoice.id,at:now});
      return {...result,duplicate:prior.exists};
    }
    if(prior.exists){
      requireValid(prior.data().digest===digest&&prior.data().slug===slug);
      return {duplicate:true,...summary(state)};
    }
    requireValid(state.invoice===invoice.id);
    // Multiple signed collection attempts can belong to one still-unpaid invoice.
    // Only a paid transition may resolve its open recovery request.
    requireValid(state.status==='pending'||state.status==='failed');
    const invoiceTimes=mergeInvoiceTimes(state.invoiceTimes,event);
    const highestAttempt=mergeInvoiceAttempt(state.highestAttempt,invoice);
    const status=paid?'paid':'failed',revision=state.revision+1;
    const transition={slug,status,revision,invoice:state.invoice,at:now,event:event.id,
      ...(counted?{attemptCount:invoice.attempt_count}:{}),
      cycle:currentCycle(state),periodStart:state.periodStart??state.trialEndsAt,amountMinor:state.amountMinor};
    if(paid&&state.status==='failed'){
      const review=ledger.collection('recovery').doc(state.invoice);
      const pending=await tx.get(review);
      if(pending.exists){
        // A transaction retry can see a request created after event delivery.
        // Keep the original arrival time on the event and date resolution here.
        const request=pending.data(),resolvedAt=Date.now();
        requireValid(request.actor===state.owner&&Number.isSafeInteger(request.invoiceRevision)&&
          request.invoiceRevision>0&&request.invoiceRevision<=state.revision&&
          Number.isSafeInteger(request.requestedAt)&&request.requestedAt>0&&
          resolvedAt>=request.requestedAt&&resolvedAt>=now&&
          !Object.hasOwn(request,'resolvedAt')&&!Object.hasOwn(request,'resolvedRevision'));
        tx.update(review,{resolvedAt,resolvedRevision:revision});
      }
    }
    tx.create(receipt,{...transition,digest});
    tx.create(ledger.collection('audit').doc(event.id),transition);
    tx.update(ledger,{status,revision,invoiceTimes,highestAttempt});
    return {duplicate:false,...summary({...state,status,revision})};
  });
}
module.exports={ownerState,bindFixture,receiveFixture,advanceFixture,boundary};
