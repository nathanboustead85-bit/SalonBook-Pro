const {test}=require('node:test'),a=require('node:assert/strict'),{prepareRecovery}=require('./recovery-guard.cjs');
const id='sites/boustio-staging/releases/example',valid={site:'boustio-staging',expectedRelease:id,currentRelease:id,approved:true};
test('matching release produces disabled recovery plan',()=>a.equal(prepareRecovery(valid).enabled,false));
test('reject missing approval, foreign site and concurrent release',()=>{for(const patch of [{approved:false},{site:'production'},{currentRelease:'sites/boustio-staging/releases/other'},{expectedRelease:'sites/production/releases/example'}])a.throws(()=>prepareRecovery({...valid,...patch}))});
