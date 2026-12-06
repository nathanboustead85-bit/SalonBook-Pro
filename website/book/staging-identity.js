(function(root){
"use strict";
const OWNER="E5sYhpGqSbbUERwRm72GGP8LA0o2";
function createIdentity({approved,auth,sdk,projectId,emulatorOnly}){
 if(approved!==true||emulatorOnly!==true||projectId!=="demo-boustio-sdk"||auth?.app?.options?.projectId!==projectId)throw Error("Staging identity disabled");
 let generation=0,verified=null;
 return Object.freeze({
  get currentUser(){return verified===auth.currentUser?verified:null;},
  async signIn(email,password){
   const attempt=++generation;verified=null;
   await sdk.setPersistence(auth,sdk.inMemoryPersistence);
   if(attempt!==generation)throw Error("Sign-in abandoned");
   const result=await sdk.signInWithEmailAndPassword(auth,email,password);
   const user=result.user;
   if(attempt!==generation||user!==auth.currentUser||user.uid!==OWNER||user.emailVerified!==true){
    if(auth.currentUser===user)await sdk.signOut(auth);
    throw Error("Synthetic account required");
   }
   verified=user;
   return user;
  },
  async signOut(){++generation;verified=null;await sdk.signOut(auth);}
 });
}
if(typeof module==="object")module.exports={createIdentity};
else root.BoustioStagingIdentity=Object.freeze({createIdentity});
})(typeof window==="undefined"?null:window);
