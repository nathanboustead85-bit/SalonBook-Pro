'use strict';
// Offline preparation only. No exported cloud handler or IAM change.
const {sanitizeBookingResponse}=require('./gateway-response.cjs');
const routes=Object.freeze({
 booking:Object.freeze({method:'POST',path:'/api/synthetic-booking',audience:'https://europe-west2-boustio-staging.cloudfunctions.net/stagingBookingWriter'}),
});
function createGatewayTransport({approved,getServiceToken,fetcher}={}){
 return async({route,authorization,rawBody}={})=>{
  if(approved!==true)throw Error('Gateway disabled');
  if(!Object.hasOwn(routes,route)||typeof authorization!=='string'||authorization.length>16400||!/^Bearer [-\w]+\.[-\w]+\.[-\w]+$/.test(authorization)||!Buffer.isBuffer(rawBody)||rawBody.length>4096)throw Error('Invalid gateway request');
  const target=routes[route];
  const token=await getServiceToken(target.audience);
  if(typeof token!=='string'||token.length>16400||!/^[-\w]+\.[-\w]+\.[-\w]+$/.test(token)||authorization==='Bearer '+token)throw Error('Invalid platform credential');
  return sanitizeBookingResponse(await fetcher(target.audience+target.path,{method:target.method,redirect:'error',cache:'no-store',signal:AbortSignal.timeout(5000),headers:{'X-Serverless-Authorization':'Bearer '+token,Authorization:authorization,'Content-Type':'application/json',Origin:'https://boustio-staging.web.app'},body:rawBody}));
 };
}
module.exports={createGatewayTransport};
