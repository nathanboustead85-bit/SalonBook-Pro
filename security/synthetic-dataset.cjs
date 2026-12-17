'use strict';
function dataset(count){
 if(!Number.isInteger(count)||count<1||count>1000)throw Error('Invalid synthetic count');
 return Array.from({length:count},(_,i)=>({id:'synthetic-77-6-'+i,name:'Fictional customer '+i,email:'synthetic-77-6-'+i+'@example.test',synthetic:true}));
}
function assertLocal(env){
 const setting=key=>env==null?undefined:Object.getOwnPropertyDescriptor(env,key)?.value;
 if(setting('GCLOUD_PROJECT')!=='demo-boustio')throw Error('Emulator only');
 for(const key of ['FIRESTORE_EMULATOR_HOST','FIREBASE_AUTH_EMULATOR_HOST']){
  const value=setting(key);
  if(typeof value!=='string'||!/^127\.0\.0\.1:[1-9][0-9]{0,4}$/.test(value)||
     Number(value.split(':')[1])>65535)throw Error('Emulator only');
 }
}
module.exports={dataset,assertLocal};
