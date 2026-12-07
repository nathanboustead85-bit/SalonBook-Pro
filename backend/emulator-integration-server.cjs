"use strict";
const {createServer}=require("node:http");
const {createWebsiteBookingRoute}=require("./emulator-website-booking-route.cjs");
const {createCalendarRoute}=require("./emulator-calendar-route.cjs");
function createIntegrationServer(dependencies){
 const booking=createWebsiteBookingRoute(dependencies);
 const calendar=createCalendarRoute(dependencies);
 return createServer((req,res)=>{
  const path=new URL(req.url,"http://127.0.0.1").pathname;
  if(path==="/api/emulator/bookings")return booking(req,res);
  if(path==="/api/emulator/calendar")return calendar(req,res);
  res.writeHead(404,{"Cache-Control":"no-store"});res.end();
 });
}
module.exports={createIntegrationServer};
