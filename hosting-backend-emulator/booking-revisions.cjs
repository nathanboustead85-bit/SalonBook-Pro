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
module.exports={advanceDays};
