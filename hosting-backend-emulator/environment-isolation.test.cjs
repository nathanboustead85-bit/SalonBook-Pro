const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const root=path.resolve(__dirname,'..');
const read=p=>fs.readFileSync(path.join(root,p),'utf8');
const config=JSON.parse(read('firebase.backend-emulator.json'));
test('emulator endpoints are loopback only',()=>{
 for(const [name,port] of Object.entries({hosting:5000,functions:5001,firestore:8080,auth:9099})){
  assert.equal(config.emulators[name].host,'127.0.0.1');
  assert.equal(config.emulators[name].port,port);
 }
 assert.equal(config.emulators.ui.enabled,false);
});
test('isolated backend and database rules',()=>{
 assert.equal(config.functions.source,'hosting-backend-emulator');
 assert.equal(config.firestore.rules,'hosting-backend-emulator/firestore.rules');
 assert.match(read(config.firestore.rules),/allow read, write: if false;/);
});
test('backend fails closed outside demo project and auth emulator',()=>{
 const source=read('hosting-backend-emulator/index.js');
 for(const guard of ["process.env.FUNCTIONS_EMULATOR!=='true'","process.env.GCLOUD_PROJECT!=='demo-boustio-backend'","process.env.FIRESTORE_EMULATOR_HOST!=='127.0.0.1:8080'","process.env.FIREBASE_AUTH_EMULATOR_HOST!=='127.0.0.1:9099'","verifyIdToken(match[1],true)","claims.previewBusiness!==slug"])assert.ok(source.includes(guard),guard);
});
test('Android isolated package retains network and backup restrictions',()=>{
 const manifest=read('app/src/isolated/AndroidManifest.xml');
 assert.match(manifest,/android:name="android.permission.INTERNET" tools:node="remove"/);
 assert.match(manifest,/android:allowBackup="false"/);
 assert.match(manifest,/android:usesCleartextTraffic="false"/);
 assert.match(read('app/build.gradle.kts'),/applicationIdSuffix = "\.isolated"/);
});
test('shared native transport is fixed to local emulator',()=>{
 const source=read('app/src/isolated/java/com/salonbook/pro/SharedBookingHttp.kt');
 assert.ok(source.includes('http://127.0.0.1:5000/api/'));
 assert.ok(source.includes('instanceFollowRedirects = false'));
});
test('verification workflows do not deploy',()=>{
 for(const file of ['shared-booking-android.yml','shared-staging-readiness.yml','hosting-backend-emulator.yml']){
  const source=read('.github/workflows/'+file);
  assert.doesNotMatch(source,/firebase\s+deploy|gcloud\s+.*deploy|firebase-hosting-deploy/i);
 }
});
test('outstanding launch gates remain documented',()=>{
 assert.match(read('docs/shared-calendar-staging-gate.md'),/OPEN: physical Android to website connectivity/);
 assert.ok(read('docs/customer-account-launch-gates.md').length>0);
});
