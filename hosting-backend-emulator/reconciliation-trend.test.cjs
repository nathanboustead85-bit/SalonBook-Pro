'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const {appointmentPayments,settlements,reconciliationSummary:summary,
  reconciliationChanges:changes,combinedPayments}=require('./financial-report.cjs');

test('missing statements stay unresolved and dates scope both channels',()=>{
  const visits=['2026-04-01','2026-04-02'].map(date=>({date,source:'private-'+date,synthetic:true,status:'confirmed'}));
  const day='2026-04-01';
  const bookings=appointmentPayments(visits,new Map(),day,day);
  const orders=settlements(visits.map(v=>({source:v.source,reference:v.source,status:'fulfilled',
    resolvedAt:Date.parse(v.date+'T12:00Z'),total:100,lines:[]})),new Map(),day,day);
  const report=summary(bookings,orders);
  assert.deepEqual(report.bookings,{total:1,count:1,percent:100});
  assert.deepEqual(report.orders,report.bookings);
  assert.deepEqual(report.fees,{total:0,count:0,percent:null});
  assert.equal(combinedPayments(bookings,orders).status,'review');
  assert.ok(!JSON.stringify(report).includes('private'));
});

test('fee checks can overlap flagged bookings and use matched bookings only',()=>{
  const flagged={reason:'flagged'};
  const report=summary({bookings:4,matched:3,exceptions:[flagged,{reason:'missing'}],
    feeChecks:[flagged]},{orders:5,matched:4});
  assert.equal(report.bookings.percent,50);
  assert.equal(report.fees.percent,33.3);
  assert.equal(report.orders.percent,20);
});

test('changes use unrounded proportions and preserve unknown baselines',()=>{
  const counts=n=>summary({bookings:n,matched:n,exceptions:[{}],feeChecks:[]},{orders:0,matched:0});
  const [bookings,orders,fees]=changes(counts(6),counts(3));
  assert.equal(bookings.points,-16.7);
  assert.equal(bookings.difference,0);
  assert.equal(orders.points,null);
  assert.equal(fees.points,0);
});

test('owner review panel and CSV preserve zero, overlapping fees and absent baselines',()=>{
  const html=require('node:fs').readFileSync(__dirname+'/../website/business-setup/index.html','utf8');
  const start=html.indexOf('  if(data.reconciliation){');
  const source=html.slice(start,html.indexOf('  if(checks.length){',start));
  const current=summary({bookings:2,matched:1,exceptions:[{}],feeChecks:[{}]},{orders:0,matched:0});
  const prior=summary({bookings:4,matched:4,exceptions:[],feeChecks:[]},{orders:1,matched:1});
  const data={reconciliation:current,comparison:{from:'2026-01-01',to:'2026-01-07',reconciliation:changes(current,prior)}};
  const nodes=[],rows=[];
  function element(){const el={append(){},setAttribute(){}};nodes.push(el);return el;}
  const render=()=>require('node:vm').runInNewContext(source,{data,rows,$:element,document:{createElement:element}});
  render();
  assert.deepEqual(Array.from(rows.at(-3)),['Bookings to review',1,2,50,0,4,0,1,50]);
  assert.deepEqual(Array.from(rows.at(-2)),['Unmatched shop orders',0,0,'',0,1,0,0,'']);
  assert.equal(rows.at(-1)[3],100);
  assert.ok(nodes.some(n=>n.textContent==='Rate change unavailable'));
  delete data.comparison;
  render();
  assert.ok(rows.at(-1).slice(4).every(v=>v===''));
});

test('rate changes round the exact difference once, symmetrically',()=>{
  const counts=(n,k)=>summary({bookings:n,matched:n,exceptions:Array(k),feeChecks:[]},{orders:0,matched:0});
  const a=counts(40,3),b=counts(80,5);
  assert.equal(changes(a,b)[0].points,1.3);
  assert.equal(changes(b,a)[0].points,-1.3);
  assert.equal(counts(2000,3).bookings.percent,0.2);
});

test('payment trends preserve missing comparisons and exact midpoint changes',()=>{
  const {paymentChanges}=require('./financial-report.cjs');
  const paid=sales=>({status:'complete',sales});
  assert.equal(paymentChanges(paid(1997),paid(2000))[0].percent,-0.2);
  assert.equal(paymentChanges(paid(2003),paid(2000))[0].percent,0.2);
  assert.equal(paymentChanges(paid(3),paid(0))[0].percent,null);
  assert.deepEqual(paymentChanges(paid(3),{status:'review'}),[]);
});

test('refund components must be known before combining the two payment channels',()=>{
  const visits={bookings:1,matched:1,netService:1000,tips:50,fees:20,refunds:0};
  const shop={orders:1,matched:1,netSales:700,fees:10,refunds:200};
  const totals=combinedPayments(visits,shop);
  assert.equal(totals.status,'complete');
  assert.equal(totals.refunds,200);
  assert.equal(totals.net,1720);
  for(const refunds of [null,-1,0.5,Number.MAX_SAFE_INTEGER]){
    assert.deepEqual(combinedPayments({...visits,refunds},shop),{status:'review'});
    assert.deepEqual(combinedPayments({...visits,refunds:200},{...shop,refunds}),{status:'review'});
  }
  assert.equal(combinedPayments({...visits,fees:null},shop).status,'fees_pending');
  assert.equal(combinedPayments({...visits,fees:undefined},shop).status,'fees_pending');
  assert.deepEqual(combinedPayments({...visits,fees:-1},shop),{status:'review'});
  assert.equal(combinedPayments(visits,{orders:0,matched:0,refunds:null}).refunds,0);
});

test('unsafe aggregate fees and period differences never produce rounded penny amounts',()=>{
  const {paymentChanges}=require('./financial-report.cjs');
  const visits={bookings:1,matched:1,netService:0,tips:0,fees:Number.MAX_SAFE_INTEGER,refunds:0};
  const shop={orders:1,matched:1,netSales:0,fees:2,refunds:0};
  assert.deepEqual(combinedPayments(visits,shop),{status:'review'});
  const paid=net=>({net,status:'complete'});
  assert.deepEqual(paymentChanges(paid(Number.MAX_SAFE_INTEGER),paid(-2)),[]);
  assert.equal(paymentChanges(paid(-20),paid(30))[0].difference,-50);
});
