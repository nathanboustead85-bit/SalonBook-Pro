'use strict';
// Candidate only: not wired to any live publisher.
// Identity and consent must be supplied by a trusted server, not a browser.
function projectPublicProfile({profile, verifiedUid, publicId, consent}) {
 if(typeof verifiedUid!=='string'||!verifiedUid||!profile||profile.businessId!==verifiedUid) throw Error('OWNER_MISMATCH');
 if(typeof publicId!=='string'||!/^pub_[a-f0-9]{32}$/.test(publicId)||publicId===verifiedUid) throw Error('INVALID_PUBLIC_ID');
 if(consent?.publish!==true) throw Error('PUBLICATION_NOT_APPROVED');
 const field=(key,max)=>{const v=profile[key];if(typeof v!=='string'||v.length>max)throw Error('INVALID_'+key);return v.trim()};
 const name=field('name',100),slug=field('slug',50);
 if(name.length<3||slug.length<3||! /^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(slug))throw Error('INVALID_PROFILE');
 const result={businessId:publicId,name,slug,category:field('category',100),published:true,acceptingBookings:false,schemaVersion:1};
 // Only separately designated public values, never private profile contact fields.
 for(const [key,max] of [['phone',50],['address',500],['description',2000]]) {
   const value=consent[key]===true?field('public'+key[0].toUpperCase()+key.slice(1),max):'';
   result[key]=value;
 }
 return result;
}
module.exports={projectPublicProfile};
