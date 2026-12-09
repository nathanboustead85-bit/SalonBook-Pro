'use strict';
// Offline transport preparation. No endpoint is deployed or enabled here.
const MAX_RESPONSE_BYTES=4096;
async function readBoundedSession(response){
 const reader=response.body?.getReader();
 if(!reader)throw Error('Missing verifier response');
 const chunks=[];
 let size=0,complete=false;
 try{
  while(true){
   const {done,value}=await reader.read();
   if(done){complete=true;break;}
   size+=value.byteLength;
   if(size>MAX_RESPONSE_BYTES)throw Error('Verifier response too large');
   chunks.push(Buffer.from(value));
  }
  return JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(Buffer.concat(chunks,size)));
 }finally{
  if(!complete)await reader.cancel().catch(()=>{});
  reader.releaseLock();
 }
}
function createTransport({approved,endpoint,getServiceToken,fetcher=globalThis.fetch}){
 if(approved!==true)return async()=>{throw Error('Verifier disabled');};
 const url=new URL(endpoint);
 if(url.origin!=='https://europe-west2-boustio-staging.cloudfunctions.net'||url.pathname!=='/stagingBookingVerifier'||url.search||url.hash||url.username||url.password)throw Error('Invalid verifier destination');
 if(typeof getServiceToken!=='function'||typeof fetcher!=='function')throw Error('Missing transport dependency');
 return async authorization=>{
  if(typeof authorization!=='string'||authorization.length>16400||!/^Bearer [A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+$/.test(authorization))return null;
  const token=await getServiceToken(url.href);
  if(typeof token!=='string'||token.length>16400)throw Error('Invalid service identity');
  if(typeof token!=='string'||!/^ [A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+$/.test(' '+token))throw Error('Missing service identity');
  const response=await fetcher(url.href,{method:'POST',redirect:'error',cache:'no-store',signal:AbortSignal.timeout(5000),headers:{Authorization:'Bearer '+token,'Content-Type':'application/json'},body:JSON.stringify({authorization})});
  if(response.status===401||response.status===403)return null;
  if(response.status!==200||!/^application\/json(?:;|$)/i.test(response.headers.get('content-type')||''))throw Error('Verifier unavailable');
  const session=await readBoundedSession(response);
  if(!session||typeof session!=='object'||Array.isArray(session)||Object.keys(session).sort().join(',')!=='emailVerified,expiresAt,projectId,provider,revoked,uid,verified')throw Error('Invalid verifier response');
  return session;
 };
}
module.exports={createTransport};
