'use strict';
const {validateMessage,authorizeParticipant,enforceRateLimit}=require('./security.cjs');
const deny=code=>({ok:false,code});
const ID=/^[A-Za-z0-9_-]{1,80}$/;
function createMessageBackend({store,enabled=false,clock=Date.now}={}){
 if(!store||typeof store.transactMessage!=='function')throw new TypeError('trusted transactional store required');
 // No Firebase SDK, credentials, HTTP listener or deployment hook in this module.
 return Object.freeze({
  async send(request){
   if(enabled!==true)return deny('MESSAGING_DISABLED');
   const {auth,conversationId,message,requestId}=request??{};
   if(!auth||typeof auth.uid!=='string'||!auth.uid||auth.emailVerified!==true)return deny('AUTH_REQUIRED');
   if(![conversationId,requestId].every(id=>typeof id==='string'&&ID.test(id)))return deny('INVALID_ID');
   const validated=validateMessage(message);
   if(!validated.ok)return validated;
   // Media metadata is not proof of content safety. Do not allow it until a
   // trusted upload scanner and ownership verifier are implemented.
   if(validated.type!=='text')return deny('MEDIA_NOT_READY');
   const now=clock();
   if(!Number.isSafeInteger(now)||now<0)return deny('INVALID_CLOCK');
   // Adapter must load membership, check idempotency, reserve quota and persist
   // the message within ONE serializable transaction; it must not trust client
   // supplied membership, timestamps, sender, or quota counters.
   const actorUid=auth.uid,actorVerified=auth.emailVerified;
   let expected;
   const result=await store.transactMessage({conversationId,requestId,actorUid,now,
    validateConversation(conversation){
     // The store can retry its callback with a different snapshot.
     expected=undefined;
     if(!conversation||conversation.id!==conversationId||conversation.status!=='open')return deny('CONVERSATION_UNAVAILABLE');
     const access=authorizeParticipant({actorUid,actorVerified,
      ownerUid:conversation.ownerUid,customerUid:conversation.customerUid,
      conversationBusinessId:conversation.businessId});
     if(!access.ok)return deny('NOT_AUTHORIZED');
     expected=Object.freeze({businessId:conversation.businessId,conversationId,requestId,
      // Customer sends already bind both parties via senderUid and businessId.
      // An owner may still have access after the thread changes customers.
      ...(access.role==='business'?{customerUid:conversation.customerUid}:{}),
      senderUid:actorUid,senderRole:access.role,type:'text',text:validated.text});
     return {ok:true,role:access.role};
    },
    validateQuota(recentMessageTimes){return enforceRateLimit({recentMessageTimes,nowMs:now,limit:10,windowMs:60000})},
    makeRecord(role){
     if(!expected||role!==expected.senderRole)throw Error('Missing verified conversation');
     return Object.freeze({...expected,createdAtMs:now});
    }
   });
   if(result?.ok!==true)return result;
   // A retry keeps the original timestamp. Never return another request's record.
   const createdAtMs=result.record?.createdAtMs;
   if(!expected||!Number.isSafeInteger(createdAtMs)||createdAtMs<0||
      (result.duplicate===false&&createdAtMs!==now)||
      !Object.entries(expected).every(([key,value])=>result.record?.[key]===value))
    return deny('REQUEST_CONFLICT');
   return result;
  }
 });
}
module.exports={createMessageBackend};
