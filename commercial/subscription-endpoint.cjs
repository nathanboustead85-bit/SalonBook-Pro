'use strict';
const {authenticate}=require('../backend/integration-auth.cjs');
const {activateTrial}=require('./subscription-storage.cjs');
function createTrialHandler({db,verifyIdToken,clock=Date.now}){
 return async function handle({authorization,body}){
 const identity=await authenticate(authorization,verifyIdToken);
 if(!body||typeof body!=='object'||Array.isArray(body)||Object.keys(body).length!==1||!Object.hasOwn(body,'businessId')||typeof body.businessId!=='string')throw Error('Invalid request');
 const record=await activateTrial(db,identity.uid,body.businessId,clock());
 return {businessId:record.businessId,status:record.status,startedAt:record.startedAt,endsAt:record.endsAt,cancelAtEnd:record.cancelAtEnd};
 };
}
module.exports={createTrialHandler};
