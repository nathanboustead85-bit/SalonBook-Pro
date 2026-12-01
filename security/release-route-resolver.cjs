'use strict';
// Trusted server adapter only. Never return legacy UID or raw document.
async function resolveRoute(db,slug){
 if(typeof slug!=='string'||slug.length<3||slug.length>50||!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(slug))return null;
 return db.runTransaction(async tx=>{
 const route=await tx.getRoute(slug);
 if(!route)return null;
 const migrated=typeof route.publicId==='string'&&/^pub_[a-f0-9]{32}$/.test(route.publicId)&&route.businessId===undefined;
 // Legacy links retain their slug but require migration before public exposure.
 if(!migrated)return null;
 const profile=await tx.getPublic(route.publicId);
 if(!profile||profile.businessId!==route.publicId||profile.slug!==slug||profile.published!==true||profile.schemaVersion!==1||typeof profile.name!=='string'||profile.name.length>100)return null;
 return {slug,name:profile.name,acceptingBookings:false};
 });
}
module.exports={resolveRoute};
