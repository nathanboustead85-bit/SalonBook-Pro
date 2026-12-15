'use strict';
// Each Functions emulator worker has its own queue. An atomic create serialises workers.
// Transactions remain authoritative if a process stalls longer than the lease.
const {setTimeout:wait}=require('node:timers/promises');
async function withLease(db,slug,work,onContention){
  if(process.env.FIRESTORE_EMULATOR_HOST!=='127.0.0.1:8080'||
     process.env.GCLOUD_PROJECT!=='demo-boustio-backend')throw Error('Emulator required');
  const ref=db.collection('syntheticBookingLeases').doc(slug);
  const deadline=Date.now()+8000;
  while(Date.now()<deadline){
    let lease;
    try{
      lease=await ref.create({expiresAt:Date.now()+30000});
    }catch(error){
      if(onContention&&[10,'ABORTED','aborted'].includes(error.code))return onContention(error);
      if(error.code!==6&&error.code!=='ALREADY_EXISTS')throw error;
      const current=await ref.get();
      if(current.exists&&current.data().expiresAt<=Date.now()){
        // If cleanup fails persistently, avoid a tight read/write loop until the deadline.
        const result=await release(ref,current.updateTime);
        if(result==='failed')throw Error('Booking emulator lease cleanup unavailable');
        if(result==='replaced')await wait(60);
      }else await wait(60+Math.floor(Math.random()*60));
      continue;
    }
    try{return await work();}
    finally{await release(ref,lease.writeTime);}
  }
  const busy=Error('Busy booking emulator');
  if(onContention){
    // Acquisition has ended. A slow winner may still be committing. Wait only
    // for visibility, then let the original read-only rules decide the response.
    const visibilityDeadline=deadline+12000;
    while(Date.now()<visibilityDeadline){
      const current=await ref.get();
      if(!current.exists||!(current.data()?.expiresAt>Date.now()))break;
      const remaining=visibilityDeadline-Date.now();
      if(remaining<=0)break;
      await wait(Math.min(400,remaining));
    }
    return onContention(busy);
  }
  throw busy;
}
async function release(ref,version){
  if(!version)return 'failed';
  try{
    await ref.delete({lastUpdateTime:version});
    return 'released';
  }catch(error){
    if([5,9,'NOT_FOUND','FAILED_PRECONDITION'].includes(error?.code))return 'replaced';
    // Never mask a completed operation or remove a replacement lease.
    // A failed cleanup expires automatically on a subsequent acquisition.
    return 'failed';
  }
}
module.exports={withLease};
