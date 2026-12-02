'use strict';
// Read-only real staging probe. Tokens are supplied by the operator, never logged.
const assert=require('node:assert/strict');
const root='https://firestore.googleapis.com/v1/projects/boustio-staging/databases/(default)/documents/';
async function probe(path,token,expected){
 const r=await fetch(root+path,{headers:token?{Authorization:'Bearer '+token}:{},redirect:'error',signal:AbortSignal.timeout(15000)});
 assert.equal(r.status,expected,'Unexpected status for synthetic fixture');
 if(expected===200){const d=await r.json();assert.equal(d.fields?.synthetic?.booleanValue,true,'Not a synthetic fixture');}
 else await r.body?.cancel();
}
async function main(){
 const {STAGING_OWNER_UID:uid,STAGING_OWNER_TOKEN:owner,STAGING_OTHER_TOKEN:other,STAGING_UNVERIFIED_TOKEN:unverified}=process.env;
 assert.match(uid||'',/^[A-Za-z0-9_-]{1,128}$/);
 const tokens=[owner,other,unverified];assert.equal(new Set(tokens).size,3);
 const claims=t=>JSON.parse(Buffer.from(t.split('.')[1],'base64url').toString());
 for(const t of tokens){assert.ok(t);const c=claims(t);assert.equal(c.aud,'boustio-staging');assert.equal(c.iss,'https://securetoken.google.com/boustio-staging');assert.ok(c.exp>Date.now()/1000);}
 assert.equal(claims(owner).sub,uid);assert.equal(claims(owner).email_verified,true);
 assert.notEqual(claims(other).sub,uid);assert.equal(claims(other).email_verified,true);
 assert.notEqual(claims(unverified).sub,uid);assert.equal(claims(unverified).email_verified,false);
 const path='businesses/'+uid+'/appointments/phase78-synthetic';
 await probe(path,owner,200);
 for(const t of [other,unverified,null])await probe(path,t,403);
 await probe('phase78_security_canaries/synthetic-denial-probe',owner,403);
 console.log('Synthetic staging owner read and foreign/anonymous denial verified');
}
main().catch(()=>{console.error('Staging client probe failed; inspect configuration securely. No token or document output.');process.exitCode=1;});
