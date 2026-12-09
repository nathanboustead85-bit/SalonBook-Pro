'use strict';
// Validate authenticated GitHub approval history against separately trusted owner ID.
// No activation or permission changes.
function verifyOwnerReview(history,{ownerId,environmentId}={}){
 if(!Number.isSafeInteger(ownerId)||ownerId<=0||!Number.isSafeInteger(environmentId)||environmentId<=0||!Array.isArray(history))return false;
 const relevant=history.filter(r=>Array.isArray(r?.environments)&&r.environments.some(e=>e?.id===environmentId&&e.name==='boustio-staging'));
 return relevant.length===1&&relevant[0].state==='approved'&&relevant[0].user?.id===ownerId;
}
module.exports={verifyOwnerReview};
