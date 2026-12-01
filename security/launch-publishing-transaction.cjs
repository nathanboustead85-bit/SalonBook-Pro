'use strict';
const {projectPublicProfile}=require('./launch-public-profile.cjs');
// Trusted adapter must implement atomic transaction, authenticated identity and server-owned identity/consent records.
async function publishCandidate({db,auth}) {
 if(!auth?.uid||auth.token?.email_verified!==true)throw Error('UNVERIFIED');
 const uid=auth.uid;
 return db.runTransaction(async tx=>{
 const owner=await tx.getOwner(uid);
 if(!owner||owner.uid!==uid)throw Error('OWNER_MISMATCH');
 const projection=projectPublicProfile({profile:owner.profile,verifiedUid:uid,publicId:owner.publicId,consent:owner.consent});
 const existing=await tx.getPublic(projection.businessId);
 const route=await tx.getRoute(projection.slug);
 const binding=await tx.getBinding(projection.businessId);
 if(binding!==uid)throw Error('IDENTITY_NOT_RESERVED');
 if(route&&route.publicId!==projection.businessId)throw Error('SLUG_TAKEN');
 // Refuse rename until legacy route migration is explicitly implemented.
 if(existing&&existing.slug!==projection.slug)throw Error('RENAME_REQUIRES_MIGRATION');
 await tx.setPublic(projection.businessId,projection);
 await tx.setRoute(projection.slug,{publicId:projection.businessId});
 return {publicId:projection.businessId,slug:projection.slug,acceptingBookings:false};
 });
}
module.exports={publishCandidate};
