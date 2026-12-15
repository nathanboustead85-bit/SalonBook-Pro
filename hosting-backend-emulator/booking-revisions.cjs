'use strict';
// Validate every day before staging any write. Returning a conflict still commits
// writes already staged in a Firestore transaction.
function advanceDays(tx,guards){
  const revisions=guards.map(guard=>{
    const current=guard.data();
    return current===undefined?0:current?.revision;
  });
  if(!revisions.every(n=>Number.isSafeInteger(n)&&n>=0&&n<Number.MAX_SAFE_INTEGER))return false;
  guards.forEach((guard,i)=>tx.set(guard.ref,{revision:revisions[i]+1},{merge:true}));
  return true;
}
// Readers and writers must agree on the starting revision of legacy visits.
function appointmentRevision(row){
  const revision=Object.hasOwn(row,'revision')?row.revision:0;
  return Number.isSafeInteger(revision)&&revision>=0?revision:null;
}
function readableRevision(row){
  const revision=appointmentRevision(row);
  if(revision===null)throw Error('Invalid appointment revision');
  return revision;
}
module.exports={advanceDays,appointmentRevision,readableRevision};
