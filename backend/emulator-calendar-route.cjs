"use strict";
const {createCalendarReader}=require("./emulator-calendar-reader.cjs");
function createCalendarRoute(dependencies){
 const read=createCalendarReader(dependencies);
 return async(req,res)=>{
  const send=(status,body)=>{res.writeHead(status,{"Content-Type":"application/json","Cache-Control":"no-store","X-Content-Type-Options":"nosniff"});res.end(JSON.stringify(body));};
  if(!["127.0.0.1","::1","::ffff:127.0.0.1"].includes(req.socket.remoteAddress))return send(403,{error:"Denied"});
  if(req.method!=="GET")return send(405,{error:"Method not allowed"});
  const url=new URL(req.url,"http://127.0.0.1");
  if(url.pathname!=="/api/emulator/calendar")return send(404,{error:"Unavailable"});
  if([...url.searchParams.keys()].join(",")!=="businessId")return send(400,{error:"Invalid request"});
  if(!/^Bearer [^\s]+$/.test(req.headers.authorization||""))return send(401,{error:"Unauthenticated"});
  try{return send(200,await read(req.headers.authorization,url.searchParams.get("businessId")));}catch{return send(403,{error:"Calendar unavailable"});}
 };
}
module.exports={createCalendarRoute};
