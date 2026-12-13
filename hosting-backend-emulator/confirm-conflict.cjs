'use strict';
// Recheck the same ownership, revision and availability rules against a new snapshot.
// Never retry a write whose commit result is unknown.
async function confirmConflict(db,work,original){
  try{
    const result=await db.runTransaction(tx=>work({get:ref=>tx.get(ref)},true),{readOnly:true});
    if(result?.status===409)return result;
  }catch{
    // No write methods are available on the read-only facade. Keep the original error.
  }
  throw original;
}
module.exports={confirmConflict};
