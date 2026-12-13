'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const {randomBytes,createHmac}=require('node:crypto');
const {simulation}=require('../commercial/stripe-simulation.cjs');
const owner={uid:'owner',businessId:'A',active:true};
const staff={uid:'staff',businessId:'A',role:'EMPLOYEE',active:true,grants:['PAYMENTS_CREATE']};
const snapshot={id:'sale',businessId:'A',amountMinor:2499,kind:'shop'};
function fixture(){
  const now=1800000000000;
  const secrets={billing:randomBytes(32),connect:randomBytes(32)};
  const app=simulation({businessId:'A',owner:'owner',account:'acct_A',customer:'cus_A',
    billingSecret:secrets.billing,connectSecret:secrets.connect,clock:()=>now});
  function send(lane,event,offset=0,signer=lane){
    const t=now/1000+offset;
    const raw=Buffer.from(JSON.stringify({livemode:false,...event}));
    const sig=createHmac('sha256',secrets[signer]).update(t+'.').update(raw).digest('hex');
    return app.receive(lane,raw,'t='+t+',v1='+sig);
  }
  return {app,send,now};
}
test('Billing trial, renewal invoices, failure recovery, portal and scheduled cancellation',()=>{
  const {app,send,now}=fixture();
  const plan=app.billing(owner,'subscribe');
  assert.equal(plan.price_data.unit_amount,2499);
  assert.equal(plan.subscription_data.trial_end,now/1000+30*86400);
  assert.deepEqual(app.billing(owner,'subscribe'),plan);
  assert.throws(()=>app.billing(staff,'subscribe'));
  for(const action of ['payment_method_update','invoice_history'])
    assert.equal(app.billing(owner,action).endpoint,'/v1/billing_portal/sessions');
  const invoice={...snapshot,kind:'invoice'};
  assert.throws(()=>app.prepare(owner,{...invoice,amountMinor:1}));
  for(const id of ['month1','month2']){
    app.prepare(owner,{...invoice,id});
    const object={id,customer:'cus_A',amount_due:2499,currency:'gbp',paid:false};
    const failed={id:'failure_'+id,type:'invoice.payment_failed',data:{object}};
    assert.equal(send('billing',failed),'failed');
    const paid={id:'paid_'+id,type:'invoice.paid',data:{object:{...object,paid:true,amount_paid:2499}}};
    assert.throws(()=>send('billing',{...paid,account:'acct_A'}));
    assert.equal(send('billing',paid),'paid');
    assert.equal(send('billing',paid),'duplicate');
    assert.throws(()=>send('billing',{...failed,id:'late'}));
  }
  assert.equal(app.report(owner,'billing').paidMinor,4998);
  assert.equal(app.report(owner,'connect').paidMinor,0);
  app.billing(owner,'cancel');
  assert.throws(()=>app.billing(owner,'subscribe'));
  assert.throws(()=>app.prepare(owner,{...invoice,id:'month3'}));
});
test('Connect direct routing, lost response retry, permissions and separate totals',()=>{
  const {app}=fixture();
  for(const kind of ['deposit','appointment','tip','shop']){
    const order={...snapshot,id:kind,kind};
    const request=app.prepare(staff,order);
    assert.equal(request.stripeAccount,'acct_A');
    assert.equal(request.application_fee_amount,undefined);
    assert.equal(request.transfer_data,undefined);
    assert.deepEqual(app.prepare(staff,order),request);
    assert.throws(()=>app.prepare(staff,{...order,amountMinor:10}));
  }
  assert.throws(()=>app.prepare({...staff,active:false},snapshot));
  assert.throws(()=>app.prepare({...owner,businessId:'B'},snapshot));
  assert.throws(()=>app.prepare(owner,{...snapshot,businessId:'B'}));
  assert.throws(()=>app.report(staff,'connect'));
  assert.throws(()=>app.report(staff,'billing'));
});
test('Verified fixture transitions, isolation, replay rejection and full refund reconciliation',()=>{
  const {app,send}=fixture();
  app.prepare(owner,snapshot);
  app.bind(owner,'sale','pi_A');
  const object={id:'pi_A',amount:2499,amount_received:2499,currency:'gbp',status:'succeeded',metadata:{reference:'sale'}};
  const paid={id:'evt1',type:'payment_intent.succeeded',account:'acct_A',data:{object}};
  assert.throws(()=>send('connect',paid,-301));
  assert.throws(()=>send('connect',paid,0,'billing'));
  for(const patch of [{livemode:true},{account:'acct_B'},{data:{object:{...object,amount:1}}},{data:{object:{...object,id:'pi_B'}}}])
    assert.throws(()=>send('connect',{...paid,...patch}));
  assert.throws(()=>app.refund(owner,'sale'));
  assert.equal(send('connect',paid),'paid');
  assert.equal(send('connect',paid),'duplicate');
  assert.throws(()=>send('connect',{...paid,type:'payment_intent.payment_failed'}));
  assert.throws(()=>send('connect',{...paid,id:'evt2'}));
  assert.throws(()=>app.refund(staff,'sale'));
  const refund=app.refund(owner,'sale');
  assert.deepEqual(app.refund(owner,'sale'),refund);
  assert.equal(refund.stripeAccount,'acct_A');
  const event={...paid,id:'evt3',type:'refund.updated',data:{object:{...object,id:'re_1',payment_intent:'pi_A'}}};
  assert.equal(send('connect',event),'refunded');
  assert.equal(send('connect',event),'duplicate');
  assert.equal(app.report(owner,'connect').netBeforeFeesMinor,0);
  assert.equal(app.report(owner,'connect').refundedMinor,2499);
  assert.equal(app.report(owner,'billing').history.length,0);
});

test('Shop partial refunds reconcile only signed outcomes and reserve the outstanding request',()=>{
  const {app,send}=fixture();
  app.prepare(owner,snapshot);
  app.bind(owner,'sale','pi_sale');
  const payment={id:'pi_sale',metadata:{reference:'sale'},amount:2499,amount_received:2499,currency:'gbp',status:'succeeded'};
  const paid={id:'evt_paid',type:'payment_intent.succeeded',account:'acct_A',data:{object:payment}};
  send('connect',paid);
  const report=()=>app.report(owner,'connect');
  const request=(op,n)=>app.refund(owner,'sale',op,n);
  const event=(id,req,status='succeeded')=>({...paid,id:'evt_'+id,type:'refund.updated',
    data:{object:{id:'re_'+id,amount:req.amount,metadata:req.metadata,payment_intent:'pi_sale',currency:'gbp',status}}});
  for(const n of [0,-1,0.1,2500,'100'])assert.throws(()=>request('first',n));
  assert.throws(()=>app.refund(staff,'sale','first',999));
  const first=request('first',999);
  assert.equal(request('first',999),first);
  assert.throws(()=>request('first',998));
  assert.throws(()=>request('overlap',100));
  assert.equal(report().pendingRefundMinor,999);
  assert.equal(report().refundableMinor,1500);
  assert.equal(report().netBeforeFeesMinor,2499);
  const success=event('first',first);
  for(const patch of [{amount:1},{payment_intent:'pi_other'},{metadata:{reference:'sale',operation:'other'}},{currency:'usd'}])
    assert.throws(()=>send('connect',{...success,data:{object:{...success.data.object,...patch}}}));
  assert.throws(()=>send('connect',{...success,account:'acct_B'}));
  assert.equal(send('connect',success),'partially_refunded');
  assert.equal(send('connect',success),'duplicate');
  assert.equal(request('first',999),first);
  assert.equal(report().netBeforeFeesMinor,1500);
  assert.throws(()=>request('excess',1501));
  assert.throws(()=>app.refund(owner,'sale'));
  const second=request('second',1500);
  assert.notEqual(second.idempotencyKey,first.idempotencyKey);
  assert.throws(()=>send('connect',{...event('first',second),id:'evt_reused'}));
  assert.equal(send('connect',event('second',second,'failed')),'refund_failed');
  assert.equal(report().pendingRefundMinor,0);
  assert.equal(report().refundableMinor,1500);
  assert.equal(request('second',1500),second);
  const canceled=request('cancel',1500);
  const cancellation=event('cancel',canceled,'canceled');
  assert.equal(send('connect',cancellation),'refund_canceled');
  assert.equal(send('connect',cancellation),'duplicate');
  assert.equal(report().refundableMinor,1500);
  assert.equal(report().refundedMinor,999);
  const final=request('third',1500);
  assert.throws(()=>send('connect',event('late',second)));
  assert.equal(send('connect',event('third',final)),'refunded');
  assert.equal(report().paidMinor,2499);
  assert.equal(report().refundedMinor,2499);
  assert.equal(report().netBeforeFeesMinor,0);
  assert.equal(report().history.at(-1).requestKey,final.idempotencyKey);
  assert.throws(()=>request('fourth',1));
  assert.equal(app.report(owner,'billing').history.length,0);
});
