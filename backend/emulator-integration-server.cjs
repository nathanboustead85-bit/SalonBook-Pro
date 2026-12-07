"use strict";
const {createServer}=require("node:http");
const {readFile}=require("node:fs/promises");
const {join}=require("node:path");
const {createWebsiteBookingRoute}=require("./emulator-website-booking-route.cjs");
const {createCalendarRoute}=require("./emulator-calendar-route.cjs");
function createIntegrationServer(dependencies){
 const booking=createWebsiteBookingRoute(dependencies);
 const calendar=createCalendarRoute(dependencies);
 return createServer(async(req,res)=>{
  const path=new URL(req.url,"http://127.0.0.1").pathname;
  if(path==="/api/emulator/bookings")return booking(req,res);
  if(path==="/api/emulator/calendar")return calendar(req,res);
  const send=(code,body,type="application/json")=>{res.writeHead(code,{"Content-Type":type,"Cache-Control":"no-store","X-Content-Type-Options":"nosniff","Referrer-Policy":"no-referrer"});res.end(body);};
  if(req.socket.remoteAddress!=="127.0.0.1"||req.headers.host!=="127.0.0.1:8766")return send(404,"{}");
  const assets={"/":"signature-emulator-booking.html","/signature-emulator-booking.mjs":"signature-emulator-booking.mjs","/emulator-booking-form.mjs":"emulator-booking-form.mjs","/emulator-booking-client.mjs":"emulator-booking-client.mjs"};
  if(req.method==="GET"&&Object.hasOwn(assets,path)){
   try{return send(200,await readFile(join(__dirname,"../web",assets[path])),path==="/"?"text/html; charset=utf-8":"text/javascript; charset=utf-8");}catch{return send(404,"{}");}
  }
  if(path==="/api/emulator/signin"&&req.method==="POST"){
   if(req.headers.origin!=="http://127.0.0.1:8766"||req.headers["content-type"]!=="application/json")return send(403,"{}");
   try{
    let size=0;const chunks=[];
    for await(const chunk of req){size+=chunk.length;if(size>4096)return send(413,"{}");chunks.push(chunk);}
    const body=JSON.parse(Buffer.concat(chunks).toString("utf8"));
    if(body.email!=="unified-android@example.test"||typeof body.password!=="string")return send(403,"{}");
    const host=process.env.FIREBASE_AUTH_EMULATOR_HOST;
    if(!/^127\.0\.0\.1:\d+$/.test(host||""))return send(403,"{}");
    const response=await fetch("http://"+host+"/identitytoolkit.googleapis.com/v1/accounts:signInWithPassword?key=fake-api-key",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({email:body.email,password:body.password,returnSecureToken:true}),redirect:"error"});
    if(!response.ok)return send(401,"{}");
    const result=await response.json();
    const identity=await dependencies.auth.verifyIdToken(result.idToken);
    if(identity.email!==body.email||!identity.email_verified)return send(403,"{}");
    return send(200,JSON.stringify({uid:identity.uid,token:result.idToken}));
   }catch{return send(401,"{}");}
  }
  return send(404,"{}");
 });
}
module.exports={createIntegrationServer};
