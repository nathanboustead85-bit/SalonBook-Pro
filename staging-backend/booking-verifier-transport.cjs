'use strict';
// Offline transport preparation. No endpoint is deployed or enabled here.
function createTransport({approved,endpoint,getServiceToken,fetcher=globalThis.fetch}){
 if(approved!==true)return async()=>{throw Error('Verifier disabled');};
 const url=new URL(endpoint);
 if(url.origin!=='https://europe-west2-boustio-staging.cloudfunctions.net'||url.pathname!=='/stagingBookingVerifier'||url.search||url.hash||url.username||url.password)throw Error('Invalid verifier destination');
 if(typeof getServiceToken!=='function'||typeof fetcher!=='function')throw Error('Missing transport dependency');
 return async authorization=>{
  if(typeof authorization!=='string'||authorization.length>16400||!/^Bearer [A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+$/.test(authorization))return null;
  const token=await getServiceToken(url.href);
  if(typeof token!=='string'||!/^ [A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+$/.test(' '+token))throw Error('Missing service identity');
  const response=await fetcher(url.href,{method:'POST',redirect:'error',cache:'no-store',signal:AbortSignal.timeout(5000),headers:{Authorization:'Bearer '+token,'Content-Type':'application/json'},body:JSON.stringify({authorization})});
  if(response.status===401||response.status===403)return null;
  if(response.status!==200||!/^application\/json(?:;|$)/i.test(response.headers.get('content-type')||''))throw Error('Verifier unavailable');
  return response.json();
 };
}
module.exports={createTransport};
