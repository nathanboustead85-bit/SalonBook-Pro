'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const {readFileSync}=require('node:fs');
const {runInNewContext}=require('node:vm');

// Exercise the shared availability calculation without loading the Admin SDK.
const mod={exports:{}};
runInNewContext(readFileSync(require.resolve('../backend/historical-booking/bookingEngine.js'),'utf8'),{
 module:mod,
 require(name){assert.equal(name,'firebase-admin/firestore');return {};}
});
const member={weeklySchedule:{sunday:{open:'00:00',close:'05:00'}}};
function slot(date,time,durationMinutes=30){
 return {...mod.exports.validateAvailability({}, {durationMinutes},member,date,time)};
}

test('London spring gap rejects missing starts and intervals spanning skipped minutes',()=>{
 for(const date of ['2027-03-28','2028-03-26']){
  for(const [start,duration] of [['01:00',15],['01:15',30],['01:45',30],['00:45',30],['00:30',120]]){
   assert.throws(()=>slot(date,start,duration),{code:'invalid-booking',message:/clock change/});
  }
 }
});

test('London spring gap leaves adjacent half-open slots and ordinary Sundays available',()=>{
 assert.deepEqual(slot('2027-03-28','00:30'),{start:30,end:60});
 assert.deepEqual(slot('2027-03-28','02:00'),{start:120,end:150});
 for(const date of ['2027-03-21','2027-04-04','2027-07-11','2027-10-31']){
  assert.deepEqual(slot(date,'01:15'),{start:75,end:105});
 }
});
