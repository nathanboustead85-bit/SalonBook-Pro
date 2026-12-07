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
 }finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
