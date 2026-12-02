const assert=require('node:assert/strict');
const {spawnSync,spawn}=require('node:child_process');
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
 const modes={both:['READ_CALENDAR','READ_CUSTOMERS'],calendar:['READ_CALENDAR'],customers:['READ_CUSTOMERS'],none:[]};
 const server=require('node:http').createServer(async(req,res)=>{
  const mode=req.url.slice(1);
  if(req.method!=='POST'||!Object.hasOwn(modes,mode)){res.writeHead(404).end();return;}
  try{await member.set({uid:employee.uid,business:'kody-blends',synthetic:true,role:'EMPLOYEE',active:mode!=='none',grants:modes[mode]});res.writeHead(200).end();}
  catch{res.writeHead(500).end();}
 });
 await new Promise(resolve=>server.listen(18765,'127.0.0.1',resolve));
 try{
  const code=await new Promise((resolve,reject)=>{
   const child=spawn('gradle',['--no-daemon',':app:connectedNetworkEmulatorDebugAndroidTest','-Pandroid.testInstrumentationRunnerArguments.permissionMode=screen','--rerun-tasks'],{stdio:'inherit'});
   child.on('error',reject);child.on('exit',resolve);
  });
  assert.equal(code,0);
  console.log('Android active screen permission lifecycle verified');
 }finally{await new Promise(resolve=>server.close(resolve));}
 await member.delete();
})().catch(e=>{console.error(e);process.exitCode=1});
