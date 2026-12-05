const {test}=require('node:test');
const assert=require('node:assert/strict');
const {validate}=require('./staging-config-check.cjs');
const reg=require('../staging-android/staging-registration.json');
const fixture=()=>({project_info:{project_id:reg.projectId,project_number:reg.projectNumber},client:[{client_info:{mobilesdk_app_id:reg.firebaseAppId,android_client_info:{package_name:reg.applicationId}},api_key:[{current_key:'AIza'+'X'.repeat(35)}]}]});
test('synthetic configuration accepted without enabling network or exposing key',()=>{
 assert.deepEqual(validate(reg,fixture(),'synthetic-uid'),{projectId:reg.projectId,applicationId:reg.applicationId,connectivityEnabled:false});
});
test('reject mismatched or missing configuration',()=>{
 for(const change of [c=>c.project_info.project_id='production',c=>c.project_info.project_number='0',c=>c.client[0].client_info.mobilesdk_app_id='wrong',c=>c.client[0].client_info.android_client_info.package_name='wrong',c=>c.client.push(c.client[0]),c=>c.client[0].api_key=[],c=>c.client[0].api_key[0].current_key='invalid']){
 const c=fixture();change(c);assert.throws(()=>validate(reg,c,'synthetic-uid'));
 }
 assert.throws(()=>validate(reg,null,'synthetic-uid'));
 assert.throws(()=>validate(reg,fixture(),''));
 assert.throws(()=>validate({...reg,connectivityEnabled:true},fixture(),'synthetic-uid'));
});
