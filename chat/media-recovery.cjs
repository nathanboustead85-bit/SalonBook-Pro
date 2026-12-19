'use strict';
// Emulator-only recovery: lease-based claims and conservative orphan cleanup.
const ID=/^[A-Za-z0-9_-]{1,80}$/;
const validTime=value=>Number.isSafeInteger(value)&&value>=0;
const fail=code=>({ok:false,code});
function createMediaRecovery({db,bucket,businessId,clock=Date.now,enabled=false}={}){
 if(!process.env.FIRESTORE_EMULATOR_HOST||!process.env.FIREBASE_STORAGE_EMULATOR_HOST)throw new Error('EMULATORS_REQUIRED');
 if(!db||!bucket||!ID.test(businessId||''))throw new TypeError('TRUSTED_DEPENDENCIES_REQUIRED');
 const conversationRef=id=>db.doc('businesses/'+businessId+'/conversations/'+id);
 async function expirePending({conversationId,actorUid,requestId,olderThanMs=300000}={}){
  if(!enabled)return fail('RECOVERY_DISABLED');
  if(![conversationId,actorUid,requestId].every(v=>ID.test(v||'')))return fail('INVALID_ID');
  const now=clock(),ref=conversationRef(conversationId).collection('messages').doc(actorUid+'_'+requestId);
  if(!validTime(now)||!validTime(olderThanMs)||olderThanMs===0)return fail('INVALID_ARGUMENT');
  return db.runTransaction(async tx=>{
   const snap=await tx.get(ref);
   if(!snap.exists)return fail('NOT_FOUND');
   const d=snap.data();
   if(d.status!=='pending')return fail('NOT_PENDING');
   if(!validTime(d.createdAtMs)||now-d.createdAtMs<olderThanMs)return fail('NOT_STALE');
   tx.update(ref,{status:'failed',failureCode:'INTERRUPTED_UPLOAD',recoveredAtMs:now});
   return {ok:true};
  });
 }
 async function sweepOrphans({conversationId,olderThanMs=3600000,dryRun=true}={}){
  if(!enabled)return fail('RECOVERY_DISABLED');
  const now=clock();
  if(!ID.test(conversationId||'')||!validTime(now)||!validTime(olderThanMs)||olderThanMs<3600000||typeof dryRun!=='boolean')return fail('INVALID_ARGUMENT');
  const conversation=await conversationRef(conversationId).get();
  if(!conversation.exists||conversation.data().businessId!==businessId)return fail('CONVERSATION_UNAVAILABLE');
  const messages=await conversationRef(conversationId).collection('messages').get();
  const referenced=new Set();
  let pending=false;
  messages.forEach(doc=>{
   const message=doc.data();
   if(message.status==='pending')pending=true;
   const path=message.attachment?.storagePath;
   if(typeof path==='string')referenced.add(path);
  });
  // Pending uploads may not have a stored path yet. This is a snapshot,
  // not a lease preventing another reservation after the read.
  if(pending)return {ok:true,dryRun,deferred:'PENDING_UPLOAD',candidates:[],deleted:[],errors:[]};
  const prefix='staging-chat/'+businessId+'/'+conversationId+'/';
  const [objects]=await bucket.getFiles({prefix});
  const candidates=[],deleted=[],errors=[];
  for(const object of objects){
   if(typeof object?.name!=='string'||!object.name.startsWith(prefix)||!/^staging-chat\/[A-Za-z0-9_-]{1,80}\/[A-Za-z0-9_-]{1,80}\/[a-f0-9]{32}$/.test(object.name)||referenced.has(object.name))continue;
   const [meta]=await object.getMetadata();
   // Storage emits UTC creation timestamps. Reject implicit dates and calendar rollover.
   const stamp=meta?.timeCreated;
   if(typeof stamp!=='string'||!/^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d(?:\.\d{3})?Z$/.test(stamp))continue;
   const created=Date.parse(stamp);
   if(!validTime(created)||new Date(created).toISOString()!==stamp.replace(/(T\d\d:\d\d:\d\d)Z$/,'$1.000Z')||now-created<olderThanMs)continue;
   candidates.push(object.name);
   if(!dryRun){
    const generation=Number(meta.generation);
    if(!Number.isSafeInteger(generation)||generation<=0||String(generation)!==String(meta.generation)){
     errors.push({path:object.name,code:'INVALID_GENERATION'});
     continue;
    }
    try{await object.delete({ifGenerationMatch:generation});deleted.push(object.name)}
    catch(e){errors.push({path:object.name,code:e.code||'DELETE_FAILED'})}
   }
  }
  return {ok:true,dryRun,candidates,deleted,errors};
 }
 return Object.freeze({expirePending,sweepOrphans});
}
module.exports={createMediaRecovery};
