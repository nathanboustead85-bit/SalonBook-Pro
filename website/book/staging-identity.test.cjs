const {test}=require('node:test');
const assert=require('node:assert/strict');
const {createIdentity}=require('./staging-identity.js');
function fixture(){
 const auth={app:{options:{projectId:'demo-boustio-sdk'}},currentUser:null};
 const user={uid:'E5sYhpGqSbbUERwRm72GGP8LA0o2',emailVerified:true};
 const sdk={inMemoryPersistence:{},async setPersistence(a,p){assert.equal(a,auth);assert.equal(p,sdk.inMemoryPersistence);},async signInWithEmailAndPassword(){auth.currentUser=user;return {user};},async signOut(){auth.currentUser=null;}};
 const options={approved:true,auth,sdk,projectId:'demo-boustio-sdk',emulatorOnly:true};
 return {auth,user,sdk,options};
}
test('rejects unapproved and non-emulator configuration',()=>{
 const {options}=fixture();
 for(const change of [{approved:false},{emulatorOnly:false},{projectId:'production'},{auth:{app:{options:{projectId:'production'}}}}]){
 assert.throws(()=>createIdentity({...options,...change}),/disabled/);
 }
});
test('verified synthetic identity is cleared on sign out',async()=>{
 const {options,user}=fixture();const identity=createIdentity(options);
 assert.equal(identity.currentUser,null);
 assert.equal(await identity.signIn('test@example.test','synthetic'),user);
 assert.equal(identity.currentUser,user);
 await identity.signOut();assert.equal(identity.currentUser,null);
});
test('rejects wrong account and unverified email',async()=>{
 for(const change of [{uid:'other'},{emailVerified:false}]){
 const {options,user,auth}=fixture();Object.assign(user,change);
 const identity=createIdentity(options);
 await assert.rejects(identity.signIn('test@example.test','synthetic'),/Synthetic account required/);
 assert.equal(identity.currentUser,null);assert.equal(auth.currentUser,null);
 }
});
test('external account change invalidates verified identity',async()=>{
 const {options,auth}=fixture();const identity=createIdentity(options);
 await identity.signIn('test@example.test','synthetic');
 auth.currentUser={uid:'other'};assert.equal(identity.currentUser,null);
});
