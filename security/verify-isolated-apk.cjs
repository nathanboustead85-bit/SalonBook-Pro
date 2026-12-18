'use strict';
const {execFileSync}=require('node:child_process');

function verifyIsolatedPackage(badging,permissions){
 const packages=badging.split(/\r?\n/).filter(line=>line.startsWith('package:'));
 if(packages.length!==1||!/^package: name='com\.salonbook\.pro\.isolated'(?:\s|$)/.test(packages[0]))
  throw Error('Expected one isolated package');
 if(!/^package:\s+com\.salonbook\.pro\.isolated\s*$/m.test(permissions))
  throw Error('Missing isolated permission inventory');
 if(/android\.permission\.(?:INTERNET|ACCESS_NETWORK_STATE)\b/.test(badging+'\n'+permissions))
  throw Error('Network permission in isolated APK');
}

if(require.main===module){
 const [aapt,apk,...extra]=process.argv.slice(2);
 if(!aapt||!apk||extra.length)throw Error('Expected exactly one APK');
 const dump=kind=>execFileSync(aapt,['dump',kind,apk],{encoding:'utf8'});
 verifyIsolatedPackage(dump('badging'),dump('permissions'));
 console.log('Verified isolated package without INTERNET or ACCESS_NETWORK_STATE');
}
module.exports={verifyIsolatedPackage};
