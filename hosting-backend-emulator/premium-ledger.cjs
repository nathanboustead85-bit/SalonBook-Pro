'use strict';
// Firestore emulator only. No transport, client events or entitlement writes.
const {createHash}=require('node:crypto');
const {sandboxCheckout}=require('../commercial/payment-foundation.cjs');
const {verifyTestEvent}=require('../commercial/stripe-simulation.cjs');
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
function summary(record){
  const {slug,status,trialEndsAt,amountMinor,currency,revision}=record;
  return {synthetic:true,liveBillingEnabled:false,slug,status,trialEndsAt,amountMinor,currency,revision};
}

// Called by the authenticated emulator route. Never accepts a price or provider ID.
async function ownerState(db,uid,slug,action){
  const {business,plan,ledger}=scope(db,slug);
  if('test-'+hash(uid).slice(0,32)!==slug)return null;
  return db.runTransaction(async tx=>{
    const [profile,subscription,saved]=await tx.getAll(business,plan,ledger);
    const p=profile.data(),trial=subscription.data(),current=saved.data();
    if(p?.syntheticOwner!==uid||p.business?.slug!==slug||p.business.acceptingBookings!==false||
       trial?.businessId!==slug)return null;
    if(current){
      requireValid(current.slug===slug&&current.owner===uid&&current.synthetic===true);
      return summary(current);
    }
    if(action==='read')return {synthetic:true,liveBillingEnabled:false,slug,status:'unprepared'};
    const now=Date.now();
    if(action!=='prepare'||trial.status!=='trial'||trial.cancelAtEnd!==false||
       trial.startedAt>now||trial.endsAt<=now||trialEnd(trial.startedAt)!==trial.endsAt)return null;
    const {amountMinor,currency,interval}=sandboxCheckout(slug);
    const record={synthetic:true,slug,owner:uid,status:'prepared',revision:0,
      amountMinor,currency,interval,trialEndsAt:trial.endsAt,createdAt:now,
      idempotencyKey:hash(JSON.stringify(['premium',slug,trial.startedAt]))};
    tx.create(ledger,record);
    tx.create(ledger.collection('audit').doc('prepared'),{at:now,actor:uid,status:'prepared'});
    return summary(record);
  });
}

// Trusted fixture runner only. Reserve immutable provider IDs before consuming events.
async function bindFixture(db,slug,{customer,subscription,invoice}){
  const {ledger}=scope(db,slug);
  const ids=[customer,subscription,invoice];
  requireValid(ids.every((id,i)=>typeof id==='string'&&id.startsWith(['cus_','sub_','in_'][i])&&
    /^[A-Za-z0-9_]{5,100}$/.test(id)));
  const refs=ids.map(id=>db.collection('syntheticBillingBindings').doc(id));
  return db.runTransaction(async tx=>{
    const [saved,...bindings]=await tx.getAll(ledger,...refs);
    const state=saved.data();
    requireValid(state?.synthetic===true&&state.slug===slug);
    if(state.status!=='prepared'){
      requireValid(state.customer===customer&&state.subscription===subscription&&state.invoice===invoice&&
        bindings.every(doc=>doc.data()?.slug===slug));
      return state.idempotencyKey;
    }
    requireValid(bindings.every(doc=>!doc.exists));
    for(const ref of refs)tx.create(ref,{slug});
    tx.update(ledger,{customer,subscription,invoice,status:'pending',revision:1});
    tx.create(ledger.collection('audit').doc('bound'),{status:'pending',at:Date.now(),invoice});
    return state.idempotencyKey;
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
  const receipt=db.collection('syntheticBillingEvents').doc(event.id);
  const digest=hash(raw);
  return db.runTransaction(async tx=>{
    const [saved,prior]=await tx.getAll(ledger,receipt);
    const state=saved.data();
    requireValid(state?.synthetic===true&&state.slug===slug&&state.invoice===invoice.id&&
      state.customer===invoice.customer&&state.subscription===invoice.subscription&&
      invoice.currency===state.currency.toLowerCase()&&invoice.amount_due===state.amountMinor&&
      invoice.amount_paid===(paid?state.amountMinor:0)&&invoice.paid===paid);
    if(prior.exists){
      requireValid(prior.data().digest===digest&&prior.data().slug===slug);
      return {duplicate:true,...summary(state)};
    }
    requireValid(state.status==='pending'||(state.status==='failed'&&paid));
    const status=paid?'paid':'failed',revision=state.revision+1;
    const transition={slug,status,revision,invoice:state.invoice,at:now,event:event.id};
    tx.create(receipt,{...transition,digest});
    tx.create(ledger.collection('audit').doc(event.id),transition);
    tx.update(ledger,{status,revision});
    return {duplicate:false,...summary({...state,status,revision})};
  });
}
module.exports={ownerState,bindFixture,receiveFixture};
