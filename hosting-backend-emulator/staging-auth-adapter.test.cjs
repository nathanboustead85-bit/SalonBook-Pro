const {test}=require('node:test'),assert=require('node:assert/strict');
const {verifySession,entry}=require('./staging-auth-adapter.cjs');
const claims={aud:'boustio-staging',iss:'https://securetoken.google.com/boustio-staging',uid:'owner',sub:'owner',exp:200,iat:50,email_verified:true,firebase:{sign_in_provider:'password'}};
const bearer='Bearer abc.def.ghi';
function fixture(c=claims,projectId='boustio-staging'){return {app:{options:{projectId}},async verifyIdToken(token,revoked){assert.equal(token,'abc.def.ghi');assert.equal(revoked,true);return c;}}}
test('server verifier requires revocation check and correct project',async()=>{assert.equal((await verifySession(bearer,fixture(),100)).uid,'owner');assert.equal(await verifySession(bearer,fixture(claims,'salonbook-pro-ad5ff'),100),null)});
test('reject invalid claims',async()=>{for(const change of [{aud:'other'},{iss:'other'},{sub:'other'},{exp:100},{iat:101},{email_verified:false},{firebase:{sign_in_provider:'anonymous'}},{previewBusiness:'other'}])assert.equal(await verifySession(bearer,fixture({...claims,...change}),100),null)});
test('reject invalid credentials and verifier errors',async()=>{for(const b of [null,'abc.def.ghi','Bearer x','Bearer abc.def.ghi extra'])assert.equal(await verifySession(b,fixture(),100),null);const a=fixture();a.verifyIdToken=async()=>{throw Error('revoked')};assert.equal(await verifySession(bearer,a,100),null);assert.equal(entry().status,503)});
