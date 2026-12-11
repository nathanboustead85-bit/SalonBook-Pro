const assert=require('node:assert/strict');
const {spawn,execFileSync}=require('node:child_process');
const {initializeApp}=require('firebase-admin/app');
const {getAuth}=require('firebase-admin/auth');
const {getFirestore}=require('firebase-admin/firestore');
(async()=>{
 assert.equal(process.env.FIREBASE_AUTH_EMULATOR_HOST,'127.0.0.1:9099');
 assert.equal(process.env.FIRESTORE_EMULATOR_HOST,'127.0.0.1:8080');
 initializeApp({projectId:'demo-boustio-backend'});
 const auth=getAuth();
 const employee=await auth.createUser({email:'device-employee@example.test',password:'Synthetic-test-123!'});
 await auth.setCustomUserClaims(employee.uid,{previewBusiness:'kody-blends'});
 const member=getFirestore().collection('previewBusinesses').doc('kody-blends').collection('memberships').doc(employee.uid);
 let offline=false;
 const http=require('node:http');
 const sockets=new Set();
 const proxy=http.createServer((req,res)=>{
  if(offline){req.socket.destroy();return;}
  if(req.method!=='GET'||!(/^\/api\/business-(calendar|customers)\?/.test(req.url)||req.url==='/api/business-setup?calendar=1')){res.writeHead(404).end();return;}
  const upstream=http.request({hostname:'127.0.0.1',port:5000,path:req.url,method:'GET',headers:{authorization:req.headers.authorization,'x-boustio-synthetic':'emulator-test'}},r=>{res.writeHead(r.statusCode,r.headers);r.pipe(res);});
  upstream.on('error',()=>res.destroy());
  req.on('aborted',()=>upstream.destroy());
  res.on('close',()=>upstream.destroy());
  upstream.end();
 });
 proxy.on('connection',socket=>{sockets.add(socket);socket.on('close',()=>sockets.delete(socket));if(offline)socket.destroy();});
 await new Promise(resolve=>proxy.listen(18766,'127.0.0.1',resolve));
 // Keep the event loop available to forward real HTTP requests from the Android device.
 // Retry only dependency resolution, never a failed security assertion.
 async function prepareDependencies(){
  for(let attempt=1;attempt<=4;attempt++){
   const result=await new Promise((resolve,reject)=>{
    const child=spawn('gradle',['--no-daemon',':app:checkNetworkEmulatorDebugAndroidTestAarMetadata'],{stdio:['ignore','pipe','pipe']});
    let output='';
    for(const stream of [child.stdout,child.stderr])stream.on('data',chunk=>{const line=chunk.toString();output+=line;process.stdout.write(line);});
    child.on('error',reject);child.on('close',code=>resolve({code,output}));
   });
   if(result.code===0)return;
   if(attempt===4||!/(429|Too Many Requests)/i.test(result.output))throw new Error('Android test dependency preparation failed');
   console.log('Maven rate limit; retrying dependency preparation in '+(attempt*30)+' seconds');
   await new Promise(resolve=>setTimeout(resolve,attempt*30000));
  }
 }
 async function runGradle(mode){
  return new Promise((resolve,reject)=>{
   const child=spawn('gradle',['--no-daemon',':app:connectedNetworkEmulatorDebugAndroidTest','-Pandroid.testInstrumentationRunnerArguments.permissionMode='+mode,'--rerun-tasks'],{stdio:'inherit'});
   child.on('error',reject);child.on('exit',resolve);
  });
 }
 try {
 await prepareDependencies();
 for(const [mode,grants,active] of [['both',['READ_CALENDAR','READ_CUSTOMERS'],true],['calendar',['READ_CALENDAR'],true],['customers',['READ_CUSTOMERS'],true],['none',[],false],['both',['READ_CALENDAR','READ_CUSTOMERS'],true]]){
  await member.set({uid:employee.uid,business:'kody-blends',synthetic:true,role:'EMPLOYEE',active,grants});
  assert.equal(await runGradle(mode),0);
  console.log('Android device transport verified: '+mode);
 }
 const db=getFirestore(),business=db.collection('previewBusinesses').doc('kody-blends');
 const owner=await auth.createUser({email:'device-owner@example.test',password:'Synthetic-test-123!'});
 await auth.setCustomUserClaims(owner.uid,{previewBusiness:'kody-blends'});
 await business.collection('memberships').doc(owner.uid).set({uid:owner.uid,business:'kody-blends',synthetic:true,active:true,role:'OWNER'});
 const customer=await auth.createUser({email:'device-customer@example.test',displayName:'Synthetic device customer'});
 const login=await fetch('http://127.0.0.1:9099/identitytoolkit.googleapis.com/v1/accounts:signInWithPassword?key=demo-key',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({email:owner.email,password:'Synthetic-test-123!',returnSecureToken:true})});
 assert.equal(login.status,200);
 const headers={Authorization:'Bearer '+(await login.json()).idToken,'Content-Type':'application/json','X-Boustio-Synthetic':'emulator-test'};
 const catalogue=(await business.get()).data();
 const service=catalogue.services.find(s=>s.active);
 const staff=catalogue.staff.find(s=>s.active&&s.serviceIds.includes(service.id));
 const day=new Date();day.setUTCDate(day.getUTCDate()+28+(8-day.getUTCDay())%7);
 const date=day.toISOString().slice(0,10);
 const input={slug:'kody-blends',service:service.id,staff:staff.id,date,start:'09:00',key:'device-sync',customer:customer.uid};
 // Establish a legitimate synthetic customer history on a separate date.
 const historyDay=new Date(day);historyDay.setUTCDate(historyDay.getUTCDate()-7);
 await business.collection('appointments').doc('synthetic-device-sync-history').create({synthetic:true,owner:customer.uid,serviceId:service.id,staffId:staff.id,date:historyDay.toISOString().slice(0,10),start:'09:00',end:'09:30',status:'cancelled',revision:1});
 // Give the screen a populated calendar before access is withdrawn.
 await business.collection('appointments').doc('synthetic-device-withdrawal').create({
  synthetic:true,owner:customer.uid,serviceId:service.id,staffId:staff.id,
  date:'2027-01-04',start:'08:00',end:'08:30',status:'confirmed',revision:0
 });
 const id='synthetic-device-sync';
 async function webPost(route,body,status){
  const r=await fetch('http://127.0.0.1:5000/api/'+route,{method:'POST',headers,body:JSON.stringify(body)});
  assert.equal(r.status,status,route);
 }
 async function webRead(revision,start,status){
  const r=await fetch('http://127.0.0.1:5000/api/business-calendar?slug=kody-blends&date='+date,{headers});
  assert.equal(r.status,200);
  const rows=(await r.json()).appointments.filter(a=>a.id===id);
  assert.equal(rows.length,1);assert.equal(rows[0].revision,revision);assert.equal(rows[0].start,start);assert.equal(rows[0].status,status);
  const c=await fetch('http://127.0.0.1:5000/api/business-customers?slug=kody-blends',{headers});
  assert.equal(c.status,200);assert.equal((await c.json()).customers.filter(a=>a.id===customer.uid).length,1);
 }
 const newOwner=await auth.createUser({email:'device-onboard@example.test',password:'Synthetic-test-123!'});
 const newCustomer=await auth.createUser({email:'device-onboard-customer@example.test',password:'Synthetic-test-123!'});
 async function tokenFor(email){
  const r=await fetch('http://127.0.0.1:9099/identitytoolkit.googleapis.com/v1/accounts:signInWithPassword?key=demo-key',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({email,password:'Synthetic-test-123!',returnSecureToken:true})});
  assert.equal(r.status,200);return (await r.json()).idToken;
 }
 async function onboardPost(route,token,body,status){
  const r=await fetch('http://127.0.0.1:5000/api/'+route,{method:'POST',headers:{Authorization:'Bearer '+token,'Content-Type':'application/json','X-Boustio-Synthetic':'emulator-test'},body:JSON.stringify(body)});
  assert.equal(r.status,status);return r.json();
 }
 const newOwnerToken=await tokenFor(newOwner.email),newCustomerToken=await tokenFor(newCustomer.email);
 await onboardPost('business-setup',newOwnerToken,{name:'Device new salon'},201);
 const newSlug=(await onboardPost('business-setup',newOwnerToken,{action:'complete',service:'Haircut',duration:30,hours:['09:00','17:00']},200)).setup.slug;
 let newId,newStage=0;
 let raceVerified=false;
 let modificationVerified=false;
 let recoveryVerified=false;
 let manageRecoveryVerified=false;
 const modes={both:['READ_CALENDAR','READ_CUSTOMERS'],calendar:['READ_CALENDAR'],customers:['READ_CUSTOMERS'],none:[]};
 const server=require('node:http').createServer(async(req,res)=>{
  const mode=req.url.slice(1);
  if(req.method==='POST'&&(mode==='large-directory'||mode==='restore-directory')){
   try{
    const batch=getFirestore().batch();
    for(let i=0;i<500;i++){
     const ref=business.collection('appointments').doc('synthetic-device-directory-'+i);
     if(mode==='large-directory')batch.create(ref,{synthetic:true,owner:customer.uid,serviceId:service.id,staffId:staff.id,date:'2026-01-01',start:'09:00',end:'09:30',status:'cancelled',revision:1});
     else batch.delete(ref);
    }
    await batch.commit();res.writeHead(200).end();
   }catch{res.writeHead(500).end();}
   return;
  }
  if(req.method==='POST'&&['new-create','new-move','new-cancel'].includes(mode)){
   try{
    if(mode==='new-create'){
     assert.equal(newStage,0);
     const payload={slug:newSlug,service:'initial-service',staff:'initial-staff',date,start:'09:00',key:'device-onboard'};
     const {chromium}=require('playwright');
     const browser=await chromium.launch();
     try{
      const context=await browser.newContext({serviceWorkers:'block'});
      await context.route('**/*',route=>{
       const origin=new URL(route.request().url()).origin;
       return ['http://127.0.0.1:5000','http://127.0.0.1:9099'].includes(origin)?route.continue():route.abort();
      });
      const page=await context.newPage();
      await page.goto('http://127.0.0.1:5000/book/'+newSlug);
      await page.waitForFunction(()=>!document.querySelector('#service').disabled);
      await page.locator('#service').selectOption('initial-service');
      await page.locator('#staff').selectOption('initial-staff');
      await page.locator('#date').fill(date);
      await page.waitForFunction(()=>!document.querySelector('#time').disabled);
      await page.locator('#time').selectOption('09:00');
      await page.locator('#testEmail').fill(newCustomer.email);
      await page.locator('#testPassword').fill('Synthetic-test-123!');
      await page.locator('#testLogin').click();
      await page.waitForFunction(()=>!document.querySelector('#testConfirm').disabled);
      const pending=page.waitForResponse(r=>r.url().endsWith('/api/synthetic-booking')&&r.request().method()==='POST');
      await page.locator('#testConfirm').click();
      const response=await pending;
      assert.equal(response.status(),201);
      const submitted=response.request().postDataJSON();
      assert.equal(submitted.slug,newSlug);
      assert.equal(submitted.date,date);
      assert.equal(submitted.start,'09:00');
      payload.key=submitted.key;
      newId=(await response.json()).id;
      await page.waitForFunction(()=>document.querySelector('#testResult').textContent.includes('Test appointment confirmed'));
     }finally{await browser.close();}
     assert.equal((await onboardPost('synthetic-booking',newCustomerToken,payload,200)).id,newId);
     await onboardPost('synthetic-booking',newCustomerToken,{...payload,key:'device-onboard-duplicate'},409);
     const records=await db.collection('previewBusinesses').doc(newSlug).collection('appointments').get();
     assert.equal(records.size,1);
     assert.equal(records.docs[0].id,newId);
     assert.equal(records.docs[0].data().revision,0);
     newStage=1;
    }
    if(mode==='new-move'||mode==='new-cancel'){
     const moving=mode==='new-move';
     assert.equal(newStage,moving?1:2);
     const {chromium}=require('playwright');
     const browser=await chromium.launch();
     try{
      const context=await browser.newContext({serviceWorkers:'block'});
      await context.route('**/*',route=>{
       const origin=new URL(route.request().url()).origin;
       return ['http://127.0.0.1:5000','http://127.0.0.1:9099'].includes(origin)?route.continue():route.abort();
      });
      const page=await context.newPage();
      await page.goto('http://127.0.0.1:5000/manage/?slug='+encodeURIComponent(newSlug));
      assert.equal(await page.locator('#business').inputValue(),newSlug);
      await page.locator('#email').fill(newCustomer.email);
      await page.locator('#password').fill('Synthetic-test-123!');
      await page.locator('#login').click();
      await page.waitForFunction(()=>document.querySelector('#history article'));
      assert.equal(await page.locator('#history article').count(),1);
      await page.getByRole('button',{name:moving?'Reschedule preview':'Cancel preview',exact:true}).click();
      if(moving){
       await page.waitForFunction(()=>!document.querySelector('#preview button').disabled);
       await page.getByLabel('Proposed time').selectOption('10:00');
      }
      const pending=page.waitForResponse(r=>r.url().endsWith('/api/synthetic-manage')&&r.request().method()==='POST');
      await page.getByRole('button',{name:moving?'Confirm reschedule test appointment':'Confirm cancel test appointment',exact:true}).click();
      const response=await pending;
      assert.equal(response.status(),200);
      const submitted=response.request().postDataJSON();
      assert.equal(submitted.id,newId);
      assert.equal(submitted.slug,newSlug);
      assert.equal(submitted.revision,moving?0:1);
      assert.equal(submitted.action,moving?'reschedule':'cancel');
      const records=await db.collection('previewBusinesses').doc(newSlug).collection('appointments').get();
      assert.equal(records.size,1);
      assert.equal(records.docs[0].id,newId);
      const record=records.docs[0].data();
      assert.equal(record.revision,moving?1:2);
      assert.equal(record.start,'10:00');
      assert.equal(record.status,moving?'confirmed':'cancelled');
      await page.locator('#refresh').click();
      await page.waitForFunction(expected=>document.querySelector('#history article')?.textContent.includes(expected),moving?'10:00':'cancelled');
      // Independently authenticated customer sessions must converge on the same record.
      const secondToken=await tokenFor(newCustomer.email);
      const readHistory=async token=>{
       const response=await fetch('http://127.0.0.1:5000/api/customer-history?slug='+encodeURIComponent(newSlug),{headers:{Authorization:'Bearer '+token,'X-Boustio-Synthetic':'emulator-test'}});
       assert.equal(response.status,200);
       const rows=(await response.json()).appointments;
       assert.equal(rows.length,1);
       assert.equal(rows[0].id,newId);
       assert.equal(rows[0].revision,moving?1:2);
       assert.equal(rows[0].start,'10:00');
       assert.equal(rows[0].status,moving?'confirmed':'cancelled');
       return rows;
      };
      const [first,second]=await Promise.all([readHistory(newCustomerToken),readHistory(secondToken)]);
      assert.deepEqual(first,second);
      newStage=moving?2:3;
     }finally{await browser.close();}
    }
    res.writeHead(200).end('{}');
   }catch(e){console.error(e);res.writeHead(500).end();}
   return;
  }
  if(req.method==='POST'&&mode==='retry-manage'){
   try{
    const target=new Date(day);target.setUTCDate(target.getUTCDate()+28);
    const date=target.toISOString().slice(0,10),key='device-manage-retry',id='synthetic-'+key;
    await webPost('business-booking',{...input,date,key},201);
    const doc=business.collection('appointments').doc(id);
    async function lostResponse(payload){
     let committed=false;
     const drop=http.createServer((request,response)=>{
      const upstream=http.request({hostname:'127.0.0.1',port:5000,path:'/api/business-manage',method:'POST',headers},r=>{
       r.resume();r.on('end',()=>{if(r.statusCode!==200){response.writeHead(502).end();return;}committed=true;response.destroy();});
      });
      upstream.on('error',()=>response.destroy());upstream.end(JSON.stringify(payload));
     });
     await new Promise(resolve=>drop.listen(0,'127.0.0.1',resolve));
     try{await assert.rejects(fetch('http://127.0.0.1:'+drop.address().port,{method:'POST',signal:AbortSignal.timeout(10000)}));}
     finally{await new Promise(resolve=>drop.close(resolve));}
     assert.equal(committed,true);
    }
    const move={slug:input.slug,id,action:'reschedule',revision:0,date,start:'15:00'};
    await lostResponse(move);
    const moved=(await doc.get()).data();
    assert.equal(moved.revision,1);assert.equal(moved.start,'15:00');assert.equal(moved.status,'confirmed');
    await webPost('business-manage',move,409);
    assert.deepEqual((await doc.get()).data(),moved);
    const cancel={slug:input.slug,id,action:'cancel',revision:1};
    await lostResponse(cancel);
    const cancelled=(await doc.get()).data();
    assert.equal(cancelled.revision,2);assert.equal(cancelled.status,'cancelled');assert.equal(cancelled.start,'15:00');
    await webPost('business-manage',cancel,200);
    await webPost('business-manage',{...move,revision:2},409);
    assert.deepEqual((await doc.get()).data(),cancelled);
    const calendar=await fetch('http://127.0.0.1:5000/api/business-calendar?slug=kody-blends&date='+date,{headers});
    assert.equal(calendar.status,200);
    const rows=(await calendar.json()).appointments.filter(a=>a.id===id);
    assert.equal(rows.length,1);assert.equal(rows[0].revision,2);assert.equal(rows[0].status,'cancelled');assert.equal(rows[0].start,'15:00');
    manageRecoveryVerified=true;
    res.writeHead(200,{'Content-Type':'application/json'}).end(JSON.stringify({date,id}));
   }catch(e){console.error(e);res.writeHead(500).end();}
   return;
  }
  if(req.method==='POST'&&mode==='retry-book'){
   try{
    const target=new Date(day);target.setUTCDate(target.getUTCDate()+21);
    const date=target.toISOString().slice(0,10),key='device-retry',id='synthetic-'+key;
    const payload={...input,date,key};
    // Drop the downstream response only after the real upstream has committed.
    const drop=http.createServer((request,response)=>{
     const upstream=http.request({hostname:'127.0.0.1',port:5000,path:'/api/business-booking',method:'POST',headers},r=>{
      r.resume();r.on('end',()=>{if(r.statusCode!==201){response.writeHead(502).end();return;}response.destroy();});
     });
     upstream.on('error',()=>response.destroy());upstream.end(JSON.stringify(payload));
    });
    await new Promise(resolve=>drop.listen(0,'127.0.0.1',resolve));
    try{await assert.rejects(fetch('http://127.0.0.1:'+drop.address().port,{method:'POST',signal:AbortSignal.timeout(10000)}));}
    finally{await new Promise(resolve=>drop.close(resolve));}
    const doc=business.collection('appointments').doc(id);
    const before=(await doc.get()).data();
    assert.equal(before.status,'confirmed');assert.equal(before.revision,0);
    await webPost('business-booking',payload,200);
    await webPost('business-booking',{...payload,start:'15:00'},409);
    await webPost('business-booking',{...payload,key:'device-retry-other'},409);
    assert.deepEqual((await doc.get()).data(),before);
    const calendar=await fetch('http://127.0.0.1:5000/api/business-calendar?slug=kody-blends&date='+date,{headers});
    assert.equal(calendar.status,200);
    const rows=(await calendar.json()).appointments.filter(a=>a.staffId===staff.id&&a.start==='09:00'&&a.status==='confirmed');
    assert.equal(rows.length,1);assert.equal(rows[0].id,id);
    recoveryVerified=true;
    res.writeHead(200,{'Content-Type':'application/json'}).end(JSON.stringify({date,id,staff:staff.id}));
   }catch(e){console.error(e);res.writeHead(500).end();}
   return;
  }
  if(req.method==='POST'&&mode==='race-modify'){
   try{
    const target=new Date(day);target.setUTCDate(target.getUTCDate()+14);
    const date=target.toISOString().slice(0,10), key='device-modify-race', id='synthetic-'+key;
    await webPost('business-booking',{...input,date,key},201);
    const base={slug:input.slug,id,revision:0};
    const move={...base,action:'reschedule',date,start:'15:00'};
    const cancel={...base,action:'cancel'};
    const results=await Promise.all([move,cancel].map(body=>fetch('http://127.0.0.1:5000/api/business-manage',{method:'POST',headers,body:JSON.stringify(body)})));
    assert.deepEqual(results.map(r=>r.status).sort(),[200,409]);
    const moved=results[0].status===200;
    const expected={id,date,start:moved?'15:00':'09:00',status:moved?'confirmed':'cancelled',revision:1};
    await webPost('business-manage',{...move,start:'09:00'},409);
    const calendar=await fetch('http://127.0.0.1:5000/api/business-calendar?slug=kody-blends&date='+date,{headers});
    assert.equal(calendar.status,200);
    const rows=(await calendar.json()).appointments.filter(a=>a.id===id);
    assert.equal(rows.length,1);
    for(const [field,value] of Object.entries(expected))assert.equal(rows[0][field],value);
    const stored=(await business.collection('appointments').doc(id).get()).data();
    for(const field of ['date','start','status','revision'])assert.equal(stored[field],expected[field]);
    modificationVerified=true;
    res.writeHead(200,{'Content-Type':'application/json'}).end(JSON.stringify(expected));
   }catch(e){console.error(e);res.writeHead(500).end();}
   return;
  }
  if(req.method==='POST'&&mode==='race-book'){
   try{
    const raceDate=new Date(day);raceDate.setUTCDate(raceDate.getUTCDate()+7);
    const raceInput={...input,date:raceDate.toISOString().slice(0,10)};
    const keys=['device-race-a','device-race-b'];
    const responses=await Promise.all(keys.map(key=>fetch('http://127.0.0.1:5000/api/business-booking',{method:'POST',headers,body:JSON.stringify({...raceInput,key})})));
    assert.deepEqual(responses.map(r=>r.status).sort(),[201,409]);
    const winner=keys[responses.findIndex(r=>r.status===201)];
    const loser=keys.find(key=>key!==winner);
    assert.equal((await business.collection('appointments').doc('synthetic-'+loser).get()).exists,false);
    const calendar=await fetch('http://127.0.0.1:5000/api/business-calendar?slug=kody-blends&date='+raceInput.date,{headers});
    assert.equal(calendar.status,200);
    const rows=(await calendar.json()).appointments.filter(a=>a.staffId===staff.id&&a.start===raceInput.start&&a.status==='confirmed');
    assert.equal(rows.length,1);assert.equal(rows[0].id,'synthetic-'+winner);
    raceVerified=true;
    res.writeHead(200,{'Content-Type':'application/json'}).end(JSON.stringify({date:raceInput.date,id:rows[0].id,staff:staff.id,start:raceInput.start}));
   }catch(e){console.error(e);res.writeHead(500).end();}
   return;
  }
  if(req.method==='POST'&&['sync-create','sync-move','sync-cancel'].includes(mode)){
   try{
    if(mode==='sync-create'){await webPost('business-booking',input,201);await webPost('business-booking',input,200);await webRead(0,'09:00','confirmed');}
    if(mode==='sync-move'){await webPost('business-manage',{slug:input.slug,id,action:'reschedule',revision:0,date,start:'15:00'},200);await webRead(1,'15:00','confirmed');}
    if(mode==='sync-cancel'){await webPost('business-manage',{slug:input.slug,id,action:'cancel',revision:1},200);await webRead(2,'15:00','cancelled');}
    res.writeHead(200,{'Content-Type':'application/json'}).end(JSON.stringify({date,id,customer:customer.uid}));
   }catch(e){console.error(e);res.writeHead(500).end();}
   return;
  }
  if(req.method==='POST'&&(mode==='offline'||mode==='online')){
   offline=mode==='offline';
   if(offline)for(const socket of sockets)socket.destroy();
   res.writeHead(200).end();return;
  }
  if(req.method!=='POST'||!Object.hasOwn(modes,mode)){res.writeHead(404).end();return;}
  try{await member.set({uid:employee.uid,business:'kody-blends',synthetic:true,role:'EMPLOYEE',active:mode!=='none',grants:modes[mode]});res.writeHead(200).end();}
  catch{res.writeHead(500).end();}
 });
 await new Promise(resolve=>server.listen(18765,'127.0.0.1',resolve));
 try{
  execFileSync('adb',['logcat','-c']);
  const code=await new Promise((resolve,reject)=>{
   const child=spawn('gradle',['--no-daemon',':app:connectedNetworkEmulatorDebugAndroidTest','-Pandroid.testInstrumentationRunnerArguments.permissionMode=screen','--rerun-tasks'],{stdio:'inherit'});
   child.on('error',reject);child.on('exit',resolve);
  });
  assert.equal(code,0);
  const screenLogs=execFileSync('adb',['logcat','-d','-s','BoustioEmployee:I'],{encoding:'utf8',maxBuffer:4*1024*1024});
  for(const marker of ['CUSTOMER_SEARCH_SCREEN_VERIFIED','OFFLINE_PERMISSION_WITHDRAWAL_VERIFIED','LARGE_DIRECTORY_SEARCH_VERIFIED']){
   assert.ok(screenLogs.includes(marker),'Missing device evidence: '+marker);
   console.log(marker);
  }
  assert.equal(newStage,3,'New business screen lifecycle must execute');
  assert.equal(raceVerified,true,'Concurrent booking stage must execute');
  assert.equal(modificationVerified,true,'Concurrent modification stage must execute');
  assert.equal(recoveryVerified,true,'Lost confirmation recovery stage must execute');
  assert.equal(manageRecoveryVerified,true,'Lost modification confirmation stage must execute');
  console.log('Lost reschedule and cancellation confirmation recovery verified');
  console.log('Lost booking confirmation and retry protection verified');
  console.log('Concurrent modification and stale revision protection verified');
  console.log('Concurrent backend booking and Android read verification passed');
  console.log('Android active screen permission lifecycle verified');
 }finally{await new Promise(resolve=>server.close(resolve));}
 // Existing tokens must not retain access after membership withdrawal.
 const employeeTokens=await Promise.all([tokenFor(employee.email),tokenFor(employee.email)]);
 const readEmployee=(token,slug,resource)=>fetch('http://127.0.0.1:5000/api/business-'+resource+'?slug='+encodeURIComponent(slug)+(resource==='calendar'?'&date='+date:''),{headers:{Authorization:'Bearer '+token,'X-Boustio-Synthetic':'emulator-test'}});
 await member.set({uid:employee.uid,business:'kody-blends',synthetic:true,role:'EMPLOYEE',active:true,grants:modes.both});
 for(const token of employeeTokens){
  for(const resource of ['calendar','customers']){
   assert.equal((await readEmployee(token,'kody-blends',resource)).status,200);
   // Fixed catalogue endpoints reject unknown slugs before authorisation.
   assert.equal((await readEmployee(token,'demo-boustio',resource)).status,403);
   const unsupported=await readEmployee(token,newSlug,resource);
   assert.equal(unsupported.status,400);
   const deniedBody=await unsupported.json();
   assert.equal(Object.hasOwn(deniedBody,'appointments'),false);
   assert.equal(Object.hasOwn(deniedBody,'customers'),false);
  }
 }
 await member.update({active:false,grants:[]});
 const denied=await Promise.all(employeeTokens.flatMap(token=>['calendar','customers'].map(resource=>readEmployee(token,'kody-blends',resource))));
 for(const response of denied)assert.equal(response.status,403);
 // Final integrated negative checks: unauthenticated and unmarked requests fail closed.
 const calendarUrl='http://127.0.0.1:5000/api/business-calendar?slug=kody-blends&date='+date;
 const probes=[
  [calendarUrl,{headers:{'X-Boustio-Synthetic':'emulator-test'}},401],
  [calendarUrl,{headers:{Authorization:'Bearer invalid-token','X-Boustio-Synthetic':'emulator-test'}},401],
  [calendarUrl,{headers:{Authorization:'Bearer '+employeeTokens[0]}},403],
  [calendarUrl,{headers:{Authorization:'Bearer '+newCustomerToken,'X-Boustio-Synthetic':'emulator-test'}},403]
 ];
 for(const [url,options,status] of probes){
  const response=await fetch(url,options);
  assert.equal(response.status,status);
  assert.deepEqual(await response.json(),{error:'Unavailable'});
  assert.equal(response.headers.get('cache-control'),'no-store');
 }
 const finalRecord=(await db.collection('previewBusinesses').doc(newSlug).collection('appointments').doc(newId).get()).data();
 assert.equal(finalRecord.revision,2);
 assert.equal(finalRecord.status,'cancelled');
 assert.equal(finalRecord.start,'10:00');
 await member.delete();
 console.log('Integrated authentication denial, privacy and final record integrity verified');
 console.log('Concurrent stale employee sessions and cross-business isolation verified');
 }finally{for(const socket of sockets)socket.destroy();await new Promise(resolve=>proxy.close(resolve));}
})().catch(e=>{console.error(e);process.exitCode=1});
