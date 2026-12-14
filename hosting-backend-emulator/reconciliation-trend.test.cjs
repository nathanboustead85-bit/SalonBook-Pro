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
