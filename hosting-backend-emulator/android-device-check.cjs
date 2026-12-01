const assert=require('node:assert/strict');
const {spawnSync}=require('node:child_process');
const {initializeApp}=require('firebase-admin/app');
const {getAuth}=require('firebase-admin/auth');
const {getFirestore}=require('firebase-admin/firestore');
(async()=>{
 assert.equal(process.env.FIREBASE_AUTH_EMULATOR_HOST,'127.0.0.1:9099');
 assert.equal(process.env.FIRESTORE_EMULATOR_HOST,'127.0.0.1:8080');
 initializeApp({projectId:'demo-boustio-backend'});
 const auth=getAuth();
 const employee=await auth.createUser({email:'device-employee@example.test',password:'Synthetic-test-123!'});
 await auth.setCustomUserClaims(employee.uid,{previewBusiness:'kody-blends'});
 const member=getFirestore().collection('previewBusinesses').doc('kody-blends').collection('memberships').doc(employee.uid);
 for(const [mode,grants,active] of [['both',['READ_CALENDAR','READ_CUSTOMERS'],true],['calendar',['READ_CALENDAR'],true],['customers',['READ_CUSTOMERS'],true],['none',[],false],['both',['READ_CALENDAR','READ_CUSTOMERS'],true]]){
  await member.set({uid:employee.uid,business:'kody-blends',synthetic:true,role:'EMPLOYEE',active,grants});
  const result=spawnSync('gradle',['--no-daemon',':app:connectedNetworkEmulatorDebugAndroidTest','-Pandroid.testInstrumentationRunnerArguments.permissionMode='+mode,'--rerun-tasks'],{stdio:'inherit'});
  assert.equal(result.status,0);
  console.log('Android device transport verified: '+mode);
 }
 await member.delete();
})().catch(e=>{console.error(e);process.exitCode=1});
