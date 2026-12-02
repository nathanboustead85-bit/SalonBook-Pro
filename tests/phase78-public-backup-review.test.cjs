const {test}=require('node:test');
const assert=require('node:assert/strict');
const {projectPublicProfile}=require('../security/launch-public-profile.cjs');
const {validateBackup,requireExplicitWriteAuthorization}=require('../security/phase526-backup-safety.cjs');
const uid='synthetic-owner',publicId='pub_'+'b'.repeat(32);
const profile={businessId:uid,name:'Synthetic Salon',slug:'synthetic-salon',category:'Hair',phone:'PRIVATE_PHONE',email:'PRIVATE_EMAIL',address:'PRIVATE_ADDRESS',description:'PRIVATE_DESCRIPTION',customers:[{name:'PRIVATE_CUSTOMER'}],staff:[{notes:'PRIVATE_STAFF'}],bookings:[{notes:'PRIVATE_BOOKING'}],publicPhone:'PUBLIC_PHONE',publicAddress:'PUBLIC_ADDRESS',publicDescription:'PUBLIC_DESCRIPTION'};
test('public projection contains exact allowed keys and no private nested fields',()=>{
 const r=projectPublicProfile({profile,verifiedUid:uid,publicId,consent:{publish:true}});
 assert.deepEqual(Object.keys(r).sort(),['businessId','name','slug','category','published','acceptingBookings','schemaVersion','phone','address','description'].sort());
 assert.equal(r.businessId,publicId);assert.equal(r.acceptingBookings,false);
 assert.equal(r.phone,'');assert.equal(r.address,'');assert.equal(r.description,'');
 assert.doesNotMatch(JSON.stringify(r),/PRIVATE_|synthetic-owner/);
});
test('only separately designated contact values with explicit consent are projected',()=>{
 const r=projectPublicProfile({profile,verifiedUid:uid,publicId,consent:{publish:true,phone:true,address:false,description:true}});
 assert.equal(r.phone,'PUBLIC_PHONE');assert.equal(r.address,'');assert.equal(r.description,'PUBLIC_DESCRIPTION');
 assert.throws(()=>projectPublicProfile({profile:{...profile,publicPhone:{private:'secret'}},verifiedUid:uid,publicId,consent:{publish:true,phone:true}}));
 assert.throws(()=>projectPublicProfile({profile,verifiedUid:uid,publicId,consent:{publish:false}}));
});
test('backup preview rejects malformed JSON and non-array payloads in each field',()=>{
 const local={bookings:[{id:'existing'}],services:[],staff:[]};
 const before=JSON.stringify(local);
 const snapshot={schemaVersion:1,bookings:'[]',services:'[]',staff:'[]'};
 for(const key of ['bookings','services','staff'])for(const value of ['null','{}','true','broken','x'.repeat(1000001)]){
 assert.equal(validateBackup({snapshot:{...snapshot,[key]:value},requestedUid:uid,currentUid:uid,verified:true,local}).allowed,false);
 }
 assert.equal(JSON.stringify(local),before);
 assert.equal(requireExplicitWriteAuthorization({requestedUid:uid,currentUid:uid,verified:true,confirmed:true,sourceVersion:1}).allowed,false);
});
