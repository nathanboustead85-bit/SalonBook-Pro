const {test}=require('node:test'),a=require('node:assert/strict'),crypto=require('node:crypto');
const {recoveryRequest,verifyResponse}=require('./first-release.cjs');
const body=Buffer.from('synthetic candidate'),hash=crypto.createHash('sha256').update(body).digest('hex');
const headers=new Headers({'content-type':'text/html; charset=utf-8','cache-control':'no-store','x-robots-tag':'noindex, nofollow','content-security-policy':"default-src 'none'; base-uri 'none'; frame-ancestors 'none'; form-action 'none'"});
test('recovery targets only staging and has no version parameter',()=>a.deepEqual(recoveryRequest(),{url:'https://firebasehosting.googleapis.com/v1beta1/sites/boustio-staging/releases',method:'POST',body:{type:'SITE_DISABLE',message:'First staging release recovery'}}));
test('valid HTTPS response contract',()=>verifyResponse(200,headers,body,hash));
test('reject wrong status or content',()=>{a.throws(()=>verifyResponse(302,headers,body,hash));a.throws(()=>verifyResponse(200,headers,Buffer.from('wrong'),hash))});
test('reject each missing security header',()=>{for(const key of headers.keys()){const h=new Headers(headers);h.delete(key);a.throws(()=>verifyResponse(200,h,body,hash))}});
test('reject weakened CSP',()=>{const h=new Headers(headers);h.set('content-security-policy',"default-src *");a.throws(()=>verifyResponse(200,h,body,hash))});
