const a=require('node:assert/strict');
const {recoveryRequest}=require('./first-release.cjs');
function prepareRecovery({site,expectedRelease,currentRelease,approved}){
 a.equal(site,'boustio-staging');a.equal(approved,true);
 a.match(expectedRelease,/^sites\/boustio-staging\/releases\/[A-Za-z0-9_-]+$/);
 a.equal(currentRelease,expectedRelease);
 return {...recoveryRequest(),enabled:false};
}
module.exports={prepareRecovery};
