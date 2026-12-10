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
  const keys=[...url.searchParams.keys()].sort().join(",");
  const allowed=["businessId","businessId,from,to","businessId,from,pageSize,to","afterDate,afterId,businessId,from,pageSize,to","businessId,consistent,from,pageSize,to","afterDate,afterId,businessId,consistent,from,pageSize,snapshot,to"];
  if(!allowed.includes(keys))return send(400,{error:"Invalid request"});
  const q=url.searchParams;
  let range;
  if(q.has("from")){
   range={from:q.get("from"),to:q.get("to")};
   if(q.has("pageSize")){
    if(!/^[1-9][0-9]{0,2}$/.test(q.get("pageSize")))return send(400,{error:"Invalid request"});
    range.pageSize=Number(q.get("pageSize"));
   }
   if(q.has("consistent")){
    if(q.get("consistent")!=="1")return send(400,{error:"Invalid request"});
    range.consistent=true;
    if(q.has("snapshot")){if(!/^[a-f0-9]{64}$/.test(q.get("snapshot")))return send(400,{error:"Invalid request"});range.snapshot=q.get("snapshot");}
   }
   if(q.has("afterDate"))range.after={date:q.get("afterDate"),id:q.get("afterId")};
  }
  if(!/^Bearer [^\s]+$/.test(req.headers.authorization||""))return send(401,{error:"Unauthenticated"});
  try{return send(200,await read(req.headers.authorization,url.searchParams.get("businessId"),range));}catch(e){if(e.message==="Calendar changed")return send(409,{error:"Calendar changed; restart refresh"});return send(403,{error:"Calendar unavailable"});}
 };
}
module.exports={createCalendarRoute};
