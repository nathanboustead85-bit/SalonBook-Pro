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

const {persistentSimulation}=require('../commercial/stripe-simulation.cjs');
const fs=require('node:fs');
const path=require('node:path');
function diskFixture(t){
  const dir=fs.mkdtempSync(path.join(require('node:os').tmpdir(),'boustio-fixture-'));
  const file=path.join(dir,'simulation.db');
  const storage=randomBytes(32);
  const config={businessId:'A',account:'acct_A',customer:'cus_A',owner:'owner',
    connectSecret:randomBytes(32),billingSecret:randomBytes(32),clock:()=>1800000000000};
  const handles=new Set();
  t.after(()=>{
    for(const handle of handles)handle.close();
    fs.rmSync(dir,{recursive:true,force:true});
  });
  function open(create=false){
    const app=persistentSimulation(config,file,storage,{create});
    handles.add(app);
    return app;
  }
  function connectEnvelope(event){
    const raw=Buffer.from(JSON.stringify({livemode:false,account:'acct_A',...event}));
    const mac=createHmac('sha256',config.connectSecret).update('1800000000.').update(raw).digest('hex');
    return {raw,header:'t=1800000000,v1='+mac};
  }
  function deliver(app,event){
    const {raw,header}=connectEnvelope(event);
    return app.receive('connect',raw,header);
  }
  function close(handle){
    assert.ok(handles.has(handle));
    handle.close();
    handles.delete(handle);
  }
  return {file,storage,config,open,deliver,close,connectEnvelope};
}

test('Restart recovers signed events, a pending partial refund and separate Billing state',t=>{
  const {file,storage,config,open,deliver}=diskFixture(t);
  const app=open(true);
  const plan=app.billing(owner,'subscribe');
  const original=app.prepare(owner,snapshot);
  app.bind(owner,'sale','pi_sale');
  const paid={id:'evt_sale',type:'payment_intent.succeeded',data:{object:{id:'pi_sale',currency:'gbp',
    amount:2499,amount_received:2499,status:'succeeded',metadata:{reference:'sale'}}}};
  assert.equal(deliver(app,paid),'paid');
  // A separate process exits immediately after reserving a refund, without closing the DB.
  const input=Buffer.from(JSON.stringify([file,storage.toString('hex'),
    config.billingSecret.toString('hex'),config.connectSecret.toString('hex')]));
  const child=require('node:child_process').spawnSync(process.execPath,['-e',`
    const {persistentSimulation}=require('./commercial/stripe-simulation.cjs');
    const input=Buffer.alloc(Number(process.argv[1]));
    for(let n=0;n<input.length;){
      const count=require('node:fs').readSync(0,input,n,input.length-n,null);
      if(!count)throw Error('Incomplete fixture');
      n+=count;
    }
    const [file,key,b,c]=JSON.parse(input.toString());
    const app=persistentSimulation({businessId:'A',owner:'owner',customer:'cus_A',account:'acct_A',
      billingSecret:Buffer.from(b,'hex'),connectSecret:Buffer.from(c,'hex')},file,Buffer.from(key,'hex'));
    const req=app.refund({uid:'owner',businessId:'A',active:true},'sale','part',500);
    require('node:fs').writeSync(1,req.idempotencyKey);
    process.exit(0);
  `,String(input.length)],{cwd:path.resolve(__dirname,'..'),input,timeout:5000});
  assert.equal(child.status,0,child.stderr.toString());
  const next=open();
  assert.deepEqual(next.billing(owner,'subscribe'),plan);
  assert.deepEqual(next.prepare(owner,snapshot),original);
  assert.equal(deliver(next,paid),'duplicate');
  assert.throws(()=>deliver(next,{...paid,type:'payment_intent.payment_failed'}));
  assert.throws(()=>next.refund(owner,'sale','part',501));
  assert.throws(()=>app.refund(owner,'sale','other',500));
  const refund=next.refund(owner,'sale','part',500);
  assert.equal(refund.idempotencyKey,child.stdout.toString());
  assert.equal(app.report(owner,'connect').pendingRefundMinor,500);
  const event={id:'evt_refund',type:'refund.updated',data:{object:{id:'re_part',currency:'gbp',
    payment_intent:'pi_sale',amount:500,status:'succeeded',metadata:refund.metadata}}};
  assert.equal(deliver(next,event),'partially_refunded');
  const recovered=open();
  assert.equal(deliver(recovered,event),'duplicate');
  assert.equal(recovered.report(owner,'connect').netBeforeFeesMinor,1999);
  assert.equal(recovered.report(owner,'billing').paidMinor,0);
  assert.equal(recovered.report(owner,'billing').collections.failedMinor,0);
  assert.equal(recovered.report(owner,'connect').history.filter(x=>x.status==='refund_requested').length,1);
});

test('Persistent simulation refuses missing, replaced, cross-account and corrupt state',t=>{
  const {file,storage,config,open}=diskFixture(t);
  assert.throws(()=>open());
  const app=open(true);
  app.prepare(owner,snapshot);
  assert.throws(()=>open(true));
  for(const patch of [{account:'acct_B'},{businessId:'B'},{owner:'other'},{customer:'cus_B'}])
    assert.throws(()=>persistentSimulation({...config,...patch},file,storage));
  assert.throws(()=>persistentSimulation(config,file,randomBytes(32)));
  const bytes=fs.readFileSync(file);
  for(const secret of [storage,config.billingSecret,config.connectSecret])assert.equal(bytes.includes(secret),false);
  const db=new (require('node:sqlite').DatabaseSync)(file);
  db.exec('UPDATE fixture SET payload=zeroblob(20)');
  db.close();
  assert.throws(()=>app.report(owner,'connect'));
  assert.throws(()=>open());
});

function notification(id,intent='pi_shop',paid=true){
  return {id,account:'acct_A',type:paid?'payment_intent.succeeded':'payment_intent.payment_failed',
    data:{object:{id:intent,metadata:{reference:'sale'},currency:'gbp',amount:2499,
      status:paid?'succeeded':'requires_payment_method',amount_received:paid?2499:0}}};
}

test('Early Connect delivery survives restart but only the matching bound intent settles once',t=>{
  const {open,deliver}=diskFixture(t);
  const app=open(true);
  const paid=notification('evt_paid');
  assert.throws(()=>deliver(app,paid));
  app.prepare(owner,snapshot);
  assert.throws(()=>deliver(app,{...paid,account:'acct_B'}));
  assert.throws(()=>deliver(app,{...paid,data:{object:{...paid.data.object,amount:1}}}));
  assert.equal(deliver(app,notification('evt_other','pi_other')),'queued');
  assert.equal(deliver(app,notification('evt_failed','pi_shop',false)),'queued');
  assert.equal(deliver(app,paid),'queued');
  const next=open();
  assert.equal(deliver(next,paid),'duplicate');
  assert.throws(()=>deliver(next,notification('evt_paid','pi_other')));
  assert.throws(()=>next.bind({...staff,grants:[]},'sale','pi_shop'));
  assert.equal(next.report(owner,'connect').awaitingBinding,3);
  assert.equal(next.report(owner,'connect').paidMinor,0);
  assert.throws(()=>next.refund(owner,'sale'));
  next.bind(owner,'sale','pi_shop');
  app.bind(owner,'sale','pi_shop');
  assert.equal(deliver(app,paid),'duplicate');
  const report=open().report(owner,'connect');
  assert.equal(report.awaitingBinding,0);
  assert.equal(report.paidMinor,2499);
  assert.deepEqual(report.history.slice(-3).map(x=>x.status),['intent_mismatch','failed','paid']);
  assert.equal(report.history.filter(x=>x.status==='paid').length,1);
  assert.equal(app.report(owner,'billing').paidMinor,0);
});

test('A delayed failure cannot undo a success or a refund, even when it arrives before binding',()=>{
  const {app,send}=fixture();
  app.prepare(owner,snapshot);
  const paid=notification('evt_shop');
  assert.throws(()=>send('connect',paid,-301));
  assert.throws(()=>send('connect',paid,0,'billing'));
  assert.equal(send('connect',paid),'queued');
  assert.equal(send('connect',notification('evt_failed','pi_shop',false)),'queued');
  app.bind(owner,'sale','pi_shop');
  assert.equal(app.report(owner,'connect').paidMinor,2499);
  const refund=app.refund(owner,'sale');
  assert.equal(send('connect',{id:'evt_re',type:'refund.updated',account:'acct_A',data:{object:{
    id:'re_shop',payment_intent:'pi_shop',metadata:refund.metadata,amount:2499,currency:'gbp',status:'succeeded'}}}),'refunded');
  const late=notification('evt_late','pi_shop',false);
  assert.equal(send('connect',late),'superseded');
  assert.equal(send('connect',late),'duplicate');
  assert.equal(app.report(owner,'connect').refundedMinor,2499);
  assert.equal(app.report(owner,'connect').netBeforeFeesMinor,0);
});

test('Early delivery limit rejects overflow without consuming the event ID',()=>{
  const {app,send}=fixture();
  app.prepare(owner,snapshot);
  for(let n=0;n<32;n++)assert.equal(send('connect',notification('evt_'+n,'pi_other')),'queued');
  const paid=notification('evt_valid');
  assert.throws(()=>send('connect',paid));
  app.bind(owner,'sale','pi_shop');
  assert.equal(app.report(owner,'connect').paidMinor,0);
  assert.equal(send('connect',paid),'paid');
});

test('Shop snapshot reconciliation uses scoped order IDs and never assumes fulfilment means paid',t=>{
  const {open,deliver}=diskFixture(t);
  const app=open(true);
  const order={id:'a'.repeat(64),businessId:'A',status:'pending',total:2499,
    customer:'private',lines:[{id:'care',price:833,quantity:3}]};
  const read=(patch={})=>app.reconcileShop(owner,{...order,...patch});
  assert.equal(read().review,'unmatched');
  assert.equal(read({status:'fulfilled'}).review,'fulfilled_without_payment');
  assert.throws(()=>read({businessId:'B'}));
  assert.throws(()=>app.reconcileShop(staff,order));
  assert.throws(()=>app.prepareShop(owner,{...order,total:1}));
  assert.throws(()=>app.prepareShop(owner,{...order,status:'cancelled'}));
  const request=app.prepareShop(staff,order);
  assert.deepEqual(open().prepareShop(staff,order),request);
  assert.equal(request.stripeAccount,'acct_A');
  const {source}=read();
  assert.equal(source,require('node:crypto').createHash('sha256').update('A:order:'+order.id).digest('hex'));
  const event=notification('evt_order');
  event.data.object.metadata.reference=source;
  assert.equal(deliver(app,event),'queued');
  assert.equal(read().review,'awaiting_binding');
  open().bind(owner,source,'pi_shop');
  assert.equal(read({status:'fulfilled'}).review,'paid');
  assert.equal(read({status:'cancelled'}).review,'cancelled_with_funds');
  assert.equal(read({total:100,lines:[{id:'care',price:100,quantity:1}]}).review,'amount_mismatch');
  assert.equal(read({id:'b'.repeat(64)}).paidMinor,0);
  assert.equal(JSON.stringify(read()).includes('private'),false);
  const pending=app.refund(owner,source,'partial',500);
  assert.equal(read().review,'refund_pending');
  assert.equal(read().netBeforeFeesMinor,2499);
  assert.deepEqual(read().refundHistory,[]);
  const update={id:'evt_shop_refund',type:'refund.updated',data:{object:{id:'re_shop',currency:'gbp',
    payment_intent:'pi_shop',metadata:pending.metadata,amount:500,status:'succeeded'}}};
  deliver(app,update);
  assert.equal(deliver(app,update),'duplicate');
  const entries=read().refundHistory;
  assert.ok(Number.isSafeInteger(entries[0].at));
  assert.deepEqual(entries,[{at:entries[0].at,amountMinor:500}]);
  assert.deepEqual(read({id:'b'.repeat(64)}).refundHistory,[]);
});

test('Only current signed shop statements contribute fees and net settlement after refunds',t=>{
  const {open,deliver}=diskFixture(t);
  const app=open(true);
  app.prepare(owner,snapshot);
  app.bind(owner,'sale','pi_shop');
  const statement={id:'txn_sale',currency:'gbp',payment_intent:'pi_shop',metadata:{reference:'sale'},
    amount:2499,refunded:0,fee:57,net:2442};
  const post=(id,patch={})=>deliver(app,{id,type:'fixture.shop_statement',data:{object:{...statement,...patch}}});
  const report=()=>open().report(owner,'connect').shop;
  assert.throws(()=>post('evt_statement'));
  deliver(app,notification('evt_paid'));
  assert.equal(report().netSettlementMinor,null);
  for(const patch of [{net:2499},{fee:-1,net:2500},{fee:1.5,net:2497.5},{payment_intent:'pi_wrong'},{currency:'usd'}])
    assert.throws(()=>post('evt_statement',patch));
  assert.equal(post('evt_statement'),'matched');
  assert.equal(post('evt_statement'),'duplicate');
  assert.throws(()=>post('evt_other',{id:'txn_other'}));
  assert.deepEqual(report(),{paidOrders:1,missingStatements:0,feeMinor:57,netSettlementMinor:2442});
  const refund=app.refund(owner,'sale','part',500);
  assert.equal(report().feeMinor,null);
  deliver(app,{id:'evt_re',type:'refund.updated',data:{object:{id:'re_part',currency:'gbp',
    payment_intent:'pi_shop',metadata:refund.metadata,amount:500,status:'succeeded'}}});
  assert.equal(report().missingStatements,1);
  assert.throws(()=>post('evt_stale',{id:'txn_old'}));
  assert.throws(()=>post('evt_new',{refunded:500,net:1942}));
  assert.equal(post('evt_new',{id:'txn_new',refunded:500,net:1942}),'matched');
  assert.equal(report().netSettlementMinor,1942);
  assert.equal(app.report(owner,'billing').shop,undefined);
});

const visit={businessId:'A',id:'test_visit',synthetic:true,status:'confirmed',totalMinor:6500,depositMinor:1500};
function appointmentEvent(part,reference,amount,success=true){
  return {id:'evt_'+part+(success?'_paid':'_failed'),type:success?'payment_intent.succeeded':'payment_intent.payment_failed',
    data:{object:{id:'pi_'+part,currency:'gbp',amount,amount_received:success?amount:0,
      status:success?'succeeded':'requires_payment_method',metadata:{reference}}}};
}

test('Appointment deposit, outstanding balance and optional tip survive interrupted payment and restart',t=>{
  const {open,deliver}=diskFixture(t);
  const app=open(true);
  const start=(part,amount)=>app.prepareAppointment(staff,visit,part,amount);
  const read=()=>open().reconcileAppointment(owner,visit);
  const deposit=start('deposit');
  assert.equal(deposit.request.amountMinor,1500);
  assert.equal(deposit.request.stripeAccount,'acct_A');
  assert.throws(()=>start('balance'));
  assert.throws(()=>start('tip',500));
  app.bind(staff,deposit.reference,'pi_deposit');
  deliver(app,appointmentEvent('deposit',deposit.reference,1500,false));
  assert.equal(read().outstandingMinor,6500);
  assert.throws(()=>start('balance'));
  assert.deepEqual(open().prepareAppointment(staff,visit,'deposit'),deposit);
  const paid=appointmentEvent('deposit',deposit.reference,1500);
  assert.equal(deliver(app,paid),'paid');
  assert.equal(deliver(open(),paid),'duplicate');
  assert.equal(read().outstandingMinor,5000);
  assert.throws(()=>start('deposit'));
  const balance=start('balance');
  assert.equal(balance.request.amountMinor,5000);
  assert.deepEqual(start('balance'),balance);
  assert.throws(()=>start('tip',500));
  assert.equal(deliver(app,appointmentEvent('balance',balance.reference,5000)),'queued');
  app.bind(staff,balance.reference,'pi_balance');
  assert.equal(read().outstandingMinor,0);
  assert.throws(()=>start('balance'));
  const tip=start('tip',500);
  assert.throws(()=>start('tip',600));
  app.bind(staff,tip.reference,'pi_tip');
  deliver(app,appointmentEvent('tip',tip.reference,500));
  assert.equal(read().servicePaidMinor,6500);
  assert.equal(read().tipNetMinor,500);
  assert.throws(()=>start('tip',500));
  function post(part,ref,amount,fee,refunded=0){
    const key=part+'_'+refunded;
    const event={id:'evt_statement_'+key,type:'fixture.appointment_statement',data:{object:{
      id:'txn_'+key,currency:'gbp',payment_intent:'pi_'+part,amount,refunded,fee,
      net:amount-refunded-fee,metadata:{reference:ref}}}};
    assert.equal(deliver(open(),event),'matched');
    assert.equal(deliver(open(),event),'duplicate');
  }
  post('deposit',deposit.reference,1500,45);
  post('balance',balance.reference,5000,95);
  assert.equal(read().appointmentFeeMinor,null);
  post('tip',tip.reference,500,15);
  assert.equal(read().appointmentFeeMinor,155);
  assert.equal(read().appointmentNetSettlementMinor,6845);
  assert.deepEqual(read().unreconciledParts,[]);
  const tipRefund=app.refund(owner,tip.reference);
  assert.equal(read().reviewRequired,true);
  assert.deepEqual(read().unreconciledParts,['tip']);
  assert.equal(read().appointmentNetSettlementMinor,null);
  assert.equal(read().appointmentFeeMinor,null);
  const returned={id:'evt_tip_returned',type:'refund.updated',data:{object:{id:'re_tip',currency:'gbp',
    payment_intent:'pi_tip',metadata:tipRefund.metadata,status:'succeeded',amount:500}}};
  assert.equal(deliver(app,returned),'refunded');
  assert.equal(deliver(open(),returned),'duplicate');
  assert.equal(read().tipNetMinor,0);
  assert.equal(read().appointmentFeeMinor,null);
  assert.deepEqual(read().unreconciledParts,['tip']);
  assert.equal(read().appointmentNetSettlementMinor,null);
  post('tip',tip.reference,500,15,500);
  assert.equal(read().appointmentNetSettlementMinor,6345);
  assert.deepEqual(read().unreconciledParts,[]);
  assert.equal(read().appointmentFeeMinor,155);
  assert.equal(read().serviceNetMinor,6500);
  assert.equal(read().outstandingMinor,0);
  const refund=app.refund(owner,balance.reference,'partial',1000);
  assert.equal(read().reviewRequired,true);
  deliver(app,{id:'evt_refund',type:'refund.updated',data:{object:{id:'re_balance',currency:'gbp',
    payment_intent:'pi_balance',metadata:refund.metadata,status:'succeeded',amount:1000}}});
  assert.equal(read().serviceNetMinor,5500);
  assert.equal(read().appointmentFeeMinor,null);
  assert.deepEqual(read().unreconciledParts,['balance']);
  assert.equal(read().appointmentNetSettlementMinor,null);
  post('balance',balance.reference,5000,90,1000);
  assert.equal(read().appointmentNetSettlementMinor,5350);
  assert.deepEqual(read().unreconciledParts,[]);
  assert.equal(read().appointmentFeeMinor,150);
  const transactions=read().transactions;
  assert.deepEqual(transactions.map(t=>[t.kind,t.amountMinor]),[
    ['deposit',1500],['balance',5000],['tip',500],['tip',-500],['balance',-1000]]);
  assert.ok(transactions.every(t=>Object.keys(t).sort().join(',')==='amountMinor,at,kind'));
  assert.equal(app.reconcileAppointment(owner,{...visit,id:'other_visit'}).transactions.length,0);
  assert.equal(read().tipNetMinor,0);
  assert.equal(read().outstandingMinor,0);
  assert.throws(()=>start('balance'));
  assert.equal(app.report(owner,'billing').paidMinor,0);
  assert.equal(app.report(owner,'connect').shop.paidOrders,0);
});

test('Full appointment payments exclude competing deposits, changed terms and unauthorised access',()=>{
  const {app}=fixture();
  const start=patch=>app.prepareAppointment(owner,{...visit,...patch},'balance');
  for(const patch of [{synthetic:false},{status:'cancelled'},{businessId:'B'},{totalMinor:1.5},{depositMinor:6501}])
    assert.throws(()=>start(patch));
  assert.throws(()=>app.reconcileAppointment(staff,visit));
  assert.throws(()=>app.prepareAppointment({...staff,active:false},visit,'balance'));
  assert.equal(start({}).request.amountMinor,6500);
  assert.throws(()=>start({totalMinor:6600}));
  assert.throws(()=>start({depositMinor:0}));
  assert.throws(()=>app.prepareAppointment(owner,visit,'deposit'));
  assert.throws(()=>app.prepareAppointment(owner,visit,'balance',1));
  const cancelled=app.reconcileAppointment(owner,{...visit,status:'cancelled'});
  assert.equal(cancelled.reviewRequired,true);
  assert.equal(cancelled.outstandingMinor,0);
});

test('Billing rejects inconsistent signed invoice fields before consuming an event ID',()=>{
  const {app,send}=fixture();
  app.billing(owner,'subscribe');
  const invoice={...snapshot,kind:'invoice'};
  app.prepare(owner,invoice);
  const object={id:invoice.id,customer:'cus_A',amount_due:2499,currency:'gbp',paid:false};
  const failed={id:'evt_failure',type:'invoice.payment_failed',data:{object}};
  for(const patch of [{livemode:true},{livemode:'false'},{amount_paid:2499},{amount_paid:-1},{amount_paid:null}])
    assert.throws(()=>send('billing',{...failed,data:{object:{...object,...patch}}}));
  assert.throws(()=>send('billing',{...failed,type:[failed.type]}));
  assert.equal(send('billing',{...failed,data:{object:{...object,amount_paid:0,livemode:false}}}),'failed');
  assert.equal(app.report(owner,'billing').paidMinor,0);
});

test('Connect rejects signed malformed UTF-8 and conflicting object mode before binding',()=>{
  const secret=randomBytes(32);
  const app=simulation({businessId:'A',owner:'owner',account:'acct_A',customer:'cus_A',
    billingSecret:randomBytes(32),connectSecret:secret,clock:()=>1800000000000});
  app.prepare(owner,snapshot);
  const object={id:'pi_A',currency:'gbp',metadata:{reference:snapshot.id},amount:2499,
    status:'succeeded',amount_received:2499,livemode:false};
  const encode=obj=>Buffer.from(JSON.stringify({livemode:false,id:'evt_signed',account:'acct_A',
    type:'payment_intent.succeeded',data:{object:obj}}));
  const deliver=raw=>{
    const mac=createHmac('sha256',secret).update('1800000000.').update(raw).digest('hex');
    return app.receive('connect',raw,'t=1800000000,v1='+mac);
  };
  const bad=encode({...object,description:'marker'});
  bad[bad.indexOf('marker')]=255;
  assert.throws(()=>deliver(bad));
  assert.throws(()=>deliver(encode({...object,livemode:true})));
  assert.equal(deliver(encode(object)),'queued');
  assert.equal(deliver(encode(object)),'duplicate');
  assert.equal(app.report(owner,'connect').paidMinor,0);
});

test('Billing audits distinct collection failures before a single successful renewal',()=>{
  const {app,send}=fixture();
  app.billing(owner,'subscribe');
  app.prepare(owner,{...snapshot,id:'renewal',kind:'invoice'});
  const object={id:'renewal',customer:'cus_A',amount_due:2499,currency:'gbp',paid:false,amount_paid:0};
  const failed=(id,attempt_count)=>({id,type:'invoice.payment_failed',data:{object:{...object,attempt_count}}});
  assert.equal(send('billing',failed('first',1)),'failed');
  assert.equal(send('billing',failed('second',2)),'failed');
  assert.equal(send('billing',failed('first',1)),'duplicate');
  assert.throws(()=>send('billing',failed('second',3)));
  for(const invalid of [null,'3',3.5,-1,Number.MAX_SAFE_INTEGER+1]){
    assert.throws(()=>send('billing',failed('third',invalid)));
  }
  assert.equal(send('billing',failed('third',3)),'failed');
  const report=()=>app.report(owner,'billing');
  assert.equal(report().paidMinor,0);
  assert.deepEqual(report().history.filter(entry=>entry.status==='failed')
    .map(entry=>[entry.source,entry.attemptCount]),[['first',1],['second',2],['third',3]]);
  const paid={id:'collected',type:'invoice.paid',data:{object:{...object,paid:true,amount_paid:2499}}};
  assert.equal(send('billing',paid),'paid');
  assert.equal(send('billing',paid),'duplicate');
  assert.throws(()=>send('billing',failed('late',4)));
  assert.equal(report().paidMinor,2499);
  assert.equal(app.report(owner,'connect').paidMinor,0);
});

test('Billing recovery survives reopening and a stale worker retry without duplicating revenue',t=>{
  const {config,open}=diskFixture(t);
  const first=open(true);
  const initial=first.billing(owner,'subscribe');
  const invoice={...snapshot,kind:'invoice',id:'invoice-retry'};
  first.prepare(owner,invoice);
  const worker=open();
  const deliver=(app,id,attempt_count,paid=false)=>{
    const object={id:invoice.id,customer:config.customer,currency:'gbp',amount_due:2499,
      amount_paid:paid?2499:0,paid,attempt_count,...(paid?{}:{next_payment_attempt:1800000000+attempt_count})};
    const raw=Buffer.from(JSON.stringify({livemode:false,id,data:{object},
      type:paid?'invoice.paid':'invoice.payment_failed'}));
    const mac=createHmac('sha256',config.billingSecret).update('1800000000.').update(raw).digest('hex');
    return app.receive('billing',raw,'t=1800000000,v1='+mac);
  };
  assert.equal(deliver(first,'failure1',1),'failed');
  assert.equal(deliver(worker,'failure1',1),'duplicate');
  assert.equal(deliver(worker,'failure2',2),'failed');
  const recovered=open();
  assert.deepEqual(recovered.billing(owner,'subscribe'),initial);
  assert.equal(recovered.report(owner,'billing').paidMinor,0);
  assert.equal(recovered.report(owner,'billing').collections.failedMinor,2499);
  assert.deepEqual(recovered.report(owner,'billing').retryEvidence,[
    {id:invoice.id,attemptCount:2,nextAttemptUnix:1800000002}]);
  assert.equal(deliver(recovered,'success',3,true),'paid');
  assert.deepEqual(worker.report(owner,'billing').retryEvidence,[]);
  assert.equal(deliver(worker,'success',3,true),'duplicate');
  assert.throws(()=>deliver(first,'failure3',3));
  assert.throws(()=>deliver(worker,'success',4,true));
  const final=open();
  const {history,paidMinor,collections}=final.report(owner,'billing');
  assert.equal(collections.recoveredMinor,2499);
  assert.equal(collections.failedMinor,0);
  assert.equal(paidMinor,2499);
  assert.deepEqual(history.filter(entry=>entry.id===invoice.id&&entry.attemptCount)
    .map(entry=>[entry.status,entry.attemptCount]),[['failed',1],['failed',2],['paid',3]]);
  assert.equal(final.report(owner,'connect').paidMinor,0);
});

test('Shop totals require independent statements for every paid order across restarts',t=>{
  const {open,deliver}=diskFixture(t);
  const app=open(true);
  for(const id of ['first','second']){
    app.prepare(owner,{...snapshot,id});
    app.bind(owner,id,'pi_'+id);
    assert.equal(deliver(app,appointmentEvent(id,id,2499)),'paid');
  }
  const report=()=>open().report(owner,'connect').shop;
  const post=(id,transaction)=>deliver(app,{id:'evt_post_'+id,type:'fixture.shop_statement',
    data:{object:{id:transaction,currency:'gbp',payment_intent:'pi_'+id,metadata:{reference:id},
      amount:2499,refunded:0,fee:57,net:2442}}});
  assert.equal(post('first','txn_first'),'matched');
  assert.throws(()=>post('second','txn_first'));
  assert.deepEqual(report(),{paidOrders:2,missingStatements:1,feeMinor:null,netSettlementMinor:null});
  assert.equal(post('second','txn_second'),'matched');
  assert.deepEqual(report(),{paidOrders:2,missingStatements:0,feeMinor:114,netSettlementMinor:4884});
  const pending=app.refund(owner,'second','retry',500);
  assert.equal(report().netSettlementMinor,null);
  deliver(app,{id:'evt_failed',type:'refund.updated',data:{object:{id:'re_failed',currency:'gbp',
    payment_intent:'pi_second',metadata:pending.metadata,amount:500,status:'failed'}}});
  assert.deepEqual(report(),{paidOrders:2,missingStatements:0,feeMinor:114,netSettlementMinor:4884});
});

test('Appointment settlement totals isolate visits, tips, shop and billing across retries',t=>{
  const {open,deliver}=diskFixture(t);
  const app=open(true);
  const report=()=>open().report(owner,'connect').appointments;
  assert.equal(app.report(owner,'billing').appointments,undefined);
  assert.throws(()=>app.report(staff,'connect'));
  const charge=(key,terms,part,tip)=>{
    const {reference,request}=app.prepareAppointment(owner,terms,part,tip);
    app.bind(owner,reference,'pi_'+key);
    const event=appointmentEvent(key,reference,request.amountMinor);
    assert.equal(deliver(app,event),'paid');
    assert.equal(deliver(open(),event),'duplicate');
    return (fee,refunded=0)=>{
      const amount=request.amountMinor;
      const suffix=key+'_'+refunded;
      const statement={id:'evt_post_'+suffix,type:'fixture.appointment_statement',data:{object:{
        id:'txn_'+suffix,currency:'gbp',payment_intent:'pi_'+key,amount,refunded,fee,
        net:amount-refunded-fee,metadata:{reference}}}};
      assert.equal(deliver(app,statement),'matched');
      assert.equal(deliver(open(),statement),'duplicate');
    };
  };
  const deposit=charge('deposit',visit,'deposit');
  const balance=charge('balance',visit,'balance');
  const tip=charge('tip',visit,'tip',500);
  const second=charge('another',{...visit,id:'another'},'balance');
  app.prepare(owner,snapshot);
  app.bind(owner,snapshot.id,'pi_shop');
  deliver(app,appointmentEvent('shop',snapshot.id,snapshot.amountMinor));
  deposit(45);balance(95);tip(15);
  const gross={paidVisits:2,paidParts:4,serviceNetMinor:13000,tipNetMinor:500};
  assert.deepEqual(report(),{...gross,missingStatements:1,feeMinor:null,netSettlementMinor:null});
  second(120);
  assert.deepEqual(report(),{...gross,missingStatements:0,feeMinor:275,netSettlementMinor:13225});
  assert.equal(app.report(owner,'connect').shop.missingStatements,1);
  const ref=app.reconcileAppointment(owner,visit).parts.tip.reference;
  const request=app.refund(owner,ref,'part',200);
  assert.equal(report().netSettlementMinor,null);
  const refund={id:'evt_refund_tip',type:'refund.updated',data:{object:{id:'re_1',currency:'gbp',
    payment_intent:'pi_tip',metadata:request.metadata,amount:200,status:'succeeded'}}};
  assert.equal(deliver(open(),refund),'partially_refunded');
  assert.equal(deliver(app,refund),'duplicate');
  assert.equal(report().missingStatements,1);
  tip(15,200);
  assert.deepEqual(report(),{...gross,tipNetMinor:300,missingStatements:0,feeMinor:275,netSettlementMinor:13025});
});

test('Aggregated payment reports reject totals beyond exact penny precision',()=>{
  const {app,send}=fixture();
  for(const [id,amountMinor] of [['largest',Number.MAX_SAFE_INTEGER],['extra',2]]){
    app.prepare(owner,{...snapshot,id,amountMinor});
    app.bind(owner,id,'pi_'+id);
    assert.equal(send('connect',{...appointmentEvent(id,id,amountMinor),account:'acct_A'}),'paid');
    if(id==='largest')assert.equal(app.report(owner,'connect').paidMinor,amountMinor);
  }
  assert.throws(()=>app.report(owner,'connect'));
  assert.equal(app.report(owner,'billing').paidMinor,0);
});

test('Shop reconciliation separates failed refund attempts from money returned across restarts',t=>{
  const {open,deliver}=diskFixture(t);
  const app=open(true);
  const order={id:'c'.repeat(64),businessId:'A',status:'pending',total:2499,
    customer:'private',lines:[{id:'cut',price:2499,quantity:1}]};
  app.prepareShop(owner,order);
  const read=()=>open().reconcileShop(owner,order);
  const {source}=read();
  app.bind(owner,source,'pi_shop');
  deliver(app,appointmentEvent('shop',source,2499));
  assert.deepEqual(read().refundAttempts,[]);
  for(const [i,status] of ['failed','canceled','succeeded'].entries()){
    const operation='attempt_'+i;
    const request=app.refund(owner,source,operation,500);
    const retry=open().refund(owner,source,operation,500);
    assert.equal(request.idempotencyKey,retry.idempotencyKey);
    assert.equal(read().refundAttempts.length,i+1);
    assert.equal(read().refundAttempts.at(-1).status,'pending');
    const event={id:'evt_'+operation,type:'refund.updated',data:{object:{id:'re_'+operation,
      payment_intent:'pi_shop',metadata:request.metadata,currency:'gbp',amount:500,status}}};
    deliver(open(),event);
    assert.equal(deliver(app,event),'duplicate');
    const result=read();
    assert.deepEqual(result.refundAttempts.map(a=>a.status),['failed','canceled','succeeded'].slice(0,i+1));
    assert.equal(result.refundedMinor,i===2?500:0);
    assert.equal(result.refundHistory.length,i===2?1:0);
    assert.equal(result.netBeforeFeesMinor,i===2?1999:2499);
    for(const attempt of result.refundAttempts){
      assert.deepEqual(Object.keys(attempt).sort(),['amountMinor','requestedAt','resolvedAt','status']);
      assert.ok(attempt.resolvedAt>=attempt.requestedAt&&attempt.amountMinor===500);
    }
  }
  assert.deepEqual(app.reconcileShop(owner,{...order,id:'d'.repeat(64)}).refundAttempts,[]);
  assert.throws(()=>app.reconcileShop(staff,order));
});

test('Visit refund review distinguishes simultaneous service and tip requests without changing receipts',t=>{
  const {open,deliver}=diskFixture(t),app=open(true);
  const read=()=>open().reconcileAppointment(owner,visit);
  const requests={};
  for(const [part,amount] of [['balance',6500],['tip',500]]){
    const {reference}=app.prepareAppointment(owner,visit,part,part==='tip'?amount:undefined);
    app.bind(owner,reference,'pi_'+part);
    deliver(app,appointmentEvent(part,reference,amount));
    requests[part]=reference;
  }
  const outcomes={};
  for(const part of ['balance','tip']){
    const request=app.refund(owner,requests[part],'same-operation',500);
    outcomes[part]={id:'evt_refund_'+part,type:'refund.updated',data:{object:{
      id:'re_'+part,currency:'gbp',amount:500,metadata:request.metadata,
      payment_intent:'pi_'+part,status:part==='balance'?'failed':'succeeded'}}};
  }
  const history=()=>read().refundAttempts.map(({kind,status})=>[kind,status]);
  assert.deepEqual(history(),[['balance','pending'],['tip','pending']]);
  assert.deepEqual(read().refundReviewParts,['balance','tip']);
  assert.equal(deliver(open(),outcomes.tip),'refunded');
  assert.equal(deliver(app,outcomes.tip),'duplicate');
  assert.deepEqual(history(),[['balance','pending'],['tip','succeeded']]);
  assert.equal(deliver(app,outcomes.balance),'refund_failed');
  assert.deepEqual(history(),[['balance','failed'],['tip','succeeded']]);
  const final=read();
  assert.deepEqual(final.refundReviewParts,['balance']);
  assert.equal(final.reviewRequired,true);
  assert.equal(final.serviceNetMinor,6500);
  assert.equal(final.tipNetMinor,0);
  assert.deepEqual(final.transactions.map(row=>row.amountMinor),[6500,500,-500]);
  assert.deepEqual(app.reconcileAppointment(owner,{...visit,id:'other'}).refundAttempts,[]);
  assert.throws(()=>app.reconcileAppointment(staff,visit));
  assert.ok(final.refundAttempts.every(row=>!Object.hasOwn(row,'requestKey')));
  assert.deepEqual(app.reconcileAppointment(owner,{...visit,id:'other'}).refundReviewParts,[]);
  const retry=app.refund(owner,requests.balance,'retry',500);
  assert.deepEqual(read().refundReviewParts,['balance']);
  const result={id:'evt_retry',type:'refund.updated',data:{object:{
    id:'re_retry',currency:'gbp',amount:500,metadata:retry.metadata,
    payment_intent:'pi_balance',status:'succeeded'}}};
  assert.equal(deliver(open(),result),'partially_refunded');
  assert.deepEqual(read().refundReviewParts,[]);
  assert.equal(read().reviewRequired,true); // Service refund still requires review.
  assert.equal(read().serviceNetMinor,6000);
  assert.equal(read().tipNetMinor,0);
});

test('Reconciliation reads committed state while a separate payment writer is interrupted',t=>{
  const {DatabaseSync}=require('node:sqlite');
  const {open,file,deliver}=diskFixture(t);
  const app=open(true),reader=open();
  const order={id:'b'.repeat(64),businessId:'A',status:'pending',total:2499,
    lines:[{id:'care',price:2499,quantity:1}]};
  app.prepareShop(owner,order);
  const {source}=app.reconcileShop(owner,order);
  app.bind(owner,source,'pi_shop');
  deliver(app,appointmentEvent('shop',source,2499));
  const writer=new DatabaseSync(file);
  const before=writer.prepare('PRAGMA data_version').get().data_version;
  try{
    writer.exec('BEGIN IMMEDIATE');
    try{
      // An uncommitted partial write must never appear in a reader's verified snapshot.
      writer.exec("UPDATE fixture SET payload=x'00' WHERE id=1");
      assert.equal(reader.report(owner,'connect').paidMinor,2499);
      assert.equal(reader.reconcileShop(owner,order).review,'paid');
      assert.equal(reader.reconcileAppointment(owner,visit).servicePaidMinor,0);
      assert.throws(()=>reader.reconcileShop(staff,order));
    }finally{writer.exec('ROLLBACK');}
    assert.equal(reader.reconcileShop(owner,order).paidMinor,2499);
    assert.equal(reader.reconcileAppointment(owner,visit).outstandingMinor,6500);
    assert.equal(writer.prepare('PRAGMA data_version').get().data_version,before);
  }finally{writer.close();}
  const request=app.refund(owner,source,'after_recovery',100);
  assert.equal(request.amount,100);
  assert.equal(open().reconcileShop(owner,order).review,'refund_pending');
});

test('Premium checkout waits for the recorded trial start after a clock rollback and restart',t=>{
  const {config,open}=diskFixture(t);
  const start=1800000000789;
  let now=start;
  config.clock=()=>now;
  const app=open(true);
  const checkout=app.billing(owner,'subscribe');
  const before=app.report(owner,'billing');
  now=start-1;
  for(const reader of [app,open()]){
    assert.throws(()=>reader.billing(owner,'subscribe'),/Rejected simulation/);
    assert.deepEqual(reader.report(owner,'billing'),before);
  }
  now=start;
  const recovered=open();
  assert.deepEqual(recovered.billing(owner,'subscribe'),checkout);
  assert.deepEqual(recovered.report(owner,'billing'),before);
});

test('Premium checkout cannot replay an expired trial or falsely confirm cancellation',()=>{
  let now=1800000000789;
  const app=simulation({businessId:'A',owner:'owner',account:'acct_A',customer:'cus_A',
    billingSecret:randomBytes(32),connectSecret:randomBytes(32),clock:()=>now});
  const checkout=app.billing(owner,'subscribe');
  now=checkout.subscription_data.trial_end*1000-1000;
  assert.deepEqual(app.billing(owner,'subscribe'),checkout);
  const before=app.report(owner,'billing');
  now+=1000;
  assert.throws(()=>app.billing(owner,'subscribe'),/Rejected simulation/);
  for(const elapsed of [789,86400000]){
    now+=elapsed;
    assert.throws(()=>app.billing(owner,'subscribe'),/Rejected simulation/);
    for(const action of ['cancel','invoice_history','payment_method_update']){
      assert.equal(app.billing(owner,action).endpoint,'/v1/billing_portal/sessions');
      assert.throws(()=>app.billing(staff,action));
    }
    assert.deepEqual(app.report(owner,'billing'),before);
  }
  app.prepare(owner,{...snapshot,id:'renewal',kind:'invoice'});
});

test('Shop retries and reconciliation reject substituted lines at the same total after restart',t=>{
  const {open,deliver}=diskFixture(t);
  const app=open(true);
  const order={id:'7'.repeat(64),businessId:'A',status:'pending',total:2499,
    lines:[{id:'care',price:833,quantity:2},{id:'mask',price:833,quantity:1}]};
  const request=app.prepareShop(owner,order);
  const {source}=app.reconcileShop(owner,order);
  const recovered=open();
  const changed=[
    [{id:'other',price:833,quantity:2},order.lines[1]],
    [{id:'care',price:1666,quantity:1},order.lines[1]],
    order.lines.slice().reverse()
  ];
  for(const lines of changed)assert.throws(()=>recovered.prepareShop(owner,{...order,lines}));
  const renamed=order.lines.map(line=>({...line,name:'Display label'}));
  assert.deepEqual(recovered.prepareShop(owner,{...order,lines:renamed}),request);
  assert.equal(recovered.report(owner,'connect').history.length,1);
  recovered.bind(owner,source,'pi_shop');
  const event=notification('evt_line_check');
  event.data.object.metadata.reference=source;
  assert.equal(deliver(recovered,event),'paid');
  const reader=open();
  for(const lines of changed)assert.throws(()=>reader.reconcileShop(owner,{...order,lines}));
  assert.equal(reader.reconcileShop(owner,{...order,status:'fulfilled'}).review,'paid');
  assert.equal(reader.report(owner,'connect').paidMinor,2499);
  assert.equal(JSON.stringify(reader.report(owner,'connect')).includes('mask'),false);
});

test('Shop checkout pauses for early payment evidence and stays closed after settlement or refund',t=>{
  const {open,deliver}=diskFixture(t);
  const app=open(true),order={id:'9'.repeat(64),businessId:'A',status:'pending',total:2499,
    lines:[{id:'care',quantity:1,price:2499}]};
  const initial=app.prepareShop(staff,order);
  assert.deepEqual(open().prepareShop(staff,order),initial);
  const {source}=app.reconcileShop(owner,order);
  const event=appointmentEvent('shop',source,2499);
  assert.equal(deliver(app,event),'queued');
  const worker=open();
  const closed=()=>assert.throws(()=>worker.prepareShop(staff,order));
  closed();
  assert.equal(worker.reconcileShop(owner,order).review,'awaiting_binding');
  const fulfilled=worker.reconcileShop(owner,{...order,status:'fulfilled'});
  assert.equal(fulfilled.review,'awaiting_binding');
  assert.equal(fulfilled.netSettlementMinor,null);
  worker.bind(owner,source,'pi_shop');
  closed();
  assert.equal(deliver(open(),event),'duplicate');
  const pending=app.refund(owner,source,'return',2499);
  closed();
  deliver(worker,{id:'evt_return',type:'refund.updated',data:{object:{id:'re_return',currency:'gbp',
    payment_intent:'pi_shop',metadata:pending.metadata,amount:2499,status:'succeeded'}}});
  closed();
  assert.equal(open().reconcileShop(owner,order).review,'refunded');
  assert.equal(app.report(owner,'connect').paidMinor,2499);
  assert.equal(app.report(owner,'connect').netBeforeFeesMinor,0);
});

test('Appointment recovery distinguishes an unbound delivery from a confirmed failed attempt',t=>{
  const {open,deliver}=diskFixture(t);
  const app=open(true),deposit=app.prepareAppointment(staff,visit,'deposit');
  const event=appointmentEvent('deposit',deposit.reference,1500,false);
  assert.equal(deliver(app,event),'queued');
  const worker=open();
  const before=worker.reconcileAppointment(owner,visit);
  assert.equal(before.parts.deposit.status,'awaiting_binding');
  assert.deepEqual(before.unreconciledParts,['deposit']);
  assert.equal(before.appointmentNetSettlementMinor,null);
  assert.equal(before.reviewRequired,true);
  assert.equal(before.servicePaidMinor,0);
  for(const part of ['deposit','balance'])assert.throws(()=>worker.prepareAppointment(staff,visit,part));
  app.bind(owner,deposit.reference,'pi_deposit');
  assert.equal(worker.reconcileAppointment(owner,visit).reviewRequired,false);
  assert.equal(worker.reconcileAppointment(owner,visit).appointmentNetSettlementMinor,0);
  assert.deepEqual(worker.prepareAppointment(staff,visit,'deposit'),deposit);
  assert.equal(deliver(worker,appointmentEvent('deposit',deposit.reference,1500)),'paid');
  assert.equal(app.reconcileAppointment(owner,visit).outstandingMinor,5000);
});

test('Separate refund workers share one reservation across retries and competing operations',{timeout:30000},async t=>{
  const {Worker}=require('node:worker_threads');
  const {once}=require('node:events');
  const {file,open,config,storage,deliver}=diskFixture(t);
  const app=open(true);
  const order={id:'5'.repeat(64),businessId:'A',status:'pending',total:2499,
    lines:[{id:'care',price:2499,quantity:1}]};
  app.prepareShop(owner,order);
  const {source}=app.reconcileShop(owner,order);
  app.bind(owner,source,'pi_shop');
  deliver(app,appointmentEvent('shop',source,2499));
  const {clock,...options}=config;
  const workers=['first','second','first','second'].map(operation=>new Worker(`
    const {workerData:data,parentPort}=require('node:worker_threads');
    const {persistentSimulation}=require(data.module);
    const config={...data.options,clock:()=>1800000000000};
    for(const field of ['billingSecret','connectSecret'])config[field]=Buffer.from(config[field]);
    const api=persistentSimulation(config,data.file,Buffer.from(data.storage));
    parentPort.once('message',()=>{
      try{
        const request=api.refund(data.actor,data.source,data.operation,1500);
        parentPort.postMessage({operation:data.operation,key:request.idempotencyKey});
      }catch(error){
        if(error.message!=='Rejected simulation')throw error;
        parentPort.postMessage(null);
      }finally{api.close();}
    });
    parentPort.postMessage('ready');
  `,{eval:true,workerData:{file,options,storage,actor:owner,operation,source,
    module:require.resolve('../commercial/stripe-simulation.cjs')}}));
  try{
    await Promise.all(workers.map(async worker=>assert.deepEqual(await once(worker,'message'),['ready'])));
    const replies=workers.map(async worker=>{
      const [[response],[code]]=await Promise.all([once(worker,'message'),once(worker,'exit')]);
      assert.equal(code,0);
      return response;
    });
    for(const worker of workers)worker.postMessage('start');
    const accepted=(await Promise.all(replies)).filter(Boolean);
    assert.equal(accepted.length,2);
    assert.deepEqual(accepted[0],accepted[1]);
    const reader=open(),winner=accepted[0];
    const request=reader.refund(owner,source,winner.operation,1500);
    assert.equal(request.idempotencyKey,winner.key);
    assert.equal(reader.report(owner,'connect').pendingRefundMinor,1500);
    assert.equal(reader.reconcileShop(owner,order).refundAttempts.length,1);
    const event={id:'evt_workers',type:'refund.updated',data:{object:{id:'re_workers',currency:'gbp',
      payment_intent:'pi_shop',metadata:request.metadata,amount:1500,status:'succeeded'}}};
    assert.equal(deliver(app,event),'partially_refunded');
    assert.equal(deliver(reader,event),'duplicate');
    const report=open().report(owner,'connect');
    assert.equal(report.pendingRefundMinor,0);
    assert.equal(report.refundableMinor,999);
    assert.equal(report.refundedMinor,1500);
  }finally{await Promise.all(workers.map(worker=>worker.terminate()));}
});

test('Connect rejects signed commission and transfer evidence before queueing or settling',t=>{
  const {open,deliver}=diskFixture(t);
  const app=open(true);
  app.prepare(owner,snapshot);
  const event=appointmentEvent('shop',snapshot.id,2499);
  const object={...event.data.object,object:'payment_intent',application_fee_amount:null,
    transfer_data:null,on_behalf_of:null};
  const send=patch=>deliver(app,{...event,data:{object:{...object,...patch}}});
  for(const early of [true,false]){
    const before=app.report(owner,'connect');
    for(const patch of [{application_fee_amount:1},{application_fee_amount:'0'},{application_fee_amount:false},
      {transfer_data:{destination:'acct_B'}},{transfer_data:{}},{on_behalf_of:'acct_B'},
      {object:'invoice'},{object:null}])assert.throws(()=>send(patch));
    assert.deepEqual(open().report(owner,'connect'),before);
    if(early)app.bind(owner,snapshot.id,'pi_shop');
  }
  assert.equal(send({application_fee_amount:0}),'paid');
  const request=app.refund(owner,snapshot.id,'return',300);
  const refund=patch=>deliver(app,{id:'evt_refund_routing',type:'refund.updated',data:{object:{
    id:'re_shop',object:'refund',payment_intent:'pi_shop',metadata:request.metadata,amount:300,
    currency:'gbp',status:'succeeded',transfer_reversal:null,source_transfer_reversal:null,...patch}}});
  for(const patch of [{transfer_reversal:'trr_other'},{source_transfer_reversal:'trr_other'},
    {object:'charge'}])assert.throws(()=>refund(patch));
  assert.equal(open().report(owner,'connect').pendingRefundMinor,300);
  assert.equal(refund({}),'partially_refunded');
  assert.equal(open().report(owner,'connect').netBeforeFeesMinor,2199);
});

test('Premium rejects connected-account and contradictory invoice evidence without changing either ledger',()=>{
  const {app,send}=fixture();
  app.billing(owner,'subscribe');
  app.prepare(owner,{...snapshot,kind:'invoice'});
  app.prepare(owner,snapshot);
  const invoice={id:snapshot.id,object:'invoice',issuer:{type:'self'},customer:'cus_A',
    currency:'gbp',amount_due:2499,transfer_data:null,on_behalf_of:null,application_fee_amount:null};
  const base=app.report(owner,'connect');
  for(const paid of [false,true]){
    const status=paid?'paid':'open';
    const object={...invoice,paid,status,amount_paid:paid?2499:0,amount_remaining:paid?0:2499};
    const post=patch=>send('billing',{id:paid?'evt_recovered':'evt_failed',
      type:paid?'invoice.paid':'invoice.payment_failed',data:{object:{...object,...patch}}});
    const previous=app.report(owner,'billing');
    for(const patch of [{issuer:{type:'account',account:'acct_A'}},{issuer:null},{issuer:{type:'self',account:'acct_A'}},
      {transfer_data:{destination:'acct_A'}},{on_behalf_of:'acct_A'},{application_fee_amount:1},
      {object:'payment_intent'},{status:paid?'open':'paid'},{amount_remaining:paid?1:0},
      {amount_remaining:'0'},{paid_out_of_band:true}]){
      assert.throws(()=>post(patch));
    }
    assert.deepEqual(app.report(owner,'billing'),previous);
    assert.equal(post({}),paid?'paid':'failed');
    assert.equal(post({}),'duplicate');
    assert.deepEqual(app.report(owner,'connect'),base);
  }
  assert.equal(app.report(owner,'billing').paidMinor,2499);
});

test('Contradictory signed payment and refund outcomes cannot consume a retry or move money',t=>{
  const {open,deliver}=diskFixture(t);
  const app=open(true);
  app.prepare(owner,snapshot);
  const payment=appointmentEvent('shop',snapshot.id,2499);
  const submit=patch=>deliver(app,{...payment,data:{object:{...payment.data.object,...patch}}});
  const read=()=>open().report(owner,'connect');
  for(const early of [true,false]){
    const before=read();
    for(const patch of [{amount_capturable:500},{amount_capturable:'0'},{canceled_at:1800000000},
      {cancellation_reason:'duplicate'},{last_payment_error:{code:'card_declined'}},{next_action:{type:'redirect_to_url'}}]){
      assert.throws(()=>submit(patch));
    }
    assert.deepEqual(read(),before);
    if(early)app.bind(owner,snapshot.id,'pi_shop');
  }
  assert.equal(submit({amount_capturable:0,last_payment_error:null,next_action:null}),'paid');
  const request=app.refund(owner,snapshot.id,'return',300);
  const refund=patch=>deliver(app,{id:'evt_check_result',type:'refund.updated',data:{object:{
    id:'re_check',payment_intent:'pi_shop',metadata:request.metadata,amount:300,currency:'gbp',
    status:'succeeded',...patch}}});
  const before=read();
  for(const patch of [{failure_reason:'declined'},{failure_balance_transaction:'txn_failed'},
    {pending_reason:'processing'},{next_action:{type:'display_details'}}])assert.throws(()=>refund(patch));
  assert.deepEqual(read(),before);
  const valid={failure_reason:null,failure_balance_transaction:null,pending_reason:null,next_action:null};
  assert.equal(refund(valid),'partially_refunded');
  assert.equal(refund(valid),'duplicate');
  assert.equal(read().refundedMinor,300);
  assert.equal(read().pendingRefundMinor,0);
});

test('A mismatched early payment stays visible after binding and prevents a second checkout',t=>{
  const {open,deliver}=diskFixture(t);
  const app=open(true);
  const order={id:'c'.repeat(64),businessId:'A',status:'pending',total:2499,
    lines:[{id:'care',quantity:1,price:2499}]};
  app.prepareShop(staff,order);
  const {source}=app.reconcileShop(owner,order);
  const deposit=app.prepareAppointment(staff,visit,'deposit');
  for(const [part,reference,amount] of [['shop',source,2499],['deposit',deposit.reference,1500]]){
    const early=appointmentEvent(part,reference,amount);
    assert.equal(deliver(app,early),'queued');
    open().bind(owner,reference,'pi_bound_'+part);
    assert.equal(deliver(app,early),'duplicate');
    const failed=appointmentEvent(part,reference,amount,false);
    failed.data.object.id='pi_bound_'+part;
    assert.equal(deliver(app,failed),'failed');
  }
  const worker=open();
  assert.equal(worker.report(owner,'connect').paidMinor,0);
  assert.equal(worker.reconcileShop(owner,order).review,'intent_mismatch');
  const report=worker.reconcileAppointment(owner,visit);
  assert.equal(report.reviewRequired,true);
  assert.equal(report.parts.deposit.status,'intent_mismatch');
  assert.throws(()=>worker.prepareShop(staff,order));
  assert.throws(()=>worker.prepareAppointment(staff,visit,'deposit'));
  assert.throws(()=>worker.prepareAppointment(staff,visit,'balance'));
  const independent={...order,id:'d'.repeat(64)};
  assert.ok(worker.prepareShop(staff,independent));
  assert.equal(worker.reconcileShop(owner,independent).review,'pending');
  assert.equal(worker.report(owner,'billing').paidMinor,0);
});

test('A paid intent with conflicting early evidence cannot initiate a refund after restart',t=>{
  const {open,deliver}=diskFixture(t);
  const app=open(true);
  const order={id:'e'.repeat(64),businessId:'A',status:'pending',total:2499,
    lines:[{id:'care',quantity:1,price:2499}]};
  app.prepareShop(staff,order);
  const {source}=app.reconcileShop(owner,order);
  const deposit=app.prepareAppointment(staff,visit,'deposit');
  for(const [part,reference,amount] of [['shop',source,2499],['deposit',deposit.reference,1500]]){
    assert.equal(deliver(app,appointmentEvent('early_'+part,reference,amount)),'queued');
    open().bind(owner,reference,'pi_'+part);
    assert.equal(deliver(open(),appointmentEvent(part,reference,amount)),'paid');
    const worker=open();
    const statement={id:'evt_disputed_'+part,type:part==='shop'?'fixture.shop_statement':'fixture.appointment_statement',
      data:{object:{id:'txn_disputed_'+part,payment_intent:'pi_'+part,amount,currency:'gbp',
        metadata:{reference},refunded:0,fee:50,net:amount-50}}};
    deliver(worker,statement);
    assert.equal(deliver(open(),statement),'duplicate');
    assert.throws(()=>worker.refund(owner,reference,'return',500));
    assert.throws(()=>worker.refund(owner,reference));
  }
  const recovered=open();
  assert.equal(recovered.reconcileShop(owner,order).review,'intent_mismatch');
  assert.equal(recovered.reconcileAppointment(owner,visit).parts.deposit.status,'intent_mismatch');
  const report=recovered.report(owner,'connect');
  assert.equal(recovered.reconcileShop(owner,order).netSettlementMinor,null);
  const appointment=recovered.reconcileAppointment(owner,visit);
  assert.deepEqual(appointment.unreconciledParts,['deposit']);
  assert.equal(appointment.appointmentFeeMinor,null);
  assert.equal(report.history.filter(e=>e.status==='statement_matched').length,2);
  for(const group of [report.shop,report.appointments]){
    assert.equal(group.missingStatements,1);
    assert.equal(group.netSettlementMinor,null);
    assert.equal(group.feeMinor,null);
  }
  assert.equal(report.paidMinor,3999);
  assert.equal(report.refundableMinor,0);
  const independent={...order,id:'f'.repeat(64)};
  recovered.prepareShop(staff,independent);
  const ref=recovered.reconcileShop(owner,independent).source;
  recovered.bind(owner,ref,'pi_clean');
  assert.equal(deliver(recovered,appointmentEvent('clean',ref,2499)),'paid');
  assert.equal(open().report(owner,'connect').refundableMinor,2499);
  assert.equal(report.pendingRefundMinor,0);
  assert.equal(report.history.some(e=>e.status==='refund_requested'),false);
});

test('Premium recovery counts invoices once and separates outstanding amounts from recovered revenue',()=>{
  const {app,send}=fixture();
  app.billing(owner,'subscribe');
  for(const id of ['a','b','c','d'])app.prepare(owner,{...snapshot,id,kind:'invoice'});
  const post=(id,event,paid=false)=>send('billing',{id:event,type:paid?'invoice.paid':'invoice.payment_failed',
    data:{object:{id,customer:'cus_A',currency:'gbp',amount_due:2499,paid,amount_paid:paid?2499:0}}});
  const read=()=>app.report(owner,'billing');
  assert.equal(post('a','a_failed'),'failed');
  assert.equal(post('a','a_retry'),'failed');
  assert.equal(post('a','a_retry'),'duplicate');
  assert.equal(post('b','b_failed'),'failed');
  assert.equal(post('c','c_paid',true),'paid');
  assert.deepEqual(read().collections,{pendingInvoices:1,failedInvoices:2,failedMinor:4998,
    recoveredInvoices:0,recoveredMinor:0,paidInvoices:1});
  assert.equal(read().paidMinor,2499);
  assert.equal(post('a','a_paid',true),'paid');
  assert.equal(post('a','a_paid',true),'duplicate');
  assert.deepEqual(read().collections,{pendingInvoices:1,failedInvoices:1,failedMinor:2499,
    recoveredInvoices:1,recoveredMinor:2499,paidInvoices:2});
  assert.equal(read().paidMinor,4998);
  assert.equal(app.report(owner,'connect').collections,undefined);
  assert.throws(()=>app.report({...staff,grants:['PAYMENTS_READ']},'billing'));
  assert.throws(()=>app.report({...owner,businessId:'other'},'billing'));
});

test('Premium automatic renewal rejects incompatible collection evidence before recording a retry',()=>{
  const {app,send}=fixture();
  app.billing(owner,'subscribe');
  app.prepare(owner,{...snapshot,kind:'invoice'});
  const separate=app.report(owner,'connect');
  for(const paid of [false,true]){
    const invoice={id:snapshot.id,customer:'cus_A',currency:'gbp',amount_due:2499,paid,
      amount_paid:paid?2499:0,amount_overpaid:0,attempted:true,attempt_count:paid?2:1,
      collection_method:'charge_automatically'};
    const post=patch=>send('billing',{id:paid?'evt_paid':'evt_failed',
      type:paid?'invoice.paid':'invoice.payment_failed',data:{object:{...invoice,...patch}}});
    const before=app.report(owner,'billing');
    for(const patch of [{collection_method:'send_invoice'},{collection_method:null},
      {attempted:false},{attempted:'true'},{attempt_count:0},{amount_overpaid:1},{amount_overpaid:'0'}]){
      assert.throws(()=>post(patch),/Rejected simulation/);
      assert.deepEqual(app.report(owner,'billing'),before);
    }
    assert.equal(post({}),paid?'paid':'failed');
    assert.equal(post({}),'duplicate');
    assert.deepEqual(app.report(owner,'connect'),separate);
  }
  assert.equal(app.report(owner,'billing').collections.recoveredMinor,2499);
});

test('Premium recovery rejects contradictory payment timelines without consuming the event',()=>{
  const {app,send}=fixture();
  app.billing(owner,'subscribe');
  app.prepare(owner,{...snapshot,kind:'invoice'});
  const separate=app.report(owner,'connect');
  for(const paid of [false,true]){
    const transitions={finalized_at:1799999800,paid_at:paid?1799999900:null,voided_at:null};
    const invoice={id:snapshot.id,customer:'cus_A',currency:'gbp',amount_due:2499,
      amount_paid:paid?2499:0,paid,status_transitions:transitions,
      next_payment_attempt:paid?null:1800001000};
    const post=patch=>send('billing',{id:paid?'evt_paid':'evt_failed',
      type:paid?'invoice.paid':'invoice.payment_failed',data:{object:{...invoice,...patch}}});
    const before=app.report(owner,'billing');
    for(const patch of [{status_transitions:{...transitions,voided_at:1799999850}},
      {status_transitions:{...transitions,paid_at:paid?null:1799999900}},
      {status_transitions:{...transitions,paid_at:1799999700}},
      {status_transitions:{...transitions,finalized_at:'1799999800'}},
      {status_transitions:[]},{status_transitions:null},
      {next_payment_attempt:1799999700},{next_payment_attempt:paid?1800001000:-1}]){
      assert.throws(()=>post(patch),/Rejected simulation/);
      assert.deepEqual(app.report(owner,'billing'),before);
    }
    assert.equal(post({}),paid?'paid':'failed');
    assert.equal(post({}),'duplicate');
    assert.deepEqual(app.report(owner,'connect'),separate);
  }
  assert.equal(app.report(owner,'billing').collections.recoveredMinor,2499);
});

test('Connect checks expanded charge routing and settlement before and after binding',()=>{
  for(const early of [true,false]){
    const {app,send}=fixture();
    app.prepare(owner,snapshot);
    if(!early)app.bind(owner,snapshot.id,'pi_A');
    const charge={object:'charge',id:'ch_A',payment_intent:'pi_A',livemode:false,
      currency:'gbp',amount:2499,amount_captured:2499,paid:true,captured:true,status:'succeeded'};
    const post=latest_charge=>send('connect',{id:'evt_charge',account:'acct_A',
      type:'payment_intent.succeeded',data:{object:{id:'pi_A',currency:'gbp',metadata:{reference:snapshot.id},
        amount:2499,status:'succeeded',amount_received:2499,latest_charge}}});
    const before=app.report(owner,'connect');
    for(const patch of [{application_fee_amount:1},{application_fee:'fee_A'},
      {transfer:'tr_A'},{transfer_data:{destination:'acct_B'}},{on_behalf_of:'acct_B'},
      {payment_intent:'pi_B'},{currency:'usd'},{livemode:true},{amount:2498},{amount_captured:0},
      {paid:false},{captured:false},{status:'failed'},{failure_code:'declined'},{object:'refund'},{id:'re_A'}]){
      assert.throws(()=>post({...charge,...patch}),/Rejected simulation/);
      assert.deepEqual(app.report(owner,'connect'),before);
    }
    assert.equal(post(charge),early?'queued':'paid');
    if(early)app.bind(owner,snapshot.id,'pi_A');
    assert.equal(post(charge),'duplicate');
    assert.equal(app.report(owner,'connect').paidMinor,2499);
    assert.equal(app.report(owner,'billing').paidMinor,0);
  }
});

test('Connect supports charge references and consistent failed charge evidence',()=>{
  const {app,send}=fixture();
  app.prepare(owner,snapshot);
  app.bind(owner,snapshot.id,'pi_A');
  const post=(latest_charge,paid=false)=>send('connect',{id:paid?'evt_ok':'evt_declined',account:'acct_A',
    type:paid?'payment_intent.succeeded':'payment_intent.payment_failed',
    data:{object:{id:'pi_A',currency:'gbp',metadata:{reference:snapshot.id},amount:2499,
      status:paid?'succeeded':'requires_payment_method',amount_received:paid?2499:0,latest_charge}}});
  const failed={object:'charge',id:'ch_failed',payment_intent:'pi_A',livemode:false,
    currency:'gbp',amount:2499,amount_captured:0,paid:false,status:'failed'};
  assert.throws(()=>post({...failed,paid:true}));
  assert.equal(post(failed),'failed');
  assert.throws(()=>post('re_invalid',true));
  assert.equal(post('ch_retry',true),'paid');
  assert.equal(app.report(owner,'connect').paidMinor,2499);
});

test('Connect exceptions follow a lost payment reply and partial refund across restarts',t=>{
  const {open,deliver}=diskFixture(t),app=open(true);
  const order={id:'c'.repeat(64),businessId:'A',status:'pending',total:2499,
    lines:[{id:'care',quantity:1,price:2499}]};
  app.prepareShop(staff,order);
  const {source}=app.reconcileShop(owner,order);
  const read=()=>open().report(owner,'connect').exceptions;
  const expected=reason=>[{reference:source,kind:'shop',reason}];
  assert.deepEqual(read(),[]);
  const paid=appointmentEvent('basket',source,2499);
  assert.equal(deliver(app,paid),'queued');
  assert.deepEqual(read(),expected('awaiting_binding'));
  assert.equal(deliver(open(),paid),'duplicate');
  app.bind(owner,source,'pi_basket');
  assert.deepEqual(read(),expected('missing_statement'));
  const statement=refunded=>({id:'evt_net_'+refunded,type:'fixture.shop_statement',
    data:{object:{id:'txn_'+refunded,payment_intent:'pi_basket',currency:'gbp',
      amount:2499,refunded,fee:50,net:2449-refunded,metadata:{reference:source}}}});
  deliver(open(),statement(0));
  assert.deepEqual(read(),[]);
  const request=app.refund(owner,source,'partial',500);
  assert.deepEqual(read(),expected('refund_pending'));
  const refund={id:'evt_partial',type:'refund.updated',data:{object:{
    id:'re_partial',currency:'gbp',status:'succeeded',payment_intent:'pi_basket',
    amount:500,metadata:request.metadata}}};
  deliver(open(),refund);
  assert.equal(deliver(app,refund),'duplicate');
  assert.deepEqual(read(),expected('stale_statement'));
  assert.equal(app.report(owner,'connect').shop.netSettlementMinor,null);
  deliver(app,statement(500));
  assert.deepEqual(read(),[]);
  assert.equal(open().report(owner,'connect').shop.netSettlementMinor,1949);
  assert.equal(app.report(owner,'billing').exceptions,undefined);
});

test('Connect review lists one reason per charge and keeps conflicting evidence visible',t=>{
  const {open,deliver}=diskFixture(t),app=open(true);
  const {reference}=app.prepareAppointment(staff,visit,'deposit');
  deliver(app,appointmentEvent('wrong',reference,1500));
  app.bind(owner,reference,'pi_deposit');
  deliver(app,appointmentEvent('deposit',reference,1500));
  const reader={...staff,grants:['PAYMENTS_READ']};
  const report=open().report(reader,'connect');
  assert.deepEqual(report.exceptions,[{reference,kind:'deposit',reason:'intent_mismatch'}]);
  assert.equal(report.appointments.missingStatements,1);
  report.exceptions[0].reason='changed';
  assert.equal(app.report(owner,'connect').exceptions[0].reason,'intent_mismatch');
  assert.throws(()=>app.report(staff,'connect'));
  assert.throws(()=>app.report({...reader,businessId:'B'},'connect'));
});

test('Refund evidence must agree with the paid charge across binding and restart',t=>{
  const {open,deliver}=diskFixture(t),app=open(true);
  for(const early of [false,true]){
    const part=early?'first':'later',intent='pi_'+part,charge='ch_'+part;
    const reference=part+'_reference';
    app.prepare(owner,{...snapshot,id:reference});
    if(!early)app.bind(owner,reference,intent);
    const failed=appointmentEvent(part,reference,2499,false);
    failed.data.object.latest_charge='ch_declined';
    deliver(app,failed);
    const paid=appointmentEvent(part,reference,2499);
    paid.data.object.latest_charge=early?charge:{object:'charge',id:charge,livemode:false,
      payment_intent:intent,currency:'gbp',amount:2499,amount_captured:2499,captured:true,paid:true,status:'succeeded'};
    assert.equal(deliver(open(),paid),early?'queued':'paid');
    if(early)open().bind(owner,reference,intent);
    const request=open().refund(owner,reference,'first_return',500);
    const post=value=>deliver(open(),{id:'evt_refund_'+part,type:'refund.updated',data:{object:{
      id:'re_'+part,currency:'gbp',status:'succeeded',payment_intent:intent,
      charge:value,amount:500,metadata:request.metadata}}});
    for(const bad of ['ch_declined','ch_other','ch_',null,{id:charge}]){
      assert.throws(()=>post(bad));
      assert.equal(app.report(owner,'connect').pendingRefundMinor,500);
    }
    assert.equal(post(charge),'partially_refunded');
    assert.equal(post(charge),'duplicate');
  }
  assert.equal(app.report(owner,'connect').refundedMinor,1000);
});

test('Conflicting early charges for one intent require review after restart',t=>{
  const {open,deliver}=diskFixture(t),app=open(true);
  const {reference}=app.prepareAppointment(staff,visit,'deposit');
  for(const charge of ['ch_one','ch_two']){
    const event=appointmentEvent('deposit',reference,1500);
    event.id='evt_'+charge;
    event.data.object.latest_charge=charge;
    assert.equal(deliver(open(),event),'queued');
  }
  open().bind(owner,reference,'pi_deposit');
  const report=open().report(owner,'connect');
  assert.equal(report.paidMinor,1500);
  assert.equal(report.refundableMinor,0);
  assert.equal(report.exceptions[0].reason,'intent_mismatch');
  assert.throws(()=>open().refund(owner,reference));
});

test('A settlement must use the charge identified by early paid evidence',t=>{
  const {open,deliver}=diskFixture(t),app=open(true);
  const {reference}=app.prepareAppointment(staff,visit,'deposit');
  for(const [i,charge] of [undefined,'ch_match','ch_match'].entries()){
    const event=appointmentEvent('deposit',reference,1500);
    event.id='evt_evidence_'+i;
    if(charge)event.data.object.latest_charge=charge;
    assert.equal(deliver(open(),event),'queued');
  }
  open().bind(owner,reference,'pi_deposit');
  const post=charge=>deliver(open(),{id:'evt_statement',type:'fixture.appointment_statement',
    data:{object:{id:'txn_deposit',payment_intent:'pi_deposit',currency:'gbp',
      amount:1500,refunded:0,fee:40,net:1460,charge,metadata:{reference}}}});
  for(const charge of ['ch_unrelated',null,{id:'ch_match'}]){
    assert.throws(()=>post(charge));
    assert.equal(app.report(owner,'connect').appointments.netSettlementMinor,null);
  }
  assert.equal(post('ch_match'),'matched');
  assert.equal(post('ch_match'),'duplicate');
  assert.equal(app.report(owner,'connect').appointments.netSettlementMinor,1460);
  assert.deepEqual(app.report(owner,'connect').exceptions,[]);
});

test('Premium distinguishes subscription parents from unrelated invoice sources',()=>{
  const {app,send}=fixture();
  app.billing(owner,'subscribe');
  app.prepare(owner,{...snapshot,kind:'invoice'});
  const parent={type:'subscription_details',subscription_details:{subscription:'sub_A'}};
  const post=patch=>send('billing',{id:'evt_parent',type:'invoice.paid',data:{object:{
    id:snapshot.id,customer:'cus_A',currency:'gbp',amount_due:2499,amount_paid:2499,paid:true,...patch}}});
  for(const patch of [{parent:null},{parent:{}},{parent:{...parent,type:'quote_details'}},
    {parent:{...parent,quote_details:{quote:'qt_A'}}},{parent,subscription:'sub_other'},
    {parent:{...parent,subscription_details:{subscription:'cus_A'}}},{subscription:null}]){
    assert.throws(()=>post(patch));
    assert.equal(app.report(owner,'billing').paidMinor,0);
  }
  assert.equal(post({parent,subscription:'sub_A'}),'paid');
  assert.equal(post({parent,subscription:'sub_A'}),'duplicate');
});

test('Hosted payment method updates cannot settle a failed Premium invoice',()=>{
  const {app,send}=fixture();
  const plan=app.billing(owner,'subscribe');
  app.prepare(owner,{...snapshot,kind:'invoice'});
  const object={id:snapshot.id,customer:'cus_A',amount_due:2499,currency:'gbp',paid:false};
  send('billing',{id:'evt_decline',type:'invoice.payment_failed',data:{object}});
  const before=app.report(owner,'billing'),separate=app.report(owner,'connect');
  const update=actor=>app.billing(actor,'payment_method_update');
  assert.throws(()=>update(staff));
  assert.throws(()=>update({...owner,businessId:'B'}));
  const request=update(owner);
  assert.deepEqual(request.flow_data,{type:'payment_method_update',after_completion:{type:'hosted_confirmation'}});
  assert.equal(request.customer,'cus_A');
  assert.equal(request.simulation,true);
  assert.equal(request.stripeAccount,undefined);
  assert.equal(app.billing(owner,'invoice_history').flow_data,undefined);
  request.flow_data.type='subscription_cancel';
  assert.equal(update(owner).flow_data.type,'payment_method_update');
  assert.deepEqual(app.billing(owner,'subscribe'),plan);
  assert.deepEqual(app.report(owner,'billing'),before);
  assert.deepEqual(app.report(owner,'connect'),separate);
  const paid={id:'evt_recovery',type:'invoice.paid',data:{object:{...object,paid:true,amount_paid:2499}}};
  assert.equal(send('billing',paid),'paid');
  assert.equal(send('billing',paid),'duplicate');
  assert.equal(app.report(owner,'billing').paidMinor,2499);
});


test('Premium recovery retains the failed subscription across restart and invoice formats',t=>{
  const {config,open}=diskFixture(t);
  let app=open(true);
  app.billing(owner,'subscribe');
  const invoice={...snapshot,kind:'invoice'};
  app.prepare(owner,invoice);
  function post(paid,identity){
    const object={id:snapshot.id,customer:'cus_A',currency:'gbp',amount_due:2499,
      amount_paid:paid?2499:0,paid,...identity};
    const raw=Buffer.from(JSON.stringify({livemode:false,id:paid?'evt_paid':'evt_declined',
      type:paid?'invoice.paid':'invoice.payment_failed',data:{object}}));
    const mac=createHmac('sha256',config.billingSecret).update('1800000000.').update(raw).digest('hex');
    return app.receive('billing',raw,'t=1800000000,v1='+mac);
  }
  assert.equal(post(false,{subscription:'sub_A'}),'failed');
  app=open();
  const before=app.report(owner,'billing');
  const modern=subscription=>({parent:{type:'subscription_details',subscription_details:{subscription}}});
  for(const patch of [modern('sub_B'),{}, {subscription:'sub_C'}]){
    assert.throws(()=>post(true,patch));
    assert.deepEqual(app.report(owner,'billing'),before);
  }
  assert.throws(()=>app.prepare(owner,{...invoice,subscription:'sub_B'}));
  assert.equal(post(true,modern('sub_A')),'paid');
  assert.equal(post(true,modern('sub_A')),'duplicate');
  assert.equal(app.report(owner,'billing').paidMinor,2499);
  assert.equal(app.report(owner,'connect').history.length,0);
});

test('Trusted Premium subscription must match the first signed invoice',()=>{
  const {app,send}=fixture();
  app.billing(owner,'subscribe');
  const invoice={...snapshot,kind:'invoice',subscription:'sub_A'};
  assert.throws(()=>app.prepare(owner,{...invoice,subscription:'cus_A'}));
  const request=app.prepare(owner,invoice);
  assert.deepEqual(app.prepare(owner,invoice),request);
  assert.throws(()=>app.prepare(owner,{...invoice,subscription:'sub_B'}));
  const post=patch=>send('billing',{id:'evt_first',type:'invoice.paid',data:{object:{
    id:snapshot.id,customer:'cus_A',currency:'gbp',amount_due:2499,amount_paid:2499,paid:true,...patch}}});
  assert.throws(()=>post({}));
  assert.throws(()=>post({subscription:'sub_B'}));
  assert.equal(post({subscription:'sub_A'}),'paid');
});

test('Premium reports the highest failed attempt and withholds ambiguous retry times',()=>{
  const {app,send}=fixture();
  app.billing(owner,'subscribe');
  for(const id of ['renew','legacy'])app.prepare(owner,{...snapshot,kind:'invoice',id});
  const fail=(id,attempt_count,next_payment_attempt,invoice='renew')=>send('billing',{
    id,type:'invoice.payment_failed',data:{object:{id:invoice,customer:'cus_A',currency:'gbp',
      amount_due:2499,amount_paid:0,paid:false,attempt_count,next_payment_attempt}}});
  const read=()=>app.report(owner,'billing').retryEvidence;
  fail('evt_latest',2,1800000020);
  fail('evt_late',1,1800000010);
  assert.deepEqual(read(),[{id:'renew',attemptCount:2,nextAttemptUnix:1800000020}]);
  fail('evt_conflict',2,1800000030);
  assert.deepEqual(read(),[{id:'renew',attemptCount:2,nextAttemptUnix:null}]);
  fail('evt_new',3,1800000050);
  fail('evt_old',undefined,undefined,'legacy');
  assert.deepEqual(read(),[{id:'renew',attemptCount:3,nextAttemptUnix:1800000050},
    {id:'legacy',attemptCount:null,nextAttemptUnix:null}]);
  fail('evt_missing',undefined,1800000100);
  assert.deepEqual(read()[0],{id:'renew',attemptCount:null,nextAttemptUnix:null});
  assert.equal(app.report(owner,'billing').collections.failedMinor,4998);
  assert.throws(()=>app.report(staff,'billing'));
  assert.equal(app.report(owner,'connect').retryEvidence,undefined);
});

function accessFixture(id,revision,connected){
  return {id,type:'fixture.connect_access',account:'acct_A',
    data:{object:{id:'acct_A',businessId:'A',revision,connected}}};
}

test('Disconnected Connect stops checkout and refund requests while retaining incoming settlement',t=>{
  const {open,deliver}=diskFixture(t);
  const original=open(true),worker=open();
  const checkout=original.prepare(staff,snapshot);
  const lost=accessFixture('evt_disconnect',2,false);
  assert.equal(deliver(worker,lost),'disconnected');
  const reopened=open();
  assert.equal(deliver(reopened,lost),'duplicate');
  assert.deepEqual(original.report(owner,'connect').access,{revision:2,connected:false});
  assert.throws(()=>original.prepare(staff,snapshot));
  assert.throws(()=>reopened.prepare(owner,{...snapshot,id:'new'}));
  original.billing(owner,'subscribe');
  original.prepare(owner,{...snapshot,kind:'invoice'});
  assert.equal(original.report(owner,'billing').access,undefined);
  original.bind(owner,'sale','pi_sale');
  const paid={id:'evt_sale',type:'payment_intent.succeeded',data:{object:{id:'pi_sale',currency:'gbp',
    amount:2499,amount_received:2499,status:'succeeded',metadata:{reference:'sale'}}}};
  assert.equal(deliver(worker,paid),'paid');
  assert.equal(reopened.report(owner,'connect').paidMinor,2499);
  assert.throws(()=>worker.refund(owner,'sale'));
  for(const revision of [1,2])assert.throws(()=>deliver(worker,accessFixture('old',revision,true)));
  assert.throws(()=>original.prepare(owner,snapshot));
  assert.equal(deliver(original,accessFixture('evt_back',3,true)),'connected');
  assert.deepEqual(worker.prepare(owner,snapshot),checkout);
  const refund=worker.refund(owner,'sale');
  assert.equal(deliver(worker,accessFixture('evt_loss',4,false)),'disconnected');
  assert.throws(()=>reopened.refund(owner,'sale'));
  assert.equal(deliver(worker,accessFixture('evt_resume',5,true)),'connected');
  assert.deepEqual(reopened.refund(owner,'sale'),refund);
  assert.equal(original.report(owner,'connect').pendingRefundMinor,2499);
  assert.equal(original.report(owner,'billing').collections.pendingInvoices,1);
});

test('Connect recovery requires a signed tenant-specific fixture and newer access revision',()=>{
  const {app,send}=fixture();
  const lost=accessFixture('lost',1,false);
  assert.equal(send('connect',lost),'disconnected');
  const back=accessFixture('back',2,true);
  for(const patch of [{id:'acct_B'},{businessId:'B'},{connected:1},{revision:1.5},
    {revision:Number.MAX_SAFE_INTEGER+1},{revision:'2'}]){
    assert.throws(()=>send('connect',{...back,data:{object:{...back.data.object,...patch}}}));
  }
  assert.throws(()=>send('connect',{...back,account:'acct_B'}));
  assert.throws(()=>send('connect',back,0,'billing'));
  assert.throws(()=>send('connect',{...back,id:'lost'}));
  const report=app.report(owner,'connect');
  report.access.connected=true;
  assert.throws(()=>app.prepare(owner,snapshot));
  assert.equal(send('connect',back),'connected');
  assert.equal(send('connect',lost),'duplicate');
  assert.equal(app.prepare(owner,snapshot).stripeAccount,'acct_A');
});

test('Disconnected Shop reconciles late refunds and separates blocked balances from pending refunds',t=>{
  const {open,deliver}=diskFixture(t),app=open(true);
  app.prepare(owner,snapshot);
  app.bind(owner,'sale','pi_basket');
  deliver(app,appointmentEvent('basket','sale',2499));
  const statement=refunded=>({id:'evt_net_'+refunded,type:'fixture.shop_statement',
    data:{object:{id:'txn_'+refunded,payment_intent:'pi_basket',currency:'gbp',
      amount:2499,refunded,fee:50,net:2449-refunded,metadata:{reference:'sale'}}}});
  deliver(app,statement(0));
  const request=app.refund(owner,'sale','partial',500);
  const worker=open();
  deliver(worker,accessFixture('lost',1,false));
  const balances=(available,blocked,pending,settled)=>{
    const report=app.report(owner,'connect');
    assert.equal(report.refundableMinor,available);
    assert.equal(report.disconnectedRefundMinor,blocked);
    assert.equal(report.pendingRefundMinor,pending);
    assert.equal(report.shop.netSettlementMinor,settled);
    assert.equal(report.netBeforeFeesMinor,available+blocked+pending);
  };
  balances(0,1999,500,null);
  const refund={id:'evt_partial',type:'refund.updated',data:{object:{
    id:'re_partial',currency:'gbp',status:'succeeded',payment_intent:'pi_basket',
    amount:500,metadata:request.metadata}}};
  assert.equal(deliver(open(),refund),'partially_refunded');
  assert.equal(deliver(worker,refund),'duplicate');
  balances(0,1999,0,null);
  assert.equal(app.report(owner,'connect').exceptions[0].reason,'stale_statement');
  deliver(worker,statement(500));
  balances(0,1999,0,1949);
  assert.deepEqual(app.report(owner,'connect').exceptions,[]);
  assert.throws(()=>worker.refund(owner,'sale','rest',1999));
  deliver(open(),accessFixture('restored',2,true));
  balances(1999,0,0,1949);
  assert.equal(app.report(owner,'billing').disconnectedRefundMinor,undefined);
  assert.equal(worker.refund(owner,'sale','rest',1999).amount,1999);
});

test('Latest unsuccessful refunds remain visible across disconnect and reconnection without reducing settlement',t=>{
  const {open,deliver}=diskFixture(t),app=open(true);
  app.prepare(owner,snapshot);
  app.bind(owner,'sale','pi_basket');
  deliver(app,appointmentEvent('basket','sale',2499));
  deliver(app,{id:'posted',type:'fixture.shop_statement',data:{object:{
    id:'txn_sale',payment_intent:'pi_basket',currency:'gbp',amount:2499,refunded:0,
    fee:50,net:2449,metadata:{reference:'sale'}}}});
  const send=(req,status)=>deliver(open(),{id:'evt_'+status,type:'refund.updated',data:{object:{
    id:'re_'+status,currency:'gbp',status,payment_intent:'pi_basket',amount:req.amount,metadata:req.metadata}}});
  const read=()=>app.report(owner,'connect');
  const first=app.refund(owner,'sale','first',500);
  deliver(app,accessFixture('evt_off',1,false));
  assert.equal(send(first,'failed'),'refund_failed');
  assert.equal(send(first,'failed'),'duplicate');
  assert.deepEqual(read().exceptions,[{reference:'sale',kind:'shop',reason:'refund_failed'}]);
  assert.equal(read().shop.netSettlementMinor,2449);
  assert.equal(read().disconnectedRefundMinor,2499);
  deliver(open(),accessFixture('evt_on',2,true));
  assert.equal(read().exceptions[0].reason,'refund_failed');
  assert.deepEqual(app.refund(owner,'sale','first',500),first);
  assert.equal(read().exceptions[0].reason,'refund_failed');
  const second=app.refund(owner,'sale','second',500);
  assert.equal(read().exceptions[0].reason,'refund_pending');
  assert.equal(send(second,'canceled'),'refund_canceled');
  assert.equal(read().exceptions[0].reason,'refund_canceled');
  assert.equal(read().refundableMinor,2499);
  assert.equal(read().shop.netSettlementMinor,2449);
  const third=app.refund(owner,'sale','third',500);
  assert.equal(send(third,'succeeded'),'partially_refunded');
  assert.equal(read().exceptions[0].reason,'stale_statement');
  assert.equal(read().refundedMinor,500);
  assert.equal(read().history.filter(e=>e.status==='refund_failed').length,1);
});

test('Combined settlement waits for both Shop and appointment statements and reopens after refunds',t=>{
  const {open,deliver}=diskFixture(t),app=open(true);
  const totals=()=>open().report(owner,'connect').settlement;
  const expect=(charges,unresolved,feeMinor,netSettlementMinor)=>
    assert.deepEqual(totals(),{charges,unresolved,feeMinor,netSettlementMinor});
  assert.equal(app.report(owner,'billing').settlement,undefined);
  expect(0,0,0,0);
  const {reference}=app.prepareAppointment(owner,visit,'deposit');
  app.prepare(owner,snapshot);
  const sale=appointmentEvent('shop','sale',2499);
  assert.equal(deliver(app,sale),'queued');
  expect(0,1,null,null);
  app.bind(owner,'sale','pi_shop');
  app.bind(owner,reference,'pi_visit');
  deliver(app,appointmentEvent('visit',reference,1500));
  expect(2,2,null,null);
  const post=(type,id,key,ref,amount,fee,refunded=0)=>deliver(app,{type,id:'evt_'+id,
    data:{object:{id:'txn_'+id,currency:'gbp',payment_intent:'pi_'+key,amount,refunded,
      fee,net:amount-refunded-fee,metadata:{reference:ref}}}});
  post('fixture.shop_statement','one','shop','sale',2499,60);
  expect(2,1,null,null);
  post('fixture.appointment_statement','two','visit',reference,1500,30);
  expect(2,0,90,3909);
  const request=app.refund(owner,'sale','partial',500);
  expect(2,1,null,null);
  deliver(app,{id:'evt_refund',type:'refund.updated',data:{object:{id:'re_partial',currency:'gbp',
    payment_intent:'pi_shop',metadata:request.metadata,amount:500,status:'succeeded'}}});
  expect(2,1,null,null);
  post('fixture.shop_statement','three','shop','sale',2499,60,500);
  expect(2,0,90,3409);
  assert.equal(app.report(owner,'connect').netBeforeFeesMinor,3499);

  // Same operation name and amount on both sources. The appointment
  // completes first even though the Shop requested its refund first.
  const shopRequest=app.refund(owner,'sale','adjust',250);
  const visitRequest=app.refund(owner,reference,'adjust',250);
  assert.notEqual(shopRequest.idempotencyKey,visitRequest.idempotencyKey);
  const refundEvent=(id,request)=>({id:'evt_'+id,type:'refund.updated',data:{object:{
    id:'re_'+id,currency:'gbp',payment_intent:request.payment_intent,
    metadata:request.metadata,amount:250,status:'succeeded'}}});
  const visitRefund=refundEvent('visit_adjust',visitRequest);
  const shopRefund=refundEvent('shop_adjust',shopRequest);
  const restarted=open();
  const awaiting=restarted.report(owner,'connect');
  expect(2,2,null,null);
  assert.equal(awaiting.pendingRefundMinor,500);
  const mixed=structuredClone(visitRefund);
  mixed.data.object.metadata=shopRequest.metadata;
  assert.throws(()=>deliver(restarted,mixed),/Rejected simulation/);
  assert.deepEqual(app.report(owner,'connect'),awaiting);
  assert.equal(deliver(restarted,visitRefund),'partially_refunded');
  assert.equal(deliver(app,visitRefund),'duplicate');
  expect(2,2,null,null);
  assert.equal(post('fixture.appointment_statement','four','visit',reference,1500,30,250),'matched');
  expect(2,1,null,null);
  const partial=app.report(owner,'connect');
  assert.equal(partial.appointments.netSettlementMinor,1220);
  assert.equal(partial.shop.netSettlementMinor,null);
  assert.equal(partial.pendingRefundMinor,250);
  assert.deepEqual(partial.exceptions,[{reference:'sale',kind:'shop',reason:'refund_pending'}]);
  assert.equal(deliver(restarted,shopRefund),'partially_refunded');
  assert.equal(post('fixture.shop_statement','three','shop','sale',2499,60,500),'duplicate');
  expect(2,1,null,null);
  assert.equal(post('fixture.shop_statement','five','shop','sale',2499,60,750),'matched');
  expect(2,0,90,2909);
  const settled=open().report(owner,'connect');
  assert.equal(settled.refundedMinor,1000);
  assert.equal(settled.pendingRefundMinor,0);
  assert.equal(settled.shop.netSettlementMinor,1689);
  assert.equal(settled.appointments.netSettlementMinor,1220);
  assert.deepEqual(settled.exceptions,[]);
  assert.equal(deliver(app,shopRefund),'duplicate');
  assert.deepEqual(restarted.report(owner,'connect'),settled);
  assert.equal(app.report(owner,'billing').paidMinor,0);
});

test('A paid legacy appointment without a visit cannot silently disappear from settlement',()=>{
  const {app,send}=fixture();
  app.prepare(owner,{...snapshot,kind:'appointment'});
  app.bind(owner,'sale','pi_legacy');
  send('connect',{...appointmentEvent('legacy','sale',2499),account:'acct_A'});
  const report=app.report(owner,'connect');
  assert.deepEqual(report.settlement,{charges:1,unresolved:1,feeMinor:null,netSettlementMinor:null});
  assert.deepEqual(report.exceptions,[{reference:'sale',kind:'appointment',reason:'missing_visit'}]);
  assert.equal(report.appointments.netSettlementMinor,null);
  assert.equal(report.shop.netSettlementMinor,0);
});

test('One successful charge cannot fund both a Shop sale and an appointment across workers',t=>{
  const {open,deliver}=diskFixture(t),app=open(true);
  const {reference}=app.prepareAppointment(owner,visit,'deposit');
  app.prepare(owner,{...snapshot,amountMinor:1500});
  const first=appointmentEvent('shop','sale',1500);
  first.data.object.latest_charge='ch_shared';
  const second=appointmentEvent('visit',reference,1500);
  second.data.object.latest_charge='ch_shared';
  assert.equal(deliver(app,first),'queued');
  const worker=open();
  assert.throws(()=>deliver(worker,second));
  assert.equal(worker.report(owner,'connect').awaitingBinding,1);
  worker.bind(owner,reference,'pi_visit');
  assert.throws(()=>deliver(app,second));
  app.bind(owner,'sale','pi_shop');
  assert.throws(()=>deliver(open(),second));
  assert.equal(app.report(owner,'connect').paidMinor,1500);
  assert.equal(worker.reconcileAppointment(owner,visit).servicePaidMinor,0);
  second.data.object.latest_charge='ch_distinct';
  assert.equal(deliver(app,second),'paid');
  assert.equal(deliver(worker,second),'duplicate');
  assert.equal(open().report(owner,'connect').paidMinor,3000);
});

test('Already settled legacy duplicate charges block misleading totals and refunds but preserve Billing',t=>{
  const {file,storage,config,open,deliver}=diskFixture(t),app=open(true);
  app.billing(owner,'subscribe');
  const {reference}=app.prepareAppointment(owner,visit,'deposit');
  app.prepare(owner,{...snapshot,amountMinor:1500});
  for(const [id,part] of [[reference,'visit'],['sale','shop']]){
    app.bind(owner,id,'pi_'+part);
    const paid=appointmentEvent(part,id,1500);
    paid.data.object.latest_charge='ch_'+part;
    deliver(app,paid);
  }
  legacyPaymentState({file,storage,config},state=>{
    state.jobs.get('connect:sale').paidCharge='ch_visit';
  });
  const worker=open();
  assert.throws(()=>worker.report(owner,'connect'),/Duplicate settled charge/);
  assert.throws(()=>app.refund(owner,'sale'));
  assert.throws(()=>worker.refund(owner,reference));
  assert.equal(app.reconcileAppointment(owner,visit).reviewRequired,true);
  assert.equal(app.reconcileAppointment(owner,visit).parts.deposit.status,'intent_mismatch');
  assert.equal(worker.report(owner,'billing').history.length,1);
});

test('A settled deposit cannot stand in for a visit with an unmatched balance',t=>{
  const {open,deliver}=diskFixture(t),app=open(true);
  const read=()=>open().reconcileAppointment(owner,visit);
  const {reference}=app.prepareAppointment(owner,visit,'deposit');
  app.bind(owner,reference,'pi_deposit');
  deliver(app,appointmentEvent('deposit',reference,1500));
  deliver(app,{id:'posted',type:'fixture.appointment_statement',data:{object:{
    id:'txn_dep',payment_intent:'pi_deposit',currency:'gbp',amount:1500,refunded:0,
    fee:40,net:1460,metadata:{reference}}}});
  assert.equal(read().appointmentNetSettlementMinor,1460);
  const balance=app.prepareAppointment(owner,visit,'balance');
  assert.equal(deliver(app,appointmentEvent('unexpected',balance.reference,5000)),'queued');
  const checkHeld=()=>{
    const report=read();
    assert.deepEqual(report.unreconciledParts,['balance']);
    const totals=app.report(owner,'connect');
    assert.equal(totals.appointments.netSettlementMinor,null);
    assert.equal(totals.appointments.feeMinor,null);
    assert.equal(totals.appointments.paidParts,1);
    assert.equal(totals.shop.netSettlementMinor,0);
    assert.equal(report.appointmentFeeMinor,null);
    assert.equal(report.appointmentNetSettlementMinor,null);
    assert.equal(report.servicePaidMinor,1500);
    assert.equal(report.reviewRequired,true);
  };
  checkHeld();
  app.bind(owner,balance.reference,'pi_balance');
  assert.equal(read().parts.balance.status,'intent_mismatch');
  checkHeld();
});

test('An unbound Shop delivery withholds only Shop and combined settlement until confirmed failure',t=>{
  const {open,deliver}=diskFixture(t),app=open(true);
  app.prepare(owner,snapshot);
  app.bind(owner,'sale','pi_shop');
  deliver(app,appointmentEvent('shop','sale',2499));
  deliver(app,{id:'posted',type:'fixture.shop_statement',data:{object:{
    id:'txn_sale',payment_intent:'pi_shop',currency:'gbp',amount:2499,refunded:0,
    fee:50,net:2449,metadata:{reference:'sale'}}}});
  app.prepare(owner,{...snapshot,id:'other'});
  const read=()=>open().report(owner,'connect');
  assert.equal(read().shop.netSettlementMinor,2449);
  deliver(app,appointmentEvent('other','other',2499,false));
  const held=read();
  assert.equal(held.shop.netSettlementMinor,null);
  assert.equal(held.shop.feeMinor,null);
  assert.equal(held.shop.paidOrders,1);
  assert.equal(held.shop.missingStatements,0);
  assert.equal(held.appointments.netSettlementMinor,0);
  assert.equal(held.settlement.netSettlementMinor,null);
  app.bind(owner,'other','pi_other');
  assert.equal(read().shop.netSettlementMinor,2449);
  assert.equal(read().settlement.netSettlementMinor,2449);
});

test('Only a cycle invoice can explicitly identify a Premium renewal or retry',()=>{
  const {app,send}=fixture();
  app.billing(owner,'subscribe');
  app.prepare(owner,{...snapshot,id:'renewal',kind:'invoice',subscription:'sub_A'});
  const report=()=>app.report(owner,'billing');
  for(const paid of [false,true]){
    const deliver=billing_reason=>send('billing',{id:paid?'collected':'retry',
      type:paid?'invoice.paid':'invoice.payment_failed',data:{object:{
        id:'renewal',customer:'cus_A',subscription:'sub_A',amount_due:2499,currency:'gbp',
        paid,amount_paid:paid?2499:0,billing_reason}}});
    const before=report();
    for(const reason of ['manual','subscription_create','subscription_update','subscription_threshold',
        'upcoming',null,1,'']){
      assert.throws(()=>deliver(reason));
      assert.deepEqual(report(),before);
    }
    assert.equal(deliver('subscription_cycle'),paid?'paid':'failed');
    assert.equal(deliver('subscription_cycle'),'duplicate');
  }
  assert.equal(report().paidMinor,2499);
  assert.equal(app.report(owner,'connect').paidMinor,0);
});

test('Premium access starts at the recorded instant and ends at the 30-day trial boundary',()=>{
  const {startTrial,statusAt,cancel,simulateRenewal}=require('../commercial/subscription-lifecycle.cjs');
  const {entitlement,requireEntitlement}=require('../commercial/subscription-entitlements.cjs');
  const {subscriptionView}=require('../commercial/subscription-view.cjs');
  const start=Date.UTC(2027,2,15,9,30),end=start+30*86400000;
  const trial=startTrial(null,'A',start);
  assert.equal(trial.endsAt,end);
  const active={...trial,status:'active',endsAt:end+86400000};
  for(const plan of [trial,active]){
    const before=entitlement(plan,'A',start-1);
    assert.equal(before.commercialAccess,false);
    assert.equal(before.liveBillingEnabled,false);
    assert.equal(before.deleteCustomerData,false);
    assert.throws(()=>requireEntitlement(plan,'A',start-1));
    assert.equal(cancel(plan,start-1),plan);
    assert.equal(subscriptionView(plan,start-1).canPreviewCancel,false);
    assert.equal(requireEntitlement(plan,'A',start).commercialAccess,true);
    assert.equal(requireEntitlement(plan,'A',plan.endsAt-1).commercialAccess,true);
    assert.equal(statusAt(plan,plan.endsAt),'expired');
    assert.throws(()=>requireEntitlement(plan,'A',plan.endsAt));
  }
  assert.throws(()=>simulateRenewal(active,start-1,active.endsAt+1));
  assert.equal(subscriptionView(trial,start).daysRemaining,30);
  assert.equal(subscriptionView(trial,end-1).daysRemaining,1);
  const scheduled=cancel(trial,end-1);
  assert.equal(statusAt(scheduled,end-1),'trial');
  assert.equal(statusAt(scheduled,end),'cancelled');
  assert.equal(startTrial(scheduled,'A',end+1),scheduled);
  for(const at of [start,end]){
    assert.equal(entitlement({...trial,endsAt:end+1},'A',at).commercialAccess,false);
  }
  const shortened={...trial,endsAt:end-1};
  assert.equal(statusAt(shortened,end-2),'trial');
  assert.equal(statusAt(shortened,end-1),'expired');
  for(const startedAt of [undefined,null,'later',-1,0.5]){
    assert.throws(()=>requireEntitlement({...trial,startedAt},'A',start));
  }
});

test('A lost cancellation response can be retried without rewriting a scheduled subscription',async()=>{
  const {createContinuityHandler}=require('../commercial/subscription-continuity.cjs');
  const {startTrial}=require('../commercial/subscription-lifecycle.cjs');
  for(const status of ['trial','active']){
    let now=1800000000000,writes=0;
    let record={...startTrial(null,'A',now),status};
    const end=record.endsAt;
    const db={
      collection:name=>({doc:id=>name+'/'+id}),
      runTransaction:fn=>fn({
        get:async path=>({exists:true,data:()=>path==='businesses/A'?{ownerUid:'owner'}:structuredClone(record)}),
        set(path,value){
          assert.equal(path,'commercialSubscriptions/A');
          record=structuredClone(value);
          writes++;
        }
      })
    };
    const request=(uid='owner',action='cancel')=>createContinuityHandler({
      db,clock:()=>now,verifyIdToken:async (identity,revoked)=>{
        assert.equal(revoked,true);
        return {uid:identity,email_verified:true};
      }
    })({businessId:'A',action,authorization:'Bearer '+uid});
    await assert.rejects(request('other'),/Forbidden/);
    assert.equal(writes,0);
    await request(); // Discard the first response and retry with a new handler.
    assert.equal(writes,1);
    now=end-1;
    const expected={status,endsAt:end,cancelAtEnd:true,historyAccessPolicy:'retain',liveBillingEnabled:false};
    assert.deepEqual(await request(),expected);
    assert.deepEqual(await request('owner','status'),expected);
    await assert.rejects(request('other'),/Forbidden/);
    now=end;
    assert.deepEqual(await request(),{...expected,status:'cancelled'});
    assert.equal(writes,1);
  }
});

test('Trial activation retries return the effective status without extending the original period',async()=>{
  const {createTrialHandler}=require('../commercial/subscription-endpoint.cjs');
  const start=Date.UTC(2026,11,20),end=start+30*86400000;
  let now=start,delay=0,record,creates=0;
  const db={
    collection:name=>({doc:id=>name+'/'+id}),
    runTransaction:async fn=>{
      const result=await fn({
        get:async path=>path==='businesses/A'?{exists:true,data:()=>({ownerUid:'owner'})}:
          {exists:!!record,data:()=>structuredClone(record)},
        create(path,value){
          assert.equal(path,'commercialSubscriptions/A');
          assert.equal(record,undefined);
          record=structuredClone(value);
          creates++;
        }
      });
      now+=delay;
      return result;
    }
  };
  const handle=createTrialHandler({db,clock:()=>now,verifyIdToken:async uid=>({uid,email_verified:true})});
  const request=(uid='owner')=>handle({authorization:'Bearer '+uid,body:{businessId:'A'}});
  const original=await request();
  assert.deepEqual(original,{businessId:'A',status:'trial',startedAt:start,endsAt:end,cancelAtEnd:false});
  now=end-1;
  assert.deepEqual(await request(),original);
  delay=1;
  assert.deepEqual(await request(),{...original,status:'expired'});
  assert.deepEqual(record,original);
  for(const status of ['trial','active']){
    record={...original,status,cancelAtEnd:true};
    const before=structuredClone(record);
    assert.deepEqual(await request(),{...original,cancelAtEnd:true,status:'cancelled'});
    assert.deepEqual(record,before);
  }
  await assert.rejects(request('other'),/Forbidden/);
  assert.equal(creates,1);
});

test('Commercial guard discards staged changes if access ends during work or a transaction retry',async()=>{
  const {createCommercialGuard}=require('../commercial/subscription-enforcement.cjs');
  const {startTrial}=require('../commercial/subscription-lifecycle.cjs');
  const trial=startTrial(null,'A',1800000000000);
  for(const status of ['trial','active']){
    const record={...trial,status,cancelAtEnd:true};
    const committed=[];
    let now=record.endsAt-2,retry=false,calls=0;
    const db={
      collection:name=>({doc:id=>name+'/'+id}),
      async runTransaction(work){
        for(;;){
          const staged=[];
          const result=await work({
            get:async path=>({exists:true,data:()=>path==='businesses/A'?{ownerUid:'owner'}:structuredClone(record)}),
            create:(key,value)=>staged.push([key,value])
          });
          if(retry){retry=false;now=record.endsAt;continue;}
          committed.push(...staged);
          return result;
        }
      }
    };
    const guard=createCommercialGuard({db,verifyIdToken:async uid=>({uid,email_verified:true}),clock:()=>now});
    const run=(finish,uid='owner')=>guard({authorization:'Bearer '+uid,businessId:'A'},async(tx,context)=>{
      calls++;
      assert.deepEqual(context,{uid:'owner',businessId:'A',status});
      tx.create('synthetic',status);
      await Promise.resolve();
      now=finish;
      return 'confirmed';
    });
    await assert.rejects(run(record.endsAt),/Subscription required/);
    assert.deepEqual(committed,[]);
    now=record.endsAt-2;
    retry=true;
    await assert.rejects(run(record.endsAt-1),/Subscription required/);
    assert.equal(calls,2);
    assert.deepEqual(committed,[]);
    now=record.endsAt-2;
    await assert.rejects(run(now,'other'),/Forbidden/);
    assert.equal(await run(record.endsAt-1),'confirmed');
    assert.equal(calls,3);
    assert.deepEqual(committed,[['synthetic',status]]);
  }
});

test('The 30-day trial starts on the successful creation attempt and concurrent activation keeps the winner',async()=>{
  const {createTrialHandler}=require('../commercial/subscription-endpoint.cjs');
  const {activateTrial}=require('../commercial/subscription-storage.cjs');
  const {startTrial}=require('../commercial/subscription-lifecycle.cjs');
  const start=Date.UTC(2027,0,1);
  for(const concurrent of [false,true]){
    let now=start,stored,attempts=0,commits=0;
    const db={
      collection:name=>({doc:id=>name+'/'+id}),
      async runTransaction(work){
        for(;;){
          attempts++;
          let proposed;
          const result=await work({
            get:async path=>{
              if(path==='businesses/A')return {exists:true,data:()=>({ownerUid:'owner'})};
              assert.equal(path,'commercialSubscriptions/A');
              now+=500;
              return {exists:!!stored,data:()=>structuredClone(stored)};
            },
            create:(path,value)=>{
              assert.equal(path,'commercialSubscriptions/A');
              assert.equal(stored,undefined);
              proposed=value;
            }
          });
          if(attempts===1){
            assert.ok(proposed);
            now+=1000;
            if(concurrent)stored=startTrial(null,'A',now);
            continue;
          }
          if(proposed){stored=proposed;commits++;}
          return result;
        }
      }
    };
    const handle=createTrialHandler({db,clock:()=>now,verifyIdToken:async()=>({uid:'owner',email_verified:true})});
    const result=await handle({authorization:'Bearer synthetic',body:{businessId:'A'}});
    const expected=startTrial(null,'A',start+(concurrent?1500:2000));
    assert.deepEqual(result,expected);
    assert.deepEqual(stored,expected);
    assert.deepEqual(await activateTrial(db,'owner','A',now),expected);
    assert.equal(commits,concurrent?0:1);
  }
});

test('Premium validates event chronology separately from the signature replay window',()=>{
  const {app,send,now}=fixture();
  const signed=now/1000;
  app.billing(owner,'subscribe');
  app.prepare(owner,{...snapshot,id:'delayed',kind:'invoice',subscription:'sub_A'});
  const report=()=>app.report(owner,'billing');
  for(const paid of [false,true]){
    const created=signed-(paid?3600:7200);
    const times={finalized_at:signed-7600,paid_at:paid?created:null};
    const event={id:paid?'collected':'declined',created,type:paid?'invoice.paid':'invoice.payment_failed',
      data:{object:{id:'delayed',subscription:'sub_A',customer:'cus_A',amount_due:2499,currency:'gbp',
        amount_paid:paid?2499:0,paid,status_transitions:times}}};
    const before=report();
    for(const invalid of [null,-1,0,String(created),created+0.5,signed+1]){
      assert.throws(()=>send('billing',{...event,created:invalid}));
    }
    const later=paid?{paid_at:created+1}:{finalized_at:created+1};
    assert.throws(()=>send('billing',{...event,data:{object:{...event.data.object,
      status_transitions:{...times,...later}}}}));
    for(const offset of [-301,301])assert.throws(()=>send('billing',event,offset));
    assert.deepEqual(report(),before);
    // An older event may arrive in a fresh, correctly signed delivery.
    assert.equal(send('billing',event,-300),paid?'paid':'failed');
    assert.equal(send('billing',event,300),'duplicate');
    assert.throws(()=>send('billing',event,-301));
  }
  assert.equal(report().paidMinor,2499);
  assert.equal(report().collections.recoveredInvoices,1);
});

test('Premium rejects impossible invoice creation times without consuming a corrected retry',()=>{
  const {app,send,now}=fixture();
  const signed=now/1000,created=signed-7200;
  app.billing(owner,'subscribe');
  app.prepare(owner,{...snapshot,kind:'invoice',subscription:'sub_A'});
  const separate=app.report(owner,'connect');
  for(const paid of [false,true]){
    const obj={id:snapshot.id,customer:'cus_A',subscription:'sub_A',currency:'gbp',
      created,amount_due:2499,amount_paid:paid?2499:0,paid,
      status_transitions:{finalized_at:created,paid_at:paid?created+120:null}};
    const post=(patch,meta={created:created+180})=>send('billing',{
      id:paid?'evt_correct_paid':'evt_correct_failed',...meta,
      type:paid?'invoice.paid':'invoice.payment_failed',data:{object:{...obj,...patch}}});
    const before=app.report(owner,'billing');
    for(const invalid of [null,0,-1,String(created),created+0.5,created+1]){
      assert.throws(()=>post({created:invalid}),/Rejected simulation/);
    }
    // Without an event timestamp the signature is still an upper bound.
    const future=paid?{paid_at:signed+1}:{finalized_at:signed+1};
    assert.throws(()=>post({status_transitions:{...obj.status_transitions,...future}},{}),/Rejected simulation/);
    for(const marked of [created-1,created+121,created+181,'invalid',...(paid?[]:[created])]){
      assert.throws(()=>post({status_transitions:{...obj.status_transitions,marked_uncollectible_at:marked}}),
        /Rejected simulation/);
    }
    const withoutTimes={status_transitions:undefined};
    assert.throws(()=>post({...withoutTimes,created:created+181}),/Rejected simulation/);
    assert.throws(()=>post({...withoutTimes,created:signed+1},{}),/Rejected simulation/);
    if(!paid)assert.throws(()=>post({...withoutTimes,next_payment_attempt:created-1}),/Rejected simulation/);
    assert.deepEqual(app.report(owner,'billing'),before);
    const corrected=paid?{status_transitions:{...obj.status_transitions,marked_uncollectible_at:created+60}}:{};
    assert.equal(post(corrected),paid?'paid':'failed');
    assert.equal(post(corrected),'duplicate');
  }
  assert.equal(app.report(owner,'billing').paidMinor,2499);
  assert.equal(app.report(owner,'billing').collections.recoveredInvoices,1);
  assert.deepEqual(app.report(owner,'connect'),separate);
});

test('A Premium invoice with credits or a different total cannot settle an exact monthly collection',()=>{
  const {app,send}=fixture();
  app.billing(owner,'subscribe');
  app.prepare(owner,{...snapshot,kind:'invoice',subscription:'sub_A'});
  const read=()=>app.report(owner,'billing');
  for(const paid of [false,true]){
    const invoice={id:snapshot.id,customer:'cus_A',subscription:'sub_A',currency:'gbp',
      billing_reason:'subscription_cycle',total:2499,amount_due:2499,paid,amount_paid:paid?2499:0,
      starting_balance:0,ending_balance:0,pre_payment_credit_notes_amount:0,post_payment_credit_notes_amount:0};
    const post=patch=>send('billing',{id:paid?'recovery':'failed',type:paid?'invoice.paid':'invoice.payment_failed',
      data:{object:{...invoice,...patch}}});
    const before=read();
    for(const patch of [{total:2500,starting_balance:-1},{total:2498,starting_balance:1},
        {total:0},{total:null},{total:'2499'},{starting_balance:1},{ending_balance:-1},
        {pre_payment_credit_notes_amount:1},{post_payment_credit_notes_amount:1},
        {pre_payment_credit_notes_amount:'0'},{post_payment_credit_notes_amount:null}]){
      assert.throws(()=>post(patch),/Rejected simulation/);
      assert.deepEqual(read(),before);
    }
    assert.equal(post({}),paid?'paid':'failed');
    assert.equal(post({}),'duplicate');
  }
  assert.equal(read().collections.recoveredMinor,2499);
  assert.equal(read().paidMinor,2499);
  assert.equal(app.report(owner,'connect').paidMinor,0);
});

function legacyPaymentState({file,storage,config},change){
  // Recreate an authenticated old fixture using only this test's temporary key.
  const {DatabaseSync}=require('node:sqlite');
  const {serialize,deserialize}=require('node:v8');
  const db=new DatabaseSync(file);
  try{
    const state=deserialize(Buffer.from(db.prepare('SELECT payload FROM fixture WHERE id=1').get().payload));
    change(state);
    const payload=serialize(state);
    const scope=JSON.stringify(['boustio-fixture-v1',config.businessId,config.owner,config.account,config.customer]);
    const mac=createHmac('sha256',storage).update(scope).update(payload).digest();
    db.prepare('UPDATE fixture SET payload=?,mac=? WHERE id=1').run(payload,mac);
  }finally{db.close();}
}

test('An outstanding legacy Shop claim holds a matching deposit in both settlement views',t=>{
  const fixture=diskFixture(t),{open,deliver}=fixture,app=open(true);
  const {reference}=app.prepareAppointment(owner,visit,'deposit');
  app.bind(owner,reference,'pi_deposit');
  const deposit=appointmentEvent('deposit',reference,1500);
  deposit.data.object.latest_charge='ch_dep';
  deliver(app,deposit);
  deliver(app,{id:'posted',type:'fixture.appointment_statement',data:{object:{
    id:'txn_dep',payment_intent:'pi_deposit',currency:'gbp',amount:1500,refunded:0,
    fee:40,net:1460,metadata:{reference}}}});
  app.prepare(owner,{...snapshot,amountMinor:1500});
  const early=appointmentEvent('shop','sale',1500);
  early.data.object.latest_charge='ch_shop';
  assert.equal(deliver(app,early),'queued');
  assert.equal(app.report(owner,'connect').appointments.netSettlementMinor,1460);
  legacyPaymentState(fixture,state=>{
    state.jobs.get('connect:sale').inbox[0].paidCharge='ch_dep';
  });
  const worker=open();
  assert.equal(worker.reconcileAppointment(owner,visit).appointmentNetSettlementMinor,null);
  assert.throws(()=>worker.refund(owner,reference));
  const report=app.report(owner,'connect');
  assert.equal(report.appointments.netSettlementMinor,null);
  assert.equal(report.appointments.feeMinor,null);
  assert.equal(report.refundableMinor,0);
  assert.equal(report.settlement.unresolved,2);
  assert.deepEqual(report.exceptions,[
    {reference,kind:'deposit',reason:'intent_mismatch'},
    {reference:'sale',kind:'shop',reason:'awaiting_binding'}
  ]);
  assert.equal(worker.report(owner,'billing').paidMinor,0);
  // Binding isolates the conflicting Shop evidence from the original charge.
  worker.bind(owner,'sale','pi_shop');
  const resolved=app.report(owner,'connect');
  assert.equal(resolved.appointments.netSettlementMinor,1460);
  assert.equal(resolved.refundableMinor,1500);
  assert.equal(resolved.settlement.unresolved,1);
  assert.deepEqual(resolved.exceptions,[{reference:'sale',kind:'shop',reason:'intent_mismatch'}]);
  assert.equal(worker.reconcileAppointment(owner,visit).appointmentNetSettlementMinor,1460);
});

test('Expanded charge adjustments cannot silently become a fully refundable Shop payment',()=>{
  for(const early of [true,false])for(const expanded of [false,true]){
    const {app,send}=fixture();
    app.prepare(owner,snapshot);
    if(!early)app.bind(owner,'sale','pi_A');
    const charge={object:'charge',id:'ch_A',payment_intent:'pi_A',livemode:false,currency:'gbp',
      amount:2499,amount_captured:2499,paid:true,captured:true,status:'succeeded',
      refunded:false,amount_refunded:0,disputed:false,dispute:null};
    const post=patch=>send('connect',{id:'payment',account:'acct_A',type:'payment_intent.succeeded',
      data:{object:{id:'pi_A',currency:'gbp',metadata:{reference:'sale'},amount:2499,
        status:'succeeded',amount_received:2499,latest_charge:{...charge,...patch}}}});
    const read=()=>app.report(owner,'connect');
    const before=read();
    const empty={object:'list',data:[],has_more:false};
    for(const patch of [{refunds:{...empty,data:[{id:'re_pending',status:'pending',amount:500}]}},
        {refunds:{...empty,has_more:true}},{refunds:{...empty,total_count:1}},
        {refunds:{data:[]}},{refunds:null},{refunds:[]},{amount_refunded:1},{amount_refunded:-1},{amount_refunded:'0'},
        {refunded:true,amount_refunded:2499},{refunded:'false'},{disputed:true},
        {disputed:0},{dispute:'dp_fixture'},{dispute:{id:'dp_fixture'}}]){
      assert.throws(()=>post(patch),/Rejected simulation/);
      assert.deepEqual(read(),before);
      assert.throws(()=>app.refund(owner,'sale'));
    }
    const accepted=expanded?{refunds:empty}:{};
    assert.equal(post(accepted),early?'queued':'paid');
    if(early)app.bind(owner,'sale','pi_A');
    assert.equal(post(accepted),'duplicate');
    assert.equal(read().refundableMinor,2499);
    assert.equal(read().paidMinor,2499);
    assert.equal(read().refundedMinor,0);
    assert.equal(app.report(owner,'billing').paidMinor,0);
  }
});

function premiumEnvelope(billingSecret,signed,customer,paid){
  const created=signed-86400;
  const object={id:'renewal',customer,created,amount_due:2499,amount_paid:paid?2499:0,
    currency:'gbp',paid,attempt_count:paid?2:1,
    status_transitions:{finalized_at:created+30,paid_at:paid?created+3600:null}};
  const raw=Buffer.from(JSON.stringify({livemode:false,id:(paid?'paid_':'fail_')+customer,
    created:created+(paid?3600:60),type:paid?'invoice.paid':'invoice.payment_failed',data:{object}}));
  const mac=createHmac('sha256',billingSecret).update(signed+'.').update(raw).digest('hex');
  return {raw,header:'t='+signed+',v1='+mac};
}

function premiumWaveDelivery(billingSecret,signed){
  return function deliver({app},customer,paid){
    const {raw,header}=premiumEnvelope(billingSecret,signed,customer,paid);
    return app.receive('billing',raw,header);
  };
}

test('competing Premium workers recover one failed invoice exactly once',{timeout:30000},async t=>{
  const {Worker}=require('node:worker_threads');
  const {once}=require('node:events');
  const {file,open,config,storage}=diskFixture(t);
  const {clock,...options}=config;
  const signed=clock()/1000;
  const deliver=premiumWaveDelivery(config.billingSecret,signed);
  const app=open(true);
  app.billing(owner,'subscribe');
  app.prepare(owner,{...snapshot,kind:'invoice',id:'renewal'});
  assert.equal(deliver({app},config.customer,false),'failed');

  // Each worker opens its own connection before any delivery starts.
  const workers=[true,false,true,true].map(paid=>new Worker(`
    const {workerData:data,parentPort}=require('node:worker_threads');
    const {persistentSimulation}=require(data.module);
    const config={...data.options,clock:()=>data.signed*1000};
    for(const field of ['billingSecret','connectSecret'])config[field]=Buffer.from(config[field]);
    const ledger=persistentSimulation(config,data.file,Buffer.from(data.storage));
    parentPort.once('message',()=>{
      try{
        parentPort.postMessage(ledger.receive('billing',Buffer.from(data.raw),data.header));
      }finally{ledger.close();}
    });
    parentPort.postMessage('ready');
  `,{eval:true,workerData:{file,options,storage,signed,module:require.resolve('../commercial/stripe-simulation.cjs'),
    ...premiumEnvelope(config.billingSecret,signed,config.customer,paid)}}));
  try{
    await Promise.all(workers.map(async worker=>assert.deepEqual(await once(worker,'message'),['ready'])));
    const replies=workers.map(async worker=>{
      const [[status],[code]]=await Promise.all([once(worker,'message'),once(worker,'exit')]);
      assert.equal(code,0);
      return status;
    });
    for(const worker of workers)worker.postMessage('start');
    assert.deepEqual((await Promise.all(replies)).sort(),['duplicate','duplicate','duplicate','paid']);
  }finally{await Promise.all(workers.map(worker=>worker.terminate()));}
  const recovered=open();
  const report=recovered.report(owner,'billing');
  assert.equal(report.paidMinor,2499);
  assert.equal(report.collections.recoveredInvoices,1);
  assert.equal(report.collections.failedInvoices,0);
  assert.equal(recovered.report(owner,'connect').paidMinor,0);
  assert.equal(deliver({app:recovered},config.customer,true),'duplicate');
});

test('Delayed Premium deliveries recover once for each of 1000 isolated subscribers',()=>{
  // Separate in-memory tenants, common simulated platform signer. This tests
  // delivery correctness in waves, not network throughput or provider capacity.
  const billingSecret=randomBytes(32),connectSecret=randomBytes(32);
  const signed=1800000000;
  const tenants=Array.from({length:1000},(_,i)=>{
    const businessId='practice_'+i,uid='owner_'+i,customer='cus_'+i;
    const actor={businessId,uid,active:true};
    const app=simulation({businessId,owner:uid,customer,account:'acct_'+i,
      billingSecret,connectSecret,clock:()=>signed*1000});
    app.billing(actor,'subscribe');
    app.prepare(actor,{...snapshot,businessId,kind:'invoice',id:'renewal'});
    return {app,actor,customer};
  });
  const deliver=premiumWaveDelivery(billingSecret,signed);
  for(const tenant of tenants)assert.equal(deliver(tenant,tenant.customer,false),'failed');
  for(const [i,tenant] of tenants.entries()){
    const other=tenants[(i+1)%tenants.length];
    assert.throws(()=>deliver(tenant,other.customer,true),/Rejected simulation/);
    assert.equal(tenant.app.report(tenant.actor,'billing').paidMinor,0);
    assert.equal(deliver(tenant,tenant.customer,true),'paid');
  }
  for(const tenant of tenants){
    assert.equal(deliver(tenant,tenant.customer,true),'duplicate');
    const report=tenant.app.report(tenant.actor,'billing');
    assert.equal(report.paidMinor,2499);
    assert.equal(report.collections.recoveredInvoices,1);
    assert.equal(tenant.app.report(tenant.actor,'connect').paidMinor,0);
  }
});

test('1000 isolated Premium ledgers reconcile failed and replayed invoices after restart',t=>{
  // Sequential, disk-backed correctness check only. Keep open handles bounded.
  const dir=fs.mkdtempSync(path.join(require('node:os').tmpdir(),'boustio-restart-'));
  t.after(()=>fs.rmSync(dir,{recursive:true,force:true}));
  const billingSecret=randomBytes(32),connectSecret=randomBytes(32),signed=1800000000;
  const deliver=premiumWaveDelivery(billingSecret,signed);
  const tenants=Array.from({length:1000},(_,i)=>{
    const businessId='practice_'+i,uid='owner_'+i,customer='cus_'+i;
    const config={businessId,owner:uid,customer,account:'acct_'+i,
      billingSecret,connectSecret,clock:()=>signed*1000};
    const key=randomBytes(32),file=path.join(dir,businessId+'.db');
    return {actor:{businessId,uid,active:true},customer,open:(create=false)=>
      persistentSimulation(config,file,key,{create})};
  });
  for(const {open,actor,customer} of tenants){
    const app=open(true);
    try{
      app.billing(actor,'subscribe');
      app.prepare(actor,{...snapshot,businessId:actor.businessId,kind:'invoice',id:'renewal'});
      assert.equal(deliver({app},customer,false),'failed');
    }finally{app.close();}
  }
  for(const [i,{open,actor,customer}] of tenants.entries()){
    const app=open();
    try{
      assert.equal(app.report(actor,'billing').collections.failedMinor,2499);
      const peer=open();
      try{
        assert.throws(()=>deliver({app:peer},tenants[(i+1)%tenants.length].customer,true),/Rejected simulation/);
        assert.equal(deliver({app},customer,true),'paid');
        assert.equal(deliver({app:peer},customer,true),'duplicate');
      }finally{peer.close();}
    }finally{app.close();}
  }
  for(const {open,actor,customer} of tenants.reverse()){
    const app=open();
    try{
      assert.equal(deliver({app},customer,false),'duplicate');
      const report=app.report(actor,'billing');
      assert.equal(report.paidMinor,2499);
      assert.equal(report.collections.failedMinor,0);
      assert.equal(report.collections.recoveredInvoices,1);
      assert.equal(report.collections.recoveredMinor,2499);
      assert.equal(app.report(actor,'connect').paidMinor,0);
    }finally{app.close();}
  }
});

test('Premium retry retains invoice creation and finalisation across restart and sparse deliveries',t=>{
  const {config,open}=diskFixture(t);
  const worker=open(true);
  worker.billing(owner,'subscribe');
  worker.prepare(owner,{...snapshot,kind:'invoice',subscription:'sub_A'});
  const created=1799999000,finalized_at=created+30;
  function deliver(app,id,paid,fields={},when=created+180){
    const object={id:snapshot.id,customer:'cus_A',currency:'gbp',subscription:'sub_A',
      amount_due:2499,amount_paid:paid?2499:0,paid,...fields};
    const raw=Buffer.from(JSON.stringify({livemode:false,id,created:when,data:{object},
      type:paid?'invoice.paid':'invoice.payment_failed'}));
    const mac=createHmac('sha256',config.billingSecret).update('1800000000.').update(raw).digest('hex');
    return app.receive('billing',raw,'t=1800000000,v1='+mac);
  }
  assert.equal(deliver(worker,'declined',false,{created,attempt_count:2,status_transitions:{finalized_at}}),'failed');
  const retry=open();
  assert.equal(deliver(retry,'delayed',false,{attempt_count:1}),'failed');
  assert.equal(deliver(retry,'again',false),'failed');
  const before=worker.report(owner,'billing');
  const paid_at=created+90;
  const recovered=open();
  for(const patch of [{attempt_count:1},{created:created-1},{created:created+1},
    {status_transitions:{finalized_at:finalized_at+1,paid_at}}]){
    assert.throws(()=>deliver(recovered,'paid',true,patch),/Rejected simulation/);
  }
  assert.throws(()=>deliver(worker,'late',false,{next_payment_attempt:finalized_at-1}),/Rejected simulation/);
  assert.throws(()=>deliver(worker,'paid',true,{},finalized_at-1),/Rejected simulation/);
  assert.deepEqual(recovered.report(owner,'billing'),before);
  const corrected={created,attempt_count:3,status_transitions:{finalized_at,paid_at}};
  assert.equal(deliver(recovered,'paid',true,corrected),'paid');
  assert.equal(deliver(worker,'paid',true,corrected),'duplicate');
  const report=open().report(owner,'billing');
  assert.equal(report.paidMinor,2499);
  assert.equal(report.collections.recoveredInvoices,1);
  assert.equal(worker.report(owner,'connect').history.length,0);
});

test('an earlier sparse failure bounds invoice dates across a restart',t=>{
  const {config,open}=diskFixture(t);
  const app=open(true);
  app.billing(owner,'subscribe');
  app.prepare(owner,{...snapshot,kind:'invoice'});
  function send(ledger,id,created,paid,fields={}){
    const object={id:snapshot.id,customer:config.customer,currency:'gbp',amount_due:2499,
      amount_paid:paid?2499:0,paid,...fields};
    const raw=Buffer.from(JSON.stringify({livemode:false,id,created,data:{object},
      type:paid?'invoice.paid':'invoice.payment_failed'}));
    const mac=createHmac('sha256',config.billingSecret).update('1800000000.').update(raw).digest('hex');
    return ledger.receive('billing',raw,'t=1800000000,v1='+mac);
  }
  const first=1799999000;
  assert.equal(send(app,'later',first+60,false),'failed');
  assert.equal(send(app,'earlier',first,false),'failed');
  const retry=open(),before=retry.report(owner,'billing');
  for(const fields of [{created:first+1},
      {created:first-60,status_transitions:{finalized_at:first+1,paid_at:first+90}}]){
    assert.throws(()=>send(retry,'recovery',first+120,true,fields),/Rejected simulation/);
    assert.deepEqual(app.report(owner,'billing'),before);
  }
  const corrected={created:first-60,status_transitions:{finalized_at:first,paid_at:first+90}};
  assert.equal(send(retry,'recovery',first+120,true,corrected),'paid');
  assert.equal(send(app,'recovery',first+120,true,corrected),'duplicate');
  assert.equal(open().report(owner,'billing').collections.recoveredMinor,2499);
});

for(const delay of [0,30])test(`undated failure bounds invoice creation after restart (retry delay ${delay}s)`,t=>{
  const {config,open}=diskFixture(t);
  const app=open(true);
  app.billing(owner,'subscribe');
  app.prepare(owner,{...snapshot,kind:'invoice'});
  function deliver(ledger,paid,signedAt,created,next_payment_attempt){
    const object={id:snapshot.id,customer:config.customer,currency:'gbp',amount_due:2499,
      amount_paid:paid?2499:0,paid,created,next_payment_attempt};
    const raw=Buffer.from(JSON.stringify({livemode:false,id:paid?'resolved':'failed',data:{object},
      type:paid?'invoice.paid':'invoice.payment_failed'}));
    const mac=createHmac('sha256',config.billingSecret).update(signedAt+'.').update(raw).digest('hex');
    return ledger.receive('billing',raw,'t='+signedAt+',v1='+mac);
  }
  const failure=1799999900;
  // Delivery was delayed beyond the scheduled retry.
  const scheduled=failure-delay;
  assert.equal(deliver(app,false,failure,undefined,delay?scheduled:undefined),'failed');
  const retry=open(),before=retry.report(owner,'billing');
  assert.throws(()=>deliver(retry,true,failure+100,scheduled+1),/Rejected simulation/);
  assert.deepEqual(app.report(owner,'billing'),before);
  assert.equal(deliver(retry,true,failure+100,scheduled),'paid');
  assert.equal(deliver(app,true,failure+110,scheduled),'duplicate');
  assert.equal(open().report(owner,'billing').collections.recoveredMinor,2499);
});

function interruptReceipt({config,file,storage},lane,envelope,after){
  const {spawnSync}=require('node:child_process');
  const {serialize}=require('node:v8');
  const {clock,...options}=config;
  const signed=clock()/1000;
  // Interrupt only the child, leaving the parent connection available for replay.
  const input=serialize({after,file,options,storage,signed,
    modulePath:require.resolve('../commercial/stripe-simulation.cjs'),
    lane,...envelope});
  const result=spawnSync(process.execPath,['-e',`
    const data=require('node:v8').deserialize(require('node:fs').readFileSync(0));
    const {persistentSimulation}=require(data.modulePath);
    const db=persistentSimulation({...data.options,clock:()=>data.signed*1000},data.file,data.storage);
    const proto=require('node:sqlite').DatabaseSync.prototype;
    const exec=proto.exec;
    proto.exec=function(sql){
      if(sql!=='COMMIT')return exec.call(this,sql);
      if(!data.after)process.exit(81);
      exec.call(this,sql);
      process.exit(82);
    };
    db.receive(data.lane,data.raw,data.header);
  `],{input,timeout:10000});
  assert.ifError(result.error);
  assert.equal(result.status,after?82:81,result.stderr.toString());
}

test('Premium recovery survives a writer exit on either side of COMMIT',t=>{
  const fixture=diskFixture(t);
  const {open,config}=fixture;
  const signed=config.clock()/1000;
  const deliver=premiumWaveDelivery(config.billingSecret,signed);
  const app=open(true);
  app.billing(owner,'subscribe');
  for(const id of ['renewal','following'])app.prepare(owner,{...snapshot,kind:'invoice',id});
  assert.equal(deliver({app},config.customer,false),'failed');
  const failed=app.report(owner,'billing');
  assert.equal(failed.collections.pendingInvoices,1);
  assert.equal(failed.collections.failedInvoices,1);

  const envelope=premiumEnvelope(config.billingSecret,signed,config.customer,true);
  interruptReceipt(fixture,'billing',envelope,false);
  assert.deepEqual(open().report(owner,'billing'),failed);
  interruptReceipt(fixture,'billing',envelope,true);
  const reader=open();
  const paid=reader.report(owner,'billing');
  assert.equal(paid.collections.pendingInvoices,1);
  assert.equal(paid.collections.failedInvoices,0);
  assert.equal(paid.collections.recoveredInvoices,1);
  assert.equal(paid.collections.recoveredMinor,2499);
  assert.equal(paid.paidMinor,2499);
  assert.deepEqual(paid.retryEvidence,[]);
  assert.equal(deliver({app},config.customer,true),'duplicate');
  assert.equal(deliver({app:reader},config.customer,false),'duplicate');
  assert.deepEqual(open().report(owner,'billing'),paid);
  assert.equal(reader.report(owner,'connect').paidMinor,0);
});

test('Interrupted partial refund settlement keeps the reservation or records one refund',t=>{
  const fixture=diskFixture(t);
  const {open,config,deliver}=fixture;
  const app=open(true);
  app.prepare(owner,snapshot);
  app.bind(owner,'sale','pi_sale');
  assert.equal(deliver(app,appointmentEvent('sale','sale',2499)),'paid');
  const request=app.refund(owner,'sale','part',500);
  const event={id:'evt_part',type:'refund.updated',data:{object:{id:'re_part',currency:'gbp',
    payment_intent:'pi_sale',amount:500,status:'succeeded',metadata:request.metadata}}};
  const raw=Buffer.from(JSON.stringify({livemode:false,account:config.account,...event}));
  const signed=config.clock()/1000;
  const mac=createHmac('sha256',config.connectSecret).update(signed+'.').update(raw).digest('hex');
  const envelope={raw,header:'t='+signed+',v1='+mac};
  const pending=app.report(owner,'connect');
  assert.equal(pending.pendingRefundMinor,500);
  interruptReceipt(fixture,'connect',envelope,false);
  const retry=open();
  assert.deepEqual(retry.report(owner,'connect'),pending);
  assert.throws(()=>retry.refund(owner,'sale','other',500));
  interruptReceipt(fixture,'connect',envelope,true);
  const settled=open().report(owner,'connect');
  assert.equal(settled.pendingRefundMinor,0);
  assert.equal(settled.refundedMinor,500);
  assert.equal(settled.netBeforeFeesMinor,1999);
  assert.equal(deliver(app,event),'duplicate');
  assert.deepEqual(retry.report(owner,'connect'),settled);
  assert.equal(app.report(owner,'billing').paidMinor,0);
});

test('Re-signed Premium retries after restart cannot settle another invoice or reopen a recovery',t=>{
  const {config,open,close}=diskFixture(t);
  const initial=config.clock()/1000;
  let now=initial;
  config.clock=()=>now*1000;
  const first=open(true);
  first.billing(owner,'subscribe');
  for(const id of ['january','february']){
    first.prepare(owner,{...snapshot,kind:'invoice',id,subscription:'sub_A'});
  }
  function deliver(app,id,eventId,paid,signed=now){
    const object={id,subscription:'sub_A',customer:config.customer,currency:'gbp',
      amount_due:2499,paid,amount_paid:paid?2499:0,attempt_count:paid?2:1};
    const raw=Buffer.from(JSON.stringify({livemode:false,id:eventId,created:initial,
      type:paid?'invoice.paid':'invoice.payment_failed',data:{object}}));
    const mac=createHmac('sha256',config.billingSecret).update(signed+'.').update(raw).digest('hex');
    return app.receive('billing',raw,'t='+signed+',v1='+mac);
  }
  assert.equal(deliver(first,'january','failed_one',false),'failed');
  assert.equal(deliver(first,'january','paid_one',true),'paid');
  assert.equal(deliver(first,'february','failed_two',false),'failed');
  const before=first.report(owner,'billing');
  const separate=first.report(owner,'connect');
  close(first);
  now+=86400;
  const retry=open();
  // The old envelope has expired. A fresh signature on identical bytes is
  // valid, but the original delivery is already committed.
  for(const [event,paid] of [['failed_one',false],['paid_one',true]]){
    assert.throws(()=>deliver(retry,'january',event,paid,initial),/Rejected simulation/);
    assert.equal(deliver(retry,'january',event,paid),'duplicate');
    assert.throws(()=>deliver(retry,'february',event,paid),/Rejected simulation/);
  }
  assert.deepEqual(retry.report(owner,'billing'),before);
  assert.deepEqual(retry.report(owner,'connect'),separate);
  assert.equal(deliver(retry,'february','paid_two',true),'paid');
  close(retry);
  const final=open();
  assert.equal(deliver(final,'february','paid_two',true),'duplicate');
  const report=final.report(owner,'billing');
  assert.deepEqual(report.collections,{pendingInvoices:0,failedInvoices:0,failedMinor:0,
    recoveredInvoices:2,recoveredMinor:4998,paidInvoices:2});
  assert.equal(report.paidMinor,4998);
  assert.deepEqual(report.retryEvidence,[]);
  assert.deepEqual(final.report(owner,'connect'),separate);
});

test('Shop settlement survives an interrupted statement after two partial refunds',t=>{
  const fixture=diskFixture(t);
  const {open,deliver,connectEnvelope}=fixture;
  const app=open(true);
  app.prepare(owner,snapshot);
  app.bind(owner,'sale','pi_shop');
  assert.equal(deliver(app,notification('sale_paid')),'paid');
  const billing=app.report(owner,'billing');
  const statement=(id,refunded)=>({id,type:'fixture.shop_statement',data:{object:{
    id:'txn_'+id,currency:'gbp',payment_intent:'pi_shop',metadata:{reference:'sale'},
    amount:2499,refunded,fee:57,net:2499-refunded-57}}});
  const postRefund=(id,amount)=>{
    const request=app.refund(owner,'sale',id,amount);
    assert.equal(deliver(app,{id:'evt_'+id,type:'refund.updated',data:{object:{
      id:'re_'+id,currency:'gbp',payment_intent:'pi_shop',amount,
      metadata:request.metadata,status:'succeeded'}}}),'partially_refunded');
  };
  postRefund('one',500);
  const earlier=statement('first',500);
  assert.equal(deliver(app,earlier),'matched');
  assert.equal(app.report(owner,'connect').shop.netSettlementMinor,1942);
  postRefund('two',250);
  const pending=app.report(owner,'connect');
  assert.equal(pending.refundedMinor,750);
  assert.equal(pending.shop.missingStatements,1);
  assert.equal(pending.settlement.netSettlementMinor,null);
  const current=statement('second',750);
  const envelope=connectEnvelope(current);
  interruptReceipt(fixture,'connect',envelope,false);
  const reader=open();
  assert.equal(deliver(reader,earlier),'duplicate');
  // Reject stale totals without consuming the new event or statement ID.
  assert.throws(()=>deliver(reader,statement('second',500)),/Rejected simulation/);
  assert.deepEqual(reader.report(owner,'connect'),pending);
  interruptReceipt(fixture,'connect',envelope,true);
  const recovered=open();
  const posted=recovered.report(owner,'connect');
  assert.deepEqual(posted.shop,{paidOrders:1,missingStatements:0,feeMinor:57,netSettlementMinor:1692});
  assert.equal(posted.settlement.netSettlementMinor,1692);
  assert.equal(posted.refundedMinor,750);
  assert.equal(deliver(app,current),'duplicate');
  assert.equal(deliver(reader,earlier),'duplicate');
  assert.throws(()=>deliver(recovered,statement('late',500)),/Rejected simulation/);
  assert.deepEqual(app.report(owner,'connect'),posted);
  assert.deepEqual(recovered.report(owner,'billing'),billing);
});

test('sandbox checkout requires a valid business and the approved monthly plan',()=>{
  const {sandboxCheckout,evaluateSandboxPayment}=require('../commercial/payment-foundation.cjs');
  const intent=sandboxCheckout('A');
  const event={businessId:'A',mode:'simulation',amountMinor:2499,currency:'GBP',status:'succeeded'};
  for(const status of ['succeeded','failed','pending']){
    assert.deepEqual(evaluateSandboxPayment({...intent},{...event,status}),
      {status,simulationOnly:true,grantPaidAccess:false,chargeCustomer:false});
  }
  for(const businessId of [undefined,null,'',' ','A/B',42,'A'.repeat(129)]){
    assert.throws(()=>evaluateSandboxPayment({...intent,businessId},{...event,businessId}),/Invalid business/);
  }
  for(const change of [{interval:'year'},{interval:undefined},{trialDays:31},{trialDays:undefined},
                       {liveBillingEnabled:true},{amountMinor:2500},{currency:'USD'},{mode:'live'}]){
    assert.throws(()=>evaluateSandboxPayment({...intent,...change},event),/Invalid intent/);
  }
});

test('sandbox events cannot contradict the checkout terms',()=>{
  const {sandboxCheckout,evaluateSandboxPayment}=require('../commercial/payment-foundation.cjs');
  const intent=sandboxCheckout('A');
  const event={...intent,status:'succeeded'};
  assert.equal(evaluateSandboxPayment(intent,event).grantPaidAccess,false);
  for(const change of [{interval:'week'},{trialDays:0},{liveBillingEnabled:true},{businessId:'B'}]){
    assert.throws(()=>evaluateSandboxPayment(intent,{...event,...change}),/Invalid simulated event/);
  }
});

test('Connect reconciles customer references on the intent and expanded charge before settlement',()=>{
  const buyer={object:'customer',id:'cus_buyer'};
  for(const early of [true,false]){
    for(const [intentCustomer,chargeCustomer] of [[buyer.id,buyer],[buyer,buyer.id],[null,null]]){
      const {app,send}=fixture();
      app.prepare(owner,snapshot);
      if(!early)app.bind(owner,snapshot.id,'pi_A');
      const post=customer=>send('connect',{id:'evt_buyer',account:'acct_A',
        type:'payment_intent.succeeded',data:{object:{id:'pi_A',currency:'gbp',customer:intentCustomer,
          metadata:{reference:snapshot.id},amount:2499,status:'succeeded',amount_received:2499,
          latest_charge:{object:'charge',id:'ch_A',payment_intent:'pi_A',livemode:false,customer,
            currency:'gbp',amount:2499,amount_captured:2499,paid:true,captured:true,status:'succeeded'}}}});
      const before=app.report(owner,'connect');
      for(const different of ['cus_other',{...buyer,id:'cus_other'},{object:'account',id:buyer.id},
          ...(intentCustomer===null?[]:[null])]){
        assert.throws(()=>post(different),/Rejected simulation/);
        assert.deepEqual(app.report(owner,'connect'),before);
      }
      assert.equal(post(chargeCustomer),early?'queued':'paid');
      if(early)app.bind(owner,snapshot.id,'pi_A');
      assert.equal(post(chargeCustomer),'duplicate');
      assert.equal(app.report(owner,'connect').paidMinor,2499);
      assert.equal(app.report(owner,'billing').paidMinor,0);
    }
  }
});
