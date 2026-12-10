"use strict";
const {createRestrictedWriter}=require("./restricted-emulator-booking-writer.cjs");
// Mount only on an isolated loopback test server; never export as a cloud function.
function createWebsiteBookingRoute(dependencies){
 const write=createRestrictedWriter(dependencies);
 return async function route(req,res){
  res.setHeader("Cache-Control","no-store");
  res.setHeader("Content-Type","application/json");
  const reply=(status,body)=>{res.statusCode=status;res.end(JSON.stringify(body));};
  if(req.method!=="POST"||req.url!=="/api/emulator/bookings")return reply(404,{error:"Not found"});
  if(!["127.0.0.1","::1","::ffff:127.0.0.1"].includes(req.socket.remoteAddress))return reply(403,{error:"Loopback required"});
  if(!/^application\/json(?:;|$)/i.test(req.headers["content-type"]||""))return reply(415,{error:"JSON required"});
  if(!/^Bearer \S+$/.test(req.headers.authorization||""))return reply(401,{error:"Authentication required"});
  let body;
  try{
   let size=0;const chunks=[];
   for await(const chunk of req){size+=chunk.length;if(size>16384)return reply(413,{error:"Request too large"});chunks.push(chunk);}
   body=JSON.parse(Buffer.concat(chunks).toString("utf8"));
  }catch{return reply(400,{error:"Invalid request"});}
  if(!body||body.action!=="create"||!body.requestId||!body.appointmentId)return reply(400,{error:"Invalid booking"});
  try{return reply(200,{receipt:await write(req.headers.authorization,body)});}
  catch(e){if(e.code===10||e.code==="ABORTED"||e.code==="BOOKING_BUSY"){res.setHeader("Retry-After","2");return reply(503,{error:"Booking temporarily busy. Retry the same request."});}const m=String(e.message);return reply(/Unauthenticated/i.test(m)?401:/Denied/i.test(m)?403:409,{error:"Booking not confirmed"});}
 };
}
module.exports={createWebsiteBookingRoute};
