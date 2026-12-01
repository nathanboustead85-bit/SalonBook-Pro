'use strict';
const {projectPublicProfile}=require('./launch-public-profile.cjs');
// Trusted transaction adapter only; no live integration.
async function migrateRoute({db,auth}){
 if(!auth?.uid||auth.token?.email_verified!==true)throw Error('UNVERIFIED');
 const uid=auth.uid;
 return db.runTransaction(async tx=>{
 const owner=await tx.getOwner(uid);
 if(!owner||owner.uid!==uid)throw Error('OWNER_MISMATCH');
 const p=projectPublicProfile({profile:owner.profile,verifiedUid:uid,publicId:owner.publicId,consent:owner.consent});
 const binding=await tx.getBinding(p.businessId);
 const route=await tx.getRoute(p.slug);
 const old=await tx.getPublic(uid);
 const target=await tx.getPublic(p.businessId);
 if(binding!==uid)throw Error('IDENTITY_NOT_RESERVED');
 if(!route)throw Error('MISSING_ROUTE');
 if(route.publicId===p.businessId&&Object.keys(route).length===1&&target?.businessId===p.businessId&&target.slug===p.slug&&!old)return {slug:p.slug,alreadyMigrated:true};
 if(route.businessId!==uid||route.publicId!==undefined||!old||old.businessId!==uid||old.slug!==p.slug||target)throw Error('MIGRATION_CONFLICT');
 await tx.setPublic(p.businessId,p);
 await tx.setRoute(p.slug,{publicId:p.businessId});
 await tx.deletePublic(uid);
 return {slug:p.slug,alreadyMigrated:false};
 });
}
module.exports={migrateRoute};
