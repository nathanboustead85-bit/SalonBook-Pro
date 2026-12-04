const assert=require('node:assert/strict'),fs=require('node:fs'),crypto=require('node:crypto');
const site='boustio-staging',base='https://firebasehosting.googleapis.com/v1beta1/sites/'+site;
const digest=b=>crypto.createHash('sha256').update(b).digest('hex');
function recoveryRequest(){return {url:base+'/releases',method:'POST',body:{type:'SITE_DISABLE',message:'First staging release recovery'}}}
function verifyResponse(status,headers,body,expected){
 assert.equal(status,200);assert.equal(digest(body),expected);
 assert.match(headers.get('content-type')||'',/^text\/html\b/i);
 assert.match(headers.get('cache-control')||'',/\bno-store\b/i);
 assert.match(headers.get('x-robots-tag')||'',/noindex/i);
 assert.match(headers.get('x-robots-tag')||'',/nofollow/i);
 const csp=headers.get('content-security-policy')||'';
 for(const directive of ["default-src 'none'","base-uri 'none'","frame-ancestors 'none'","form-action 'none'"])assert(csp.split(';').map(s=>s.trim()).includes(directive));
}
async function verifyHttps(){
 const r=await fetch('https://boustio-staging.web.app/index.html',{redirect:'error',signal:AbortSignal.timeout(15000)});
 verifyResponse(r.status,r.headers,Buffer.from(await r.arrayBuffer()),digest(fs.readFileSync(__dirname+'/public/index.html')));
}
module.exports={recoveryRequest,verifyResponse,verifyHttps};
if(require.main===module){console.error('Release activation is disabled; import only for isolated tests');process.exitCode=1}
