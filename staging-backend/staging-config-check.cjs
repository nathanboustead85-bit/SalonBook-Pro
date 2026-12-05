'use strict';
const assert=require('node:assert/strict');
function validate(reg,config,approvedUid){
 assert.equal(reg.projectId,'boustio-staging');
 assert.equal(reg.projectNumber,'1035453677284');
 assert.equal(reg.applicationId,'uk.co.boustio.staging');
 assert.equal(reg.firebaseAppId,'1:1035453677284:android:4b32777b9725ed0303b6f1');
 assert.equal(reg.connectivityEnabled,false);
 assert.equal(config.project_info?.project_id,reg.projectId);
 assert.equal(config.project_info?.project_number,reg.projectNumber);
 assert.ok(Array.isArray(config.client)&&config.client.length===1);
 const c=config.client[0];
 assert.equal(c.client_info?.mobilesdk_app_id,reg.firebaseAppId);
 assert.equal(c.client_info?.android_client_info?.package_name,reg.applicationId);
 assert.ok(Array.isArray(c.api_key)&&c.api_key.length===1&&typeof c.api_key[0].current_key==='string'&&/^AIza[A-Za-z0-9_-]{35}$/.test(c.api_key[0].current_key),'Invalid client key');
 assert.ok(typeof approvedUid==='string'&&/^[A-Za-z0-9_-]{1,128}$/.test(approvedUid),'Missing approved synthetic UID');
 return {projectId:reg.projectId,applicationId:reg.applicationId,connectivityEnabled:false};
}
module.exports={validate};
if(require.main===module){
 try {
 const reg=require('../staging-android/staging-registration.json');
 const config=JSON.parse(process.env.BOUSTIO_STAGING_ANDROID_CONFIG||'null');
 validate(reg,config,process.env.BOUSTIO_STAGING_APPROVED_UID);
 console.log('Staging configuration shape validated; remote identity not verified; connectivity disabled');
 }catch{console.error('Staging configuration missing or rejected');process.exitCode=1;}
}
