'use strict';
function dataset(count){
 if(!Number.isInteger(count)||count<1||count>1000)throw Error('Invalid synthetic count');
 return Array.from({length:count},(_,i)=>({id:'synthetic-77-6-'+i,name:'Fictional customer '+i,email:'synthetic-77-6-'+i+'@example.test',synthetic:true}));
}
function assertLocal(env){
 if(env.GCLOUD_PROJECT!=='demo-boustio'||!['FIRESTORE_EMULATOR_HOST','FIREBASE_AUTH_EMULATOR_HOST'].every(k=>/^127\.0\.0\.1:[1-9][0-9]{0,4}$/.test(env[k]||'')&&Number(env[k].split(':')[1])<=65535))throw Error('Emulator only');
}
module.exports={dataset,assertLocal};
