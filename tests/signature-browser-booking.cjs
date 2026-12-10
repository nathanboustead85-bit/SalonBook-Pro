"use strict";
const {chromium}=require("playwright");
const assert=require("node:assert/strict");
(async()=>{
 if(process.env.BOUSTIO_WAIT_FOR_ANDROID==="1"){const fs=require("node:fs/promises");let ready=false;for(let i=0;i<180;i++){try{await fs.access(process.env.BOUSTIO_ANDROID_READY);ready=true;break;}catch{await new Promise(r=>setTimeout(r,1000));}}assert.ok(ready,"Android calendar readiness not observed");}
 const browser=await chromium.launch({headless:true});
 try{
 const page=await browser.newPage({viewport:{width:390,height:844},locale:"en-GB",timezoneId:"Europe/London"});
 await page.goto("http://127.0.0.1:8766/");
 await page.locator("#email").fill("unified-android@example.test");
 await page.locator("#password").fill("SyntheticTest123!");
 await page.locator("#signin button").click();
 await page.locator("#bookingPanel").waitFor({state:"visible"});
 const date=new Date(Date.now()+3*86400000).toISOString().slice(0,10);
 await page.locator("#date").fill(date);
 await page.locator("#time").selectOption("10:00");
 const response=page.waitForResponse(r=>r.url().endsWith("/api/emulator/bookings")&&r.request().method()==="POST");
 await page.locator("#booking button").click();
 const result=await response;assert.equal(result.status(),200);
 await page.waitForFunction(()=>document.querySelector("#status").textContent==="Your appointment is confirmed.");
 if(process.env.BOUSTIO_EVIDENCE_DIR){
 const fs=require("node:fs/promises");const path=require("node:path");
 await fs.mkdir(process.env.BOUSTIO_EVIDENCE_DIR,{recursive:true});
 await page.screenshot({path:path.join(process.env.BOUSTIO_EVIDENCE_DIR,"website-confirmation.png"),fullPage:true,mask:[page.locator("#email"),page.locator("#password")]});
 }
 const draft=result.request().postDataJSON();
 const token=result.request().headers().authorization;
 const calendar=await page.request.get("/api/emulator/calendar?businessId="+encodeURIComponent(draft.businessId),{headers:{authorization:token}}).catch(()=>page.request.get("http://127.0.0.1:8766/api/emulator/calendar?businessId="+encodeURIComponent(draft.businessId),{headers:{authorization:token}}));
 assert.equal(calendar.status(),200);
 const payload=await calendar.json();
 console.log("Browser booking confirmed:",draft.appointmentId);
 assert.equal(payload.appointments.filter(a=>a.id===draft.appointmentId&&a.start==="10:00"&&a.status==="confirmed").length,1);
 if(process.env.BOUSTIO_WAIT_FOR_ANDROID==="1"){
 const {execFileSync}=require("node:child_process");
 let offline=false;
 for(let i=0;i<90;i++){
  if(execFileSync("adb",["logcat","-d","-s","BoustioSync:I"],{encoding:"utf8",timeout:5000}).includes("ANDROID_OFFLINE_FOR_BOOKING")){offline=true;break;}
  await new Promise(r=>setTimeout(r,500));
 }
 assert.ok(offline,"Android offline readiness not observed");
 const offlineStart=Date.now(), expected=[];
 for(const time of ["11:00","12:00","13:00"]){
 await page.reload();
 await page.locator("#email").fill("unified-android@example.test");
 await page.locator("#password").fill("SyntheticTest123!");
 await page.locator("#signin button").click();
 await page.locator("#bookingPanel").waitFor({state:"visible"});
 await page.locator("#date").fill(date);
 await page.locator("#time").selectOption(time);
 const pending=page.waitForResponse(r=>r.url().endsWith("/api/emulator/bookings")&&r.request().method()==="POST");
 await page.locator("#booking button").click();
 const offlineResult=await pending;assert.equal(offlineResult.status(),200);
 await page.waitForFunction(()=>document.querySelector("#status").textContent==="Your appointment is confirmed.");
 const offlineDraft=offlineResult.request().postDataJSON();
 const check=await page.request.get("http://127.0.0.1:8766/api/emulator/calendar?businessId="+encodeURIComponent(offlineDraft.businessId),{headers:{authorization:offlineResult.request().headers().authorization}});
 assert.equal(check.status(),200);
 assert.equal((await check.json()).appointments.filter(a=>a.id===offlineDraft.appointmentId&&a.start===time&&a.status==="confirmed").length,1);
 expected.push({id:offlineDraft.appointmentId,time});
 }
 assert.equal(new Set(expected.map(a=>a.id)).size,3);
 const command=async body=>page.request.post("http://127.0.0.1:8766/test/owner-command",{headers:{authorization:token},data:{businessId:draft.businessId,actorId:draft.businessId,expectedRevision:1,requestId:require("node:crypto").randomUUID(),...body}});
 const cancelled=await command({action:"cancel",appointmentId:expected[0].id});assert.equal(cancelled.status(),200);
 const moved=await command({action:"reschedule",appointmentId:expected[1].id,serviceId:"cut",staffId:"staff",date,startTime:"14:00"});assert.equal(moved.status(),200);
 const final=await page.request.get("http://127.0.0.1:8766/api/emulator/calendar?businessId="+encodeURIComponent(draft.businessId),{headers:{authorization:token}});assert.equal(final.status(),200);
 const rows=(await final.json()).appointments;assert.equal(rows.length,5);
 assert.equal(rows.filter(a=>a.id===expected[0].id&&a.start==="11:00"&&a.status==="cancelled"&&a.revision===2).length,1);
 assert.equal(rows.filter(a=>a.id===expected[1].id&&a.start==="14:00"&&a.status==="confirmed"&&a.revision===2).length,1);
 assert.equal(rows.filter(a=>a.start==="12:00").length,0);
 console.log("OFFLINE_OWNER_COMMANDS_VERIFIED");
 await new Promise(r=>setTimeout(r,Math.max(0,120000-(Date.now()-offlineStart))));
 execFileSync("adb",["shell","run-as","uk.co.boustio.staging","touch","cache/offline-booking-confirmed"],{timeout:5000});
 console.log("OFFLINE_BROWSER_BOOKING_CONFIRMED");
 }
 }finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
