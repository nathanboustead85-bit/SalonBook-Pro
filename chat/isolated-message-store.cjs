'use strict';
// Synthetic fixture only. No listener, Firebase initialization or outbound delivery.
const project='demo-boustio-chat';
const fixtureId=value=>typeof value==='string'&&/^test-[A-Za-z0-9_-]{1,60}$/.test(value);
function assertLocal(db){
 if(process.env.GCLOUD_PROJECT!==project||process.env.FIRESTORE_EMULATOR_HOST!=='127.0.0.1:8080'||
    db?.projectId!==project)throw Error('Local chat emulator required');
}
function createIsolatedMessageStore(db,businessId){
 assertLocal(db);
 if(!fixtureId(businessId))throw Error('Synthetic business required');
 return Object.freeze({
  async transactMessage(args){
   assertLocal(db);
   const {conversationId,actorUid,requestId,now}=args;
   if(![conversationId,actorUid,requestId].every(fixtureId))throw Error('Synthetic IDs required');
   const thread=db.collection('businesses').doc(businessId).collection('conversations').doc(conversationId);
   // The separator cannot occur in a fixture ID.
   const message=thread.collection('messages').doc(actorUid+':'+requestId);
   const quota=db.collection('syntheticSenderQuotas').doc(actorUid);
   return db.runTransaction(async tx=>{
    const conversation=(await tx.get(thread)).data();
    if(conversation?.businessId!==businessId)return {ok:false,code:'CONVERSATION_UNAVAILABLE'};
    const access=args.validateConversation(conversation);
    if(!access.ok)return access;
    const existing=await tx.get(message);
    if(existing.exists)return {ok:true,duplicate:true,record:existing.data()};
    const ledger=await tx.get(quota);
    const times=ledger.exists?ledger.data().times:[];
    if(!Array.isArray(times)||times.some(n=>!Number.isSafeInteger(n)||n<0))
     return {ok:false,code:'INVALID_RATE_CONTEXT'};
    const allowed=args.validateQuota(times);
    if(!allowed.ok)return allowed;
    const record=args.makeRecord(access.role);
    tx.create(message,record);
    tx.set(quota,{times:[...times.filter(time=>time>now-60000),now]});
    return {ok:true,duplicate:false,record};
   });
  }
 });
}
module.exports={createIsolatedMessageStore};
