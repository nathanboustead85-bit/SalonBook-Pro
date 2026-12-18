require('./booking-lease-recovery.test.cjs');
require('../tests/payment-architecture.test.cjs');
require('../tests/coming-soon.test.cjs');
const assert = require('node:assert/strict');
const { test } = require('node:test');
const { initializeApp, deleteApp } = require('firebase-admin/app');
const { getAuth } = require('firebase-admin/auth');
const { getFirestore } = require('firebase-admin/firestore');

test('customer booking and employee calendar enforce independent identities and current access', async () => {
  assert.equal(process.env.GCLOUD_PROJECT, 'demo-boustio-backend');
  assert.equal(process.env.FIREBASE_AUTH_EMULATOR_HOST, '127.0.0.1:9099');
  assert.equal(process.env.FIRESTORE_EMULATOR_HOST, '127.0.0.1:8080');
  const app = initializeApp({ projectId: 'demo-boustio-backend' });
  const auth = getAuth(app);
  const db = getFirestore(app);
  const slug = 'kody-blends';
  const business = db.collection('previewBusinesses').doc(slug);
  const password = 'Synthetic-test-123!';
  const day = new Date();
  day.setUTCDate(day.getUTCDate() + 14 + (8 - day.getUTCDay()) % 7);
  const date = day.toISOString().slice(0, 10);

  async function createIdentity(role, previewBusiness) {
    const email = role + '-access-regression@example.test';
    const user = await auth.createUser({ email, password, emailVerified: true });
    if (previewBusiness) await auth.setCustomUserClaims(user.uid, { previewBusiness });
    const response = await fetch('http://127.0.0.1:9099/identitytoolkit.googleapis.com/v1/accounts:signInWithPassword?key=demo-key', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email, password, returnSecureToken: true })
    });
    assert.equal(response.status, 200);
    const { idToken } = await response.json();
    const claims = await auth.verifyIdToken(idToken, true);
    assert.equal(claims.uid, user.uid);
    assert.equal(claims.previewBusiness, previewBusiness);
    return { uid: user.uid, token: idToken, authTime: claims.auth_time };
  }

  async function emulatorResponse(path, token, body) {
    const response = await fetch('http://127.0.0.1:5000/api/' + path, {
      method: body ? 'POST' : 'GET',
      headers: {
        Authorization: 'Bearer ' + token,
        'Content-Type': 'application/json',
        'X-Boustio-Synthetic': 'emulator-test'
      },
      body: body && JSON.stringify(body)
    });
    assert.equal(response.headers.get('cache-control'), 'no-store');
    return {status:response.status,body:await response.json()};
  }

  async function request(path, token, status, body) {
    const response=await emulatorResponse(path,token,body);
    assert.equal(response.status,status,path);
    const data=response.body;
    if (status >= 400) assert.deepEqual(data, { error: 'Unavailable' });
    return data;
  }

  try {
    {
      const {withLease}=require('./booking-lease.cjs');
      const scope='queue-test';
      const ref=db.collection('syntheticBookingLeases').doc(scope);
      await ref.create({expiresAt:Date.now()-1});
      let active=0;
      const operation=()=>withLease(db,scope,async()=>{
        active++;
        assert.equal(active,1);
        await new Promise(resolve=>setTimeout(resolve,80));
        active--;
      });
      await Promise.all([operation(),operation()]);
      await assert.rejects(withLease(db,scope,async()=>{throw Error('fixture error');}),/fixture error/);
      assert.equal((await ref.get()).exists,false);
    }
    {
      const owner=await createIdentity('shop-owner');
      const other=await createIdentity('shop-other');
      const details={action:'complete',service:'Haircut',duration:30,hours:['09:00','17:00']};
      const setup=async account=>(await request('business-setup',account.token,200,details)).setup.slug;
      await request('business-setup',owner.token,201,{name:'Sample Cuts'});
      const choice={name:'Second Salon',paymentPreference:'square'};
      await request('business-setup',other.token,400,{...choice,paymentPreference:'connected'});
      await request('business-setup',other.token,400,{...choice,paid:true});
      await request('business-setup',other.token,201,choice);
      await request('business-setup',other.token,200,choice);
      const choiceRef=db.collection('syntheticBusinessSetup').doc(other.uid);
      const storedChoice=(await choiceRef.get()).data();
      try{
        for(const paymentPreference of ['connected',null,'',{status:'active'}]){
          const damaged={...storedChoice,paymentPreference};
          await choiceRef.set(damaged);
          await request('business-setup',other.token,409);
          await request('business-setup',other.token,409,{name:choice.name});
          await request('business-setup',other.token,409,details);
          assert.deepEqual((await choiceRef.get()).data(),damaged);
        }
      }finally{await choiceRef.set(storedChoice);}
      await request('business-setup',owner.token,200,{name:'Sample Cuts',paymentPreference:'later'});
      await request('business-setup',other.token,409,{...choice,paymentPreference:'stripe'});
      assert.equal((await request('business-setup',other.token,200)).setup.paymentPreference,'square');
      assert.equal((await request('business-setup',owner.token,200)).setup.paymentPreference,undefined);
      const slug=await setup(owner), second=await setup(other);
      assert.notEqual(slug,second);
      const ref=db.collection('previewBusinesses').doc(slug);
      // Equal timestamps exercise Firestore's document ID tie-breaker.
      {
        const sessions=ref.collection('practiceImports');
        const approvedAt=Date.now()-1000;
        const summary={slug,customers:1,appointments:0,issues:[],synthetic:true};
        const row={uid:owner.uid,approvedAt,summary,result:{...summary,approved:true}};
        const ids=Array.from({length:101},(_,i)=>'00000000-0000-4000-8000-'+String(i).padStart(12,'0'));
        const seed=db.batch();
        for(const id of ids)seed.create(sessions.doc(id),row);
        await seed.commit();
        const page={action:'history',slug,paged:true};
        const read=(body,status=200,actor=owner)=>request('smart-import',actor.token,status,body);
        try{
          const first=await read(page);
          assert.equal(first.history.length,50);
          assert.equal(first.nextCursor,first.history.at(-1).token);
          assert.deepEqual(await read({action:'history',slug}),{slug,synthetic:true,history:first.history});
          const next={...page,cursor:first.nextCursor};
          await read(next,403,other);
          await read({...next,slug:second},409,other);
          for(const cursor of [null,42,'../other','',[],{}])await read({...page,cursor},400);
          await read({...next,paged:false},400);
          const middle=await read(next);
          assert.equal(middle.history.length,50);
          assert.equal(middle.nextCursor,middle.history.at(-1).token);
          const last=await read({...page,cursor:middle.nextCursor});
          assert.equal(last.nextCursor,null);
          assert.deepEqual([...first.history,...middle.history,...last.history].map(r=>r.token),ids.slice().reverse());
          assert.deepEqual(await read(next),middle);
          const anchor=sessions.doc(first.nextCursor);
          await anchor.update({uid:other.uid});
          await read(next,409);
          await anchor.delete();
          await read(next,409);
          console.log('Smart Import paged 101 tied approvals without omissions or foreign cursors');
        }finally{
          const cleanup=db.batch();
          for(const id of ids)cleanup.delete(sessions.doc(id));
          await cleanup.commit();
        }
      }
      // Owner reads span multiple dates. A full calendar must never be
      // confused with an empty calendar or reveal another subscriber's rows.
      {
        const path='business-setup?calendar=1';
        const visits=ref.collection('appointments');
        const fresh=()=>visits.doc('synthetic-'+visits.doc().id);
        const fixtures=Array.from({length:500},fresh);
        const extra=fresh();
        const entry={synthetic:true,status:'cancelled',staffId:'initial-staff',serviceId:'initial-service',
          start:'09:00',end:'09:30',revision:1,owner:'synthetic-guest',notes:'private fixture'};
        const separate=await request(path,other.token,200);
        assert.equal(separate.slug,second);
        assert.deepEqual(separate.appointments,[]);
        const seed=db.batch();
        fixtures.forEach((row,i)=>seed.create(row,{...entry,date:i%2?'2032-02-29':'2032-03-01'}));
        await seed.commit();
        try{
          const full=await request(path,owner.token,200);
          assert.equal(full.slug,slug);
          assert.deepEqual(full.appointments.map(a=>a.id).sort(),fixtures.map(row=>row.id).sort());
          full.appointments.forEach((row,i)=>{
            assert.equal(row.date,i<250?'2032-02-29':'2032-03-01');
            assert.deepEqual(Object.keys(row).sort(),['date','end','id','revision','service','staff','start','status']);
          });
          const {book}=require('./transactions.cjs');
          const input={slug,service:'initial-service',staff:'initial-staff',date,start:'11:00',key:'owner-bound'};
          assert.equal((await book(input,owner.uid)).status,409);
          assert.equal((await visits.doc('synthetic-owner-bound').get()).exists,false);
          assert.deepEqual(await request(path,owner.token,200),full);
          await extra.create({...entry,date:'2032-03-02'});
          try{
            await request(path,owner.token,404);
            assert.deepEqual(await request(path,other.token,200),separate);
          }finally{await extra.delete();}
          assert.deepEqual(await request(path,owner.token,200),full);
          await fixtures.pop().delete();
          const finalVisit=await book(input,owner.uid);
          assert.equal(finalVisit.status,201);
          fixtures.push(visits.doc(finalVisit.id));
          assert.equal((await book(input,owner.uid)).status,200);
          assert.equal((await request(path,owner.token,200)).appointments.length,500);
        }finally{
          const cleanup=db.batch();
          for(const row of fixtures)cleanup.delete(row);
          await cleanup.commit();
        }
        assert.deepEqual((await request(path,owner.token,200)).appointments,[]);
        console.log('Owner calendar 500/501 multi-day projection, tenant isolation and recovery verified');
      }
      const plan=ref.collection('privatePreview').doc('subscription');
      {
        const customer=await createIdentity('checkout-guest');
        const profile=(await ref.get()).data();
        const original=profile.services;
        await ref.update({services:original.map(s=>({...s,price:65}))});
        const input={slug,service:'initial-service',staff:'initial-staff',date,start:'11:00',key:'checkout-fixture'};
        const submit=(checkout,status)=>request('synthetic-booking',customer.token,status,{...input,checkout});
        const preview=await submit('preview',200);
        assert.deepEqual(preview.quote,{version:0,totalMinor:6500,depositMinor:1625});
        const doc=ref.collection('appointments').doc('synthetic-'+input.key);
        await submit('required:0:6500:1',412);
        await submit('full:1:6500:1625',412);
        assert.equal((await doc.get()).exists,false);
        await submit('required:0:6500:1625',201);
        await submit('required:0:6500:1625',200);
        const recovered=await request('synthetic-booking',customer.token,200,input);
        assert.equal(recovered.id,doc.id);
        await submit('full:0:6500:1625',409);
        assert.equal((await doc.get()).data().checkout.selectedMinor,1625);
        const savedTerms=(await doc.get()).data().checkout;
        try{
          for(const checkout of [null,{...savedTerms,selectedMinor:6500},{...savedTerms,version:'0'},
              {...savedTerms,totalMinor:6501},{...savedTerms,depositMinor:6501},{...savedTerms,choice:'preview'}]){
            await doc.update({checkout});
            const before=await doc.get();
            await submit('required:0:6500:1625',409);
            const legacy=await fetch('http://127.0.0.1:5000/api/synthetic-booking',{
              method:'POST',headers:{Authorization:'Bearer '+customer.token,'X-Boustio-Synthetic':'emulator-test',
                'Content-Type':'application/json'},body:JSON.stringify(input)
            });
            assert.equal(legacy.status,409);
            assert.equal((await legacy.json()).id,undefined);
            assert.ok(before.updateTime.isEqual((await doc.get()).updateTime));
          }
        }finally{await doc.update({checkout:savedTerms});}
        await submit('required:0:6500:1625',200);
        const full={...savedTerms,choice:'full:0:6500:1625',selectedMinor:6500};
        await doc.update({checkout:full});
        await submit(full.choice,200);
        await submit(savedTerms.choice,409);
        await doc.delete();
        await ref.update({services:original});
      }
      {
        const person={name:'Test Client',email:'client@example.test',date:'',start:'',service:'',staff:''};
        const visit={...person,date,start:'10:00',service:'Haircut',staff:'Test professional'};
        const rows=[visit,{...person,email:'two@example.test',name:'Second Client'}];
        const preview={slug,action:'preview',rows};
        const send=(data,status=200,who=owner)=>request('smart-import',who.token,status,data);
        await send(preview,403,other);
        await send(preview,401,{token:''});
        await send({...preview,rows:Array(101).fill(person)},400);
        const contacts=ref.collection('importContacts'),calendar=ref.collection('appointments');
        for(const bad of [[person,person],[visit,visit],[person,{...person,name:'Other'}],
            [visit,{...visit,email:'more@example.test',start:'10:15'}],
            [{...person,email:'not-a-test-email'}],[{...visit,service:'Unknown'}],[{...visit,start:'18:00'}]]){
          const checked=await send({...preview,rows:bad});
          assert.ok(checked.issues.length);
          assert.equal(checked.token,undefined);
        }
        const durations={slug,action:'appointmentDurations'};
        await send(durations,403,other);
        const choices={slug,action:'appointmentChoices'};
        await send(choices,403,other);
        await send({...choices,extra:true},400);
        const options=await send(choices);
        assert.ok(options.services.includes('Haircut'));
        assert.ok(options.staff.some(s=>s.name==='Test professional'&&s.services.includes('Haircut')));
        assert.ok(options.staff.every(s=>Object.keys(s).sort().join(',')==='name,services'));
        {
          const entries=[{kind:'service',source:'a'.repeat(64),target:'Haircut'},
            {kind:'staff',source:'b'.repeat(64),target:'Test professional'}];
          const save={slug,action:'saveMatches',name:'Practice salon',entries};
          await send(save,403,other);
          await send({...save,entries:[{...entries[0],source:'Client name'}]},400);
          await send({...save,entries:[entries[0],entries[0]]},400);
          await send({...save,entries:[{...entries[0],target:'Inactive'}]},409);
          const saved=await send(save);
          const id=saved.templates[0].id;
          await send(save,409);
          const load={slug,action:'loadMatches',id};
          assert.deepEqual((await send(load)).entries,entries);
          await send({...load,slug:second},409,other);
          assert.deepEqual((await send({...choices,slug:second},200,other)).templates,[]);
          const stored=(await ref.collection('privatePreview').doc('appointmentTemplates').get()).data();
          assert.ok(!JSON.stringify(stored).includes('Test professional'));
          const templatesRef=ref.collection('privatePreview').doc('appointmentTemplates');
          const original=stored.templates[0],entry=original.entries[0];
          const changed=patch=>[{...original,entries:[{...entry,...patch}]}];
          try{
            for(const templates of [null,[original,original],[{...original,name:{nested:'invalid'}}],
                [{...original,entries:[entry,entry]}],changed({source:'unhashed'}),
                changed({kind:'unknown'}),changed({target:'raw label'})]){
              await templatesRef.set({templates});
              await send(choices,409);
              await send(load,409);
              await send({...load,action:'deleteMatches'},409);
              await send({...save,name:'Another template'},409);
              assert.deepEqual((await templatesRef.get()).data(),{templates});
            }
            // A removed catalogue item is different from a malformed stored reference.
            await templatesRef.set({templates:changed({target:'f'.repeat(64)})});
            assert.deepEqual((await send(load)).entries,[{...entries[0],target:''}]);
          }finally{await templatesRef.set(stored);}
          assert.deepEqual((await send(load)).entries,entries);
          await send({...load,action:'deleteMatches'});
          await send(load,409);
        }
        const available=(await send(durations)).services;
        assert.ok(available.some(s=>s.name==='Haircut'&&s.durationMinutes>15));
        assert.ok(available.every(s=>Object.keys(s).sort().join(',')==='durationMinutes,name'));
        const batch={...preview,version:2,appointmentBatch:0,rows:[visit]};
        await send({...batch,rows:[person]},400);
        await send({...batch,rows:Array(151).fill(visit)},400);
        await send({...batch,appointmentBatch:4},400);
        const checkLater={...batch,appointmentBatch:1,action:'checkAvailability'};
        {
          const id=require('node:crypto').createHash('sha256').update(slug+':contact:'+visit.email).digest('hex');
          const existing=contacts.doc(id);
          const priorVisitCount=(await calendar.get()).size;
          const fixture={name:visit.name,email:visit.email,synthetic:true};
          await existing.create(fixture);
          try{
            const reviewed=await send(batch);
            assert.equal(reviewed.customers,0);
            assert.equal(reviewed.appointments,1);
            for(const marker of [false,null,'true']){
              await existing.update({synthetic:marker});
              for(const request of [batch,checkLater]){
                const response=await send(request);
                assert.ok(response.issues.length);
                assert.equal(response.token,undefined);
              }
              await send({...batch,action:'approve',token:reviewed.token},409);
              assert.equal((await calendar.get()).size,priorVisitCount);
              assert.deepEqual((await existing.get()).data(),{...fixture,synthetic:marker});
            }
          }finally{await existing.delete();}
        }
        await send(checkLater,403,other);
        await send({...checkLater,token:'forged'},400);
        await send({...checkLater,rows:Array(151).fill(visit)},400);
        assert.deepEqual(await send(checkLater),{slug,synthetic:true,issues:[]});
        // Check the last free slot and the first over-capacity request in the emulator.
        {
          const fixtures=Array.from({length:500},()=>calendar.doc());
          const seed=db.batch();
          for(const fixture of fixtures.slice(0,-1))seed.create(fixture,{synthetic:true,status:'cancelled'});
          await seed.commit();
          try{
            assert.deepEqual(await send(checkLater),{slug,synthetic:true,issues:[]});
            // A website booking on another date consumes the last owner row
            // after preview. The import must recheck capacity before writing.
            const pending=await send(batch);
            assert.equal(pending.appointments,1);
            const session=ref.collection('practiceImports').doc(pending.token);
            const before=await session.get();
            const guard=ref.collection('bookingLocks').doc('initial-staff_'+visit.date);
            const guardBefore=(await guard.get()).data();
            const bookingDate=new Date(+day+21*86400000).toISOString().slice(0,10);
            const payload={slug,service:'initial-service',staff:'initial-staff',date:bookingDate,
              start:'11:00',key:'import-last-row'};
            const buyer=await createIdentity('import-last-row');
            const receipt=await request('synthetic-booking',buyer.token,201,payload);
            const winner=calendar.doc(receipt.id);
            try{
              const saved=await winner.get();
              const approve={...batch,action:'approve',token:pending.token};
              await send(approve,409);
              assert.equal((await send({...batch,action:'recover'})).token,pending.token);
              await send(approve,409);
              assert.equal((await calendar.get()).size,500);
              assert.equal((await contacts.get()).size,0);
              assert.deepEqual((await guard.get()).data(),guardBefore);
              assert.ok(before.updateTime.isEqual((await session.get()).updateTime));
              assert.ok(saved.updateTime.isEqual((await winner.get()).updateTime));
              assert.equal((await request('synthetic-booking',buyer.token,200,payload)).id,receipt.id);
              console.log('Last calendar row preserved across Smart Import approval, recovery and retry');
            }finally{await winner.delete();}
            // The original preview can be approved once the slot is available.
            // Replay that approval at capacity, then undo and retry the booking.
            const retry={...payload,key:'after-diary-approval'};
            const {book}=require('./transactions.cjs');
            const approve={...batch,action:'approve',token:pending.token};
            assert.equal((await send(approve)).approved,true);
            const savedSession=await session.get();
            const imported=calendar.doc(savedSession.data().manifest.visits[0].id);
            const savedImport=await imported.get();
            assert.equal(savedImport.data().batch,pending.token);
            assert.equal((await calendar.get()).size,500);
            const lockedDay=ref.collection('bookingLocks').doc(payload.staff+'_'+bookingDate);
            const lockedBefore=(await lockedDay.get()).data();
            assert.equal((await book(retry,buyer.uid)).status,409);
            assert.equal((await calendar.doc('synthetic-'+retry.key).get()).exists,false);
            assert.deepEqual((await lockedDay.get()).data(),lockedBefore);
            assert.equal((await send(approve)).approved,true);
            assert.equal((await send({...batch,action:'recover'})).approved,true);
            assert.ok(savedSession.updateTime.isEqual((await session.get()).updateTime));
            assert.ok(savedImport.updateTime.isEqual((await imported.get()).updateTime));
            const undo={action:'undo',slug,token:pending.token};
            assert.equal((await send(undo)).undone,true);
            assert.equal((await imported.get()).exists,false);
            assert.equal((await contacts.get()).size,0);
            const afterUndo=await request('synthetic-booking',buyer.token,201,retry);
            const replacement=calendar.doc(afterUndo.id);
            try{
              const saved=await replacement.get();
              assert.equal((await send(undo)).undone,true);
              await send(approve,409);
              assert.equal((await calendar.get()).size,500);
              assert.ok(saved.updateTime.isEqual((await replacement.get()).updateTime));
              console.log('Smart Import approval at capacity, undo and website booking recovery verified');
            }finally{await replacement.delete();}
            // Race the two transaction paths for the last row. They use
            // different dates so only the shared owner capacity can conflict.
            const raceBatch={...batch,rows:[{...visit,email:'capacity-race@example.test'}]};
            const review=await send(raceBatch);
            assert.equal(review.appointments,1);
            const raceApproval={...raceBatch,action:'approve',token:review.token};
            const raceBooking={...payload,key:'race-for-last-row'};
            const raceSession=ref.collection('practiceImports').doc(review.token);
            const beforeRace=await raceSession.get();
            const raceDoc=calendar.doc('synthetic-'+raceBooking.key);
            const importDay=(await guard.get()).data();
            const websiteDay=(await lockedDay.get()).data();
            const [fromWebsite,fromFile]=await Promise.all([
              emulatorResponse('synthetic-booking',buyer.token,raceBooking),
              emulatorResponse('smart-import',owner.token,raceApproval)
            ]);
            const booked=fromWebsite.status===201;
            assert.deepEqual([fromWebsite.status,fromFile.status],booked?[201,409]:[409,200]);
            assert.equal((await calendar.get()).size,500);
            assert.equal((await raceDoc.get()).exists,booked);
            assert.equal((await contacts.get()).size,booked?0:1);
            if(booked){
              assert.equal(fromWebsite.body.id,raceDoc.id);
              assert.deepEqual(fromFile.body,{error:'Unavailable'});
              assert.ok(beforeRace.updateTime.isEqual((await raceSession.get()).updateTime));
              assert.deepEqual((await guard.get()).data(),importDay);
              await send(raceApproval,409);
              assert.equal((await book(raceBooking,buyer.uid)).id,raceDoc.id);
              await raceDoc.delete();
            }else{
              assert.equal(fromFile.body.approved,true);
              assert.deepEqual((await lockedDay.get()).data(),websiteDay);
              assert.equal((await book(raceBooking,buyer.uid)).status,409);
              assert.equal((await send(raceApproval)).approved,true);
              assert.equal((await send({action:'undo',slug,token:review.token})).undone,true);
            }
            assert.equal((await contacts.get()).size,0);
            assert.equal((await calendar.get()).size,499);
            assert.equal((await db.collection('syntheticBookingLeases').doc(slug).get()).exists,false);
            console.log('Simultaneous booking and Smart Import left one winner and no stranded lease');
            await fixtures.at(-1).create({synthetic:true,status:'cancelled'});
            await send(checkLater,409);
            await send(batch,409);
            await send({...checkLater,action:'recover'},409);
          }finally{
            const cleanup=db.batch();
            for(const fixture of fixtures)cleanup.delete(fixture);
            await cleanup.commit();
          }
          assert.deepEqual(await send(checkLater),{slug,synthetic:true,issues:[]});
        }
        await send({...checkLater,action:'recover'},409);
        const firstBatch=await send(batch);
        await send({...batch,appointmentBatch:1,action:'recover'},409);
        await send({...batch,appointmentBatch:1,action:'approve',token:firstBatch.token},409);
        assert.equal((await send({...batch,action:'recover'})).token,firstBatch.token);
        const identical={...batch,appointmentBatch:1};
        const twin=await send(identical);
        assert.notEqual(twin.token,firstBatch.token);
        await send({...identical,action:'recover'},403,other);
        const twinSession=ref.collection('practiceImports').doc(twin.token);
        // Both totals are plausible for a visit that might reuse an existing customer.
        await twinSession.update({'summary.customers':twin.customers===1?0:1});
        await send({...identical,action:'recover'},409);
        await send({...identical,action:'approve',token:twin.token},409);
        assert.equal((await send({...batch,action:'recover'})).token,firstBatch.token);
        const overlapResult=await send({...preview,rows:[visit,{...visit,email:'more@example.test',start:'10:15'}]});
        assert.deepEqual(overlapResult.issues,[{row:3,related:2,issue:'Appointment or break conflict'}]);
        const incomplete=await send({...preview,rows:[{...visit,staff:''}]});
        assert.deepEqual(incomplete.issues,[{row:2,issue:'Missing staff'}]);
        assert.equal(incomplete.token,undefined);
        const ready=await send(preview);
        assert.equal(ready.customers,2);
        assert.equal(ready.appointments,1);
        assert.equal((await contacts.get()).size,0);
        const approve={...preview,action:'approve',token:ready.token};
        await send({...approve,rows:[person]},409);
        await send({...approve,slug:second},409,other);
        const clash=calendar.doc('held');
        await clash.create({synthetic:true,status:'confirmed',staffId:'initial-staff',date,start:'10:15',end:'10:45'});
        const diaryCheck=await send(preview);
        assert.equal(diaryCheck.issues[0].issue,'Appointment or break conflict');
        assert.equal(diaryCheck.issues[0].related,undefined);
        await send(approve,409);
        assert.equal((await contacts.get()).size,0);
        const heldCount=(await calendar.get()).size;
        const guest=await createIdentity('import-slot-guest');
        const selection={slug,service:'initial-service',staff:'initial-staff',date};
        const compareAvailability=async available=>{
          const listing=await request('availability?'+new URLSearchParams(selection),guest.token,200);
          assert.equal(listing.slots.includes(visit.start),available);
          const quote=await request('synthetic-booking',guest.token,available?200:409,
            {...selection,start:visit.start,key:'import-slot-check',checkout:'preview'});
          if(available)assert.ok(quote.quote);
          const advisory=await send(checkLater);
          assert.equal(advisory.issues.length===0,available);
          assert.equal((await calendar.get()).size,heldCount);
          assert.equal((await calendar.doc('synthetic-import-slot-check').get()).exists,false);
        };
        await compareAvailability(false);
        for(const interval of [{start:'10:45',end:'10:15'},{start:'10:00',end:'10:00'}]){
          await clash.update(interval);
          await compareAvailability(false);
          const blocked=await send(preview);
          assert.equal(blocked.issues[0].issue,'Appointment or break conflict');
          assert.equal(blocked.token,undefined);
          assert.equal((await send(checkLater)).issues[0].issue,'Appointment or break conflict');
          await send(approve,409);
          assert.equal((await contacts.get()).size,0);
          assert.equal((await calendar.get()).size,heldCount);
        }
        await clash.update({start:'09:30',end:'10:00'});
        await compareAvailability(true);
        await clash.update({start:'10:30',end:'11:00'});
        await compareAvailability(true);
        assert.deepEqual((await send(checkLater)).issues,[]);
        await clash.update({start:'10:15',end:'10:45',status:'cancelled'});
        await compareAvailability(true);
        // A partial receipt must neither confirm a save nor allow a second write.
        const changedDiary=await send(preview);
        const diarySession=ref.collection('practiceImports').doc(changedDiary.token);
        await diarySession.update({'summary.appointments':changedDiary.appointments+1});
        const beforeVisits=(await calendar.get()).size;
        await send({...preview,action:'approve',token:changedDiary.token},409);
        assert.equal((await diarySession.get()).data().approvedAt,undefined);
        assert.equal((await contacts.get()).size,0);
        assert.equal((await calendar.get()).size,beforeVisits);
        const partialDiary=await send(preview);
        await ref.collection('practiceImports').doc(partialDiary.token).update({result:{approved:true,slug}});
        await send({...preview,action:'recover'},409);
        await send({...preview,action:'approve',token:partialDiary.token},409);
        const malformed=await send(preview);
        await ref.collection('practiceImports').doc(malformed.token).update({expiresAt:'invalid'});
        await send({...preview,action:'recover'},409);
        await send({...approve,token:malformed.token},409);
        assert.equal((await contacts.get()).size,0);
        const stale=await send(preview);
        await ref.collection('practiceImports').doc(stale.token).update({expiresAt:0});
        await send({...approve,token:stale.token},409);
        const result=await send(approve);
        assert.equal(result.approved,true);
        assert.deepEqual(await send(approve),result);
        assert.equal((await contacts.get()).size,2);
        const later=await send({...batch,appointmentBatch:1,rows:[{...visit,start:'10:15',email:'later@example.test'}]});
        assert.equal(later.issues[0].issue,'Appointment or break conflict');
        assert.equal(later.token,undefined);
        const blocked=await send({...checkLater,rows:[{...visit,start:'10:15',email:'later@example.test'}]});
        assert.deepEqual(blocked,{slug,synthetic:true,issues:[{row:2,issue:'Appointment or break conflict'}]});
        const query={action:'contacts',slug};
        {
          const email='guard@example.test';
          const key=require('node:crypto').createHash('sha256').update(slug+':contact:'+email).digest('hex');
          const candidate=contacts.doc(key);
          const clean={synthetic:true,name:'Practice Contact',email};
          const before=await send(query);
          await candidate.create({...clean,synthetic:false});
          try{
            assert.deepEqual(await send(query),before);
            for(const patch of [{email:'other@example.test'},{notes:{value:'nested'}},
                {name:42},{preferredName:['Invalid']},{phone:'123'},{notes:'=1+1'}]){
              await candidate.set({...clean,...patch});
              await send(query,409);
              assert.deepEqual((await send({...query,slug:second},200,other)).contacts,[]);
            }
            await candidate.set({...clean,notes:'Sample',internal:'omit'});
            const row=(await send(query)).contacts.find(r=>r.email===email);
            assert.deepEqual(row,{email,name:clean.name,notes:'Sample'});
          }finally{await candidate.delete();}
          assert.deepEqual(await send(query),before);
        }
        {
          const fresh={...person,name:'Fresh Client',email:'fresh@example.test'};
          const batch={slug,action:'preview',version:2,skipExact:true,rows:[person,fresh,{...fresh,email:'FRESH@example.test'}]};
          const match=await send(batch);
          assert.equal(match.customers,1);
          assert.deepEqual(match.skipped,[2,4]);
          const all=await send({...batch,rows:[person]});
          assert.deepEqual(all.skipped,[2]);
          assert.equal(all.token,undefined);
          for(const patch of [{name:'Other'},{notes:'Changed'},{phone:'07700900012'}]){
            const changed=await send({...batch,rows:[{...person,...patch}]});
            assert.equal(changed.issues.length,1);
            assert.deepEqual(changed.skipped,[]);
            assert.equal(changed.token,undefined);
          }
          assert.ok((await send({...batch,rows:[visit]})).issues.length);
          const {skipExact,...strict}=batch;
          await send({...strict,action:'approve',token:match.token},409);
          await send({...strict,action:'recover'},409);
          assert.deepEqual((await send({...batch,action:'recover'})).skipped,[2,4]);
          const saved=await send({...batch,action:'approve',token:match.token});
          assert.deepEqual(saved.skipped,[2,4]);
          assert.equal((await contacts.get()).size,3);
          await send({action:'undo',slug,token:match.token});
          assert.equal((await contacts.get()).size,2);
        }
        const people=(await send(query)).contacts;
        assert.equal(people.length,2);
        assert.deepEqual(Object.keys(people[0]).sort(),['email','name']);
        await send(query,403,other);
        assert.deepEqual((await send({...query,slug:second},200,other)).contacts,[]);
        assert.equal((await calendar.where('status','==','confirmed').get()).size,1);
        assert.ok((await send(preview)).issues.length);
        assert.equal((await send({...preview,slug:second},200,other)).customers,2);
        const ownView=await request('business-setup?calendar=1',owner.token,200);
        assert.equal(ownView.slug,slug);
        assert.equal(ownView.appointments.some(a=>a.start==='10:00'),true);
        const separateView=await request('business-setup?calendar=1',other.token,200);
        assert.equal(separateView.slug,second);
        assert.notEqual(separateView.slug,ownView.slug);
        await request('business-setup?calendar=1&slug='+second,owner.token,400);
      }
      {
        const send=(body,status=200,account=owner)=>request('smart-import',account.token,status,{slug,...body});
        const row={service:'Practice styling',staff:'Test Stylist',duration:'45',price:'32.50'};
        const preview={action:'catalogPreview',rows:[row]};
        const history={action:'history'};
        await send(history,403,other);
        await send(preview,403,other);
        const original=(await ref.get()).data();
        for(const rows of [[row,row],[{...row,price:'10.123'}],[{...row,duration:'0'}],
            [{...row,service:'Haircut'}],[{...row,staff:'Test professional'}]]){
          const check=await send({...preview,rows});
          assert.ok(check.issues.length);
          assert.equal(check.token,undefined);
        }
        // A partial receipt must neither confirm a save nor allow a second write.
        const changedCatalogue=await send(preview);
        const catalogueSession=ref.collection('practiceImports').doc(changedCatalogue.token);
        await catalogueSession.update({'summary.staff':changedCatalogue.staff+1});
        await send({...preview,action:'catalogApprove',token:changedCatalogue.token},409);
        assert.equal((await catalogueSession.get()).data().approvedAt,undefined);
        assert.deepEqual((await ref.get()).data(),original);
        const partialCatalogue=await send(preview);
        await ref.collection('practiceImports').doc(partialCatalogue.token).update({result:{approved:true,slug}});
        await send({...preview,action:'catalogRecover'},409);
        await send({...preview,action:'catalogApprove',token:partialCatalogue.token},409);
        const invalidSession=await send(preview);
        await ref.collection('practiceImports').doc(invalidSession.token).update({expiresAt:'invalid'});
        await send({...preview,action:'catalogRecover'},409);
        await send({...preview,action:'catalogApprove',token:invalidSession.token},409);
        assert.deepEqual((await ref.get()).data(),original);
        const proposed=await send(preview);
        const restoreCatalogue={...preview,action:'catalogRecover'};
        assert.equal((await send(restoreCatalogue)).token,proposed.token);
        assert.equal(proposed.services,1);
        assert.equal(proposed.staff,1);
        assert.deepEqual((await ref.get()).data(),original);
        const approve={...preview,action:'catalogApprove',token:proposed.token};
        await send({...approve,rows:[{...row,price:'99'}]},409);
        const otherCatalogueTab=await send(preview);
        assert.notEqual(otherCatalogueTab.token,proposed.token);
        assert.equal((await send(restoreCatalogue)).token,otherCatalogueTab.token);
        const savedCatalogue=await send(approve);
        assert.deepEqual(await send(restoreCatalogue),{...savedCatalogue,recovered:true});
        assert.deepEqual(await send(approve),savedCatalogue);
        assert.equal((await send(restoreCatalogue)).approved,true);
        const catalogue=(await ref.get()).data();
        assert.equal(catalogue.services.at(-1).price,32.5);
        assert.deepEqual(catalogue.staff.at(-1).serviceIds,[catalogue.services.at(-1).id]);
        const undo={action:'undo',token:proposed.token};
        await send(undo,403,other);
        await send({...undo,slug:second},409,other);
        // A single snapshot must never authorise removing multiple records.
        for(const key of ['staff','services']){
          const items=catalogue[key];
          const ambiguous=[...items,{...items.at(-1),name:'Unrelated fixture'}];
          await ref.update({[key]:ambiguous});
          try{
            await send(undo,409);
            assert.deepEqual((await ref.get()).data(),{...catalogue,[key]:ambiguous});
            assert.equal((await send(restoreCatalogue)).approved,true);
          }finally{
            await ref.update({[key]:items});
          }
        }
        const depositRef=ref.collection('practiceSettings').doc('deposit');
        const policyFixture={version:1,percent:25,rules:[
          {scope:'service:'+catalogue.services.at(-1).id,mode:'fixed',value:500}
        ]};
        await depositRef.create(policyFixture);
        try{
          await send(undo,409);
          assert.deepEqual((await ref.get()).data(),catalogue);
          assert.deepEqual((await depositRef.get()).data(),policyFixture);
          assert.equal((await send(restoreCatalogue)).approved,true);
        }finally{
          await depositRef.delete();
        }
        const visit={name:'Import Test',email:'link@example.test',date,start:'12:00',service:row.service,staff:row.staff};
        async function add(rows){
          const {token}=await send({action:'preview',rows});
          assert.ok(token);
          await send({action:'approve',rows,token});
          return {action:'undo',token};
        }
        const diary=await add([visit]);
        const linkedVisit=(await ref.collection('appointments').where('batch','==',diary.token).get()).docs[0];
        const bookingSource=require('node:crypto').createHash('sha256').update(slug+':appointment:'+linkedVisit.id).digest('hex');
        const attendanceKey=require('./manual-payments.cjs').attendanceKey(slug,linkedVisit);
        for(const [collection,key] of [['practiceBookingTerms',linkedVisit.id],
            ['practiceBookingReviews',bookingSource],['practiceAttendance',attendanceKey]]){
          const linkedRef=ref.collection(collection).doc(key);
          await linkedRef.create({synthetic:true});
          try{
            await send(diary,409);
            assert.deepEqual((await linkedVisit.ref.get()).data(),linkedVisit.data());
            assert.deepEqual((await linkedRef.get()).data(),{synthetic:true});
            assert.ok((await send(history)).history.some(r=>r.token===diary.token&&!r.undone));
          }finally{
            await linkedRef.delete();
          }
        }
        await send(undo,409);
        const extra=await add([{...visit,start:'14:00'}]);
        await send(diary,409);
        await send(extra);
        await send(diary);
        await send(diary);
        await send(undo);
        await send(approve,409);
        await send(restoreCatalogue,409);
        assert.deepEqual((await ref.get()).data(),original);
        assert.ok((await send(history)).history.some(r=>r.token===undo.token&&r.undone&&!r.canUndo));
        const audit=(await send(history)).history.find(r=>r.token===undo.token);
        assert.ok(Number.isSafeInteger(audit.undoneAt)&&audit.undoneAt>=audit.approvedAt);
        assert.equal(audit.undoneBy,undefined);
        assert.equal(audit.manifest,undefined);
        assert.deepEqual((await send({...history,slug:second},200,other)).history,[]);
        const edit=await add([{...visit,email:'edited@example.test',date:'',start:'',staff:'',service:''}]);
        const edited=(await ref.collection('importContacts').where('batch','==',edit.token).get()).docs[0];
        await edited.ref.update({name:'Updated Test'});
        await send(edit,409);
        assert.equal((await edited.ref.get()).data().name,'Updated Test');
      }
      const trial=(await plan.get()).data();
      assert.equal(trial.status,'trial');
      {
        const {randomBytes,createHmac}=require('node:crypto');
        const {bindFixture,receiveFixture,advanceFixture,boundary}=require('./premium-ledger.cjs');
        const api=(account,status,fields={})=>request('premium-billing',account.token,status,
          {slug,action:'prepare',...fields});
        await api({token:''},401);
        await api(other,403);
        await api(owner,400,{paid:true});
        await api(owner,400,{amountMinor:1});
        await api(owner,400,{action:'paid'});
        assert.equal((await api(owner,200,{action:'read'})).status,'unprepared');
        const [first,retry]=await Promise.all([api(owner,200),api(owner,200)]);
        assert.deepEqual(first,retry);
        assert.equal(first.amountMinor,2499);
        assert.equal(first.currency,'GBP');
        assert.equal(first.trialEndsAt,trial.endsAt);
        assert.equal(first.liveBillingEnabled,false);
        const ledger=ref.collection('privatePreview').doc('premiumBilling');
        const key=(await ledger.get()).data().idempotencyKey;
        const ids={customer:'cus_first',subscription:'sub_first',invoice:'in_first',trialInvoice:'in_trial'};
        assert.equal(await bindFixture(db,slug,ids),key);
        assert.equal(await bindFixture(db,slug,ids),key);
        await api(other,200,{slug:second});
        await assert.rejects(bindFixture(db,second,ids));
        await assert.rejects(bindFixture(db,slug,{...ids,invoice:'in_other'}));
        const secret=randomBytes(32);
        const sign=(id,paid,patch={},offset=0,created)=>{
          const raw=Buffer.from(JSON.stringify({id,livemode:false,created,
            type:paid?'invoice.paid':'invoice.payment_failed',
            data:{object:{object:'invoice',id:ids.invoice,customer:ids.customer,subscription:ids.subscription,
              currency:'gbp',amount_due:2499,paid,amount_paid:paid?2499:0,...patch}}}));
          const now=Math.floor(Date.now()/1000)+offset;
          const mac=createHmac('sha256',secret).update(now+'.').update(raw).digest('hex');
          return [raw,'t='+now+',v1='+mac,secret];
        };
        const event=sign('evt_ok',true);
        await assert.rejects(receiveFixture(db,slug,event[0],event[1],randomBytes(32)));
        await assert.rejects(receiveFixture(db,slug,...sign('evt_old',true,{},-400)));
        await assert.rejects(receiveFixture(db,second,...event));
        for(const patch of [{currency:'usd'},{amount_paid:1},{subscription:'sub_other'},{customer:'cus_other'}])
          await assert.rejects(receiveFixture(db,slug,...sign('evt_bad',true,patch)));
        const overview=async()=>api(owner,200,{action:'overview'});
        const free={id:ids.trialInvoice,billing_reason:'subscription_create',amount_due:0,amount_paid:0,
          total:0,amount_remaining:0,attempted:false,attempt_count:0,status:'paid',collection_method:'charge_automatically'};
        const initialLedger=(await ledger.get()).data();
        const initialView=await overview();
        const trialPost=patch=>receiveFixture(db,slug,...sign('evt_free_trial',true,{...free,...patch}));
        for(const patch of [{id:ids.invoice},{id:'in_other'},{amount_paid:2499},{total:1},{attempt_count:1},
          {billing_reason:'subscription_cycle'},{subscription:'sub_other'},{customer:'cus_other'},{paid_out_of_band:true}]){
          await assert.rejects(trialPost(patch));
        }
        await assert.rejects(bindFixture(db,slug,{...ids,trialInvoice:ids.invoice}));
        await assert.rejects(bindFixture(db,slug,{...ids,trialInvoice:'in_other'}));
        const trialReceipt=await trialPost({});
        assert.equal(trialReceipt.status,'trial_invoice');
        assert.equal(trialReceipt.amountMinor,0);
        assert.equal(trialReceipt.duplicate,false);
        assert.equal((await trialPost({})).duplicate,true);
        assert.deepEqual((await ledger.get()).data(),initialLedger);
        assert.deepEqual(await overview(),initialView);
        assert.deepEqual((await plan.get()).data(),trial);
        const before=await overview();
        assert.equal(before.invoiceStatus,'pending');
        await api(owner,403,{action:'recover',version:before.version});
        await api(other,403,{action:'overview'});
        await api(owner,400,{action:'cancel'});
        const failure=sign('evt_fail',false);
        assert.equal((await receiveFixture(db,slug,...failure)).status,'failed');
        assert.equal((await api(owner,200)).status,'failed');
        await api(owner,409,{action:'cancel',version:before.version});
        const failed=await overview();
        assert.equal(failed.history[0].status,'failed');
        const recovery={action:'recover',version:failed.version};
        const requested=await api(owner,200,recovery);
        assert.equal(requested.recoveryRequested,true);
        assert.equal(requested.invoiceStatus,'failed');
        await api(owner,409,recovery);
        assert.equal((await ledger.collection('recovery').get()).size,1);
        await assert.rejects(receiveFixture(db,slug,...sign('evt_fail',true)));
        // Discard the first successful response and resume from Firestore using a new client.
        const freshApp=initializeApp({projectId:'demo-boustio-backend'},'billing-restart');
        try{
          const fresh=getFirestore(freshApp);
          // Reconcile the lost management response before replaying any invoice events.
          const reopened=(action,version)=>require('./premium-ledger.cjs').ownerState(fresh,owner.uid,slug,action,version);
          assert.deepEqual(await reopened('overview'),requested);
          assert.deepEqual(await reopened('recover',failed.version),{conflict:true});
          const reviewRef=ledger.collection('recovery').doc(ids.invoice);
          const reviewRecord=(await reviewRef.get()).data();
          try{
            await reviewRef.update({actor:other.uid});
            await assert.rejects(reopened('overview'),/Invalid billing fixture/);
            await assert.rejects(reopened('cancel',requested.version),/Invalid billing fixture/);
          }finally{await reviewRef.set(reviewRecord);}
          assert.deepEqual(await reopened('overview'),requested);
          const results=await Promise.all([receiveFixture(db,slug,...event),receiveFixture(fresh,slug,...event)]);
          assert.deepEqual(results.map(r=>r.duplicate).sort(),[false,true]);
          const resolved=(await reviewRef.get()).data();
          assert.ok(resolved.resolvedAt>=resolved.requestedAt);
          assert.equal(resolved.resolvedRevision,(await ledger.get()).data().revision);
          assert.equal((await receiveFixture(fresh,slug,...failure)).status,'paid');
          assert.deepEqual((await reviewRef.get()).data(),resolved);
          await assert.rejects(receiveFixture(fresh,slug,...sign('evt_late',false)));
        }finally{await deleteApp(freshApp);}
        const recovered=await api(owner,200,{action:'read'});
        assert.deepEqual(recovered,{...first,status:'paid',revision:3});
        assert.equal((await ledger.collection('audit').get()).size,4);
        const paid=await overview();
        assert.deepEqual(paid.history.map(h=>h.status),['paid','failed','pending']);
        assert.equal(paid.recoveryRequested,false);
        for(const sensitive of [owner.uid,ids.customer,ids.invoice,ids.subscription,key])
          assert.equal(JSON.stringify(paid).includes(sensitive),false);
        const anchor=Date.UTC(2028,0,31,17,45);
        assert.equal(boundary(anchor,1),Date.UTC(2028,1,29,17,45));
        assert.equal(boundary(anchor,2),Date.UTC(2028,2,31,17,45));
        assert.equal(boundary(anchor,13),Date.UTC(2029,1,28,17,45));
        const due=boundary(trial.endsAt,1);
        assert.equal(await advanceFixture(db,slug,due-1),'early');
        // A corrupt management counter cannot supply a fresh write version.
        const settingsRef=ledger.collection('management').doc('settings');
        const originalSettings=(await settingsRef.get()).data();
        const manageBilling=(action,version)=>require('./premium-ledger.cjs').ownerState(db,owner.uid,slug,action,version);
        try{
          for(const sequence of [null,'1',-1,0,0.5,Number.MAX_SAFE_INTEGER+1]){
            await settingsRef.set({...originalSettings,sequence});
            await assert.rejects(manageBilling('overview'));
            await assert.rejects(manageBilling('cancel',paid.version));
            assert.deepEqual((await plan.get()).data(),trial);
          }
          const exhausted={...originalSettings,sequence:Number.MAX_SAFE_INTEGER};
          await settingsRef.set(exhausted);
          const lastView=await manageBilling('overview');
          assert.equal(lastView.cancelAtEnd,false);
          assert.deepEqual(await manageBilling('cancel',lastView.version),{conflict:true});
          assert.deepEqual((await settingsRef.get()).data(),exhausted);
          assert.deepEqual((await plan.get()).data(),trial);
        }finally{await settingsRef.set(originalSettings);}
        const stop={action:'cancel',version:paid.version};
        const ending=await api(owner,200,stop);
        assert.equal(ending.cancelAtEnd,true);
        assert.equal(await advanceFixture(db,slug,due),'stopped');
        assert.equal(ending.endsAt,trial.endsAt);
        assert.equal((await plan.get()).data().cancelAtEnd,true);
        await api(owner,409,stop);
        const resumed=await api(owner,200,{action:'resume',version:ending.version});
        assert.equal(resumed.cancelAtEnd,false);
        assert.deepEqual(resumed.history,paid.history);
        assert.equal((await ledger.get()).data().idempotencyKey,key);
        assert.deepEqual((await plan.get()).data(),trial);
        assert.equal((await api(other,200,{slug:second})).status,'prepared');
        const tick=()=>advanceFixture(db,slug,due);
        assert.deepEqual((await Promise.all([tick(),tick()])).sort(),['created','unsettled']);
        const renewal=(await ledger.get()).data();
        assert.notEqual(renewal.idempotencyKey,key);
        assert.equal(renewal.periodStart,due);
        assert.equal(renewal.amountMinor,2499);
        // Replaying the original checkout after a renewal must only acknowledge
        // the original binding. A newer invoice cannot stand in for the first.
        const beforeReplay=await overview();
        await assert.rejects(bindFixture(db,slug,{...ids,invoice:renewal.invoice}));
        assert.equal(await bindFixture(db,slug,ids),key);
        assert.deepEqual((await ledger.get()).data(),renewal);
        assert.deepEqual(await overview(),beforeReplay);
        assert.equal((await receiveFixture(db,slug,...event)).duplicate,true);
        await assert.rejects(receiveFixture(db,slug,...sign('evt_late_previous',true)));
        assert.equal((await overview()).invoiceStatus,'pending');
        const next={id:renewal.invoice};
        await receiveFixture(db,slug,...sign('evt_failed_2',false,next));
        const failedAgain=await overview();
        assert.equal(failedAgain.recoveryRequested,false);
        await api(owner,200,{action:'recover',version:failedAgain.version});
        const due3=boundary(trial.endsAt,2);
        assert.equal(await advanceFixture(db,slug,due3),'unsettled');
        await receiveFixture(db,slug,...sign('evt_paid_2',true,next));
        const review=await ledger.collection('recovery').doc(renewal.invoice).get();
        assert.ok(review.data().resolvedAt);
        assert.equal(await advanceFixture(db,slug,due3),'created');
        const third=(await ledger.get()).data();
        await receiveFixture(db,slug,...sign('evt_paid_3',true,{id:third.invoice}));
        const result=await overview();
        assert.deepEqual(result.invoices.map(row=>row.cycle),[3,2,1]);
        assert.equal(new Set(result.invoices.map(row=>row.reference)).size,3);
        assert.equal(result.invoices.reduce((sum,row)=>sum+row.amountMinor,0),7497);
        assert.equal(result.history.length,8);
        assert.deepEqual((await plan.get()).data(),trial);
        // An invoice may have multiple failed collection attempts before one successful payment.
        // No malformed revision may consume an event ID or reserve the next invoice.
        const cycleThree=(await ledger.get()).data();
        for(const patch of [{periodStart:null},{periodStart:cycleThree.periodStart+1},
          {cycle:4},{cycle:null},{cycle:'3'},{revision:0},{revision:Number.MAX_SAFE_INTEGER}]){
          await ledger.set({...cycleThree,...patch});
          await assert.rejects(advanceFixture(db,slug,boundary(trial.endsAt,3)));
          assert.deepEqual((await ledger.get()).data(),{...cycleThree,...patch});
        }
        await ledger.set(cycleThree);
        assert.equal(await advanceFixture(db,slug,boundary(trial.endsAt,3)),'created');
        const fourth=(await ledger.get()).data();
        const cycle4={id:fourth.invoice};
        const fail4=sign('evt_cycle4_a',false,{...cycle4,attempt_count:1,created:90,status_transitions:{finalized_at:100}});
        for(const revision of [null,0,'2',0.5,Number.MAX_SAFE_INTEGER]){
          await ledger.set({...fourth,revision});
          await assert.rejects(receiveFixture(db,slug,...fail4));
          assert.equal((await ledger.collection('audit').doc('evt_cycle4_a').get()).exists,false);
        }
        for(const periodStart of [null,fourth.periodStart-1,String(fourth.periodStart)]){
          await ledger.set({...fourth,periodStart});
          await assert.rejects(receiveFixture(db,slug,...fail4));
          assert.equal((await ledger.collection('audit').doc('evt_cycle4_a').get()).exists,false);
          assert.deepEqual((await ledger.get()).data(),{...fourth,periodStart});
        }
        await ledger.set(fourth);
        await receiveFixture(db,slug,...fail4);
        const unpaid=await overview();
        await api(owner,200,{action:'recover',version:unpaid.version});
        for(const attempt_count of [null,-1,'2',2.5,Number.MAX_SAFE_INTEGER+1]){
          await assert.rejects(receiveFixture(db,slug,...sign('evt_cycle4_b',false,{...cycle4,attempt_count})));
        }
        // Reject contradictions before consuming the retry ID or resolving recovery.
        const outstanding=await overview();
        for(const paid of [false,true]){
          const id=paid?'evt_cycle4_paid':'evt_cycle4_b';
          for(const patch of [{created:91},{next_payment_attempt:99},
            {status_transitions:{finalized_at:101,paid_at:paid?150:null}},
            {attempt_count:0},{attempted:false},{collection_method:'send_invoice'},
            {billing_reason:'manual'},{billing_reason:'subscription_create'},{billing_reason:'subscription_update'},
            {issuer:{type:'account',account:'acct_other'}},{application_fee_amount:1},
            {paid_out_of_band:true},{transfer_data:{destination:'acct_other'}},{amount_overpaid:1},
            {status:paid?'open':'paid'},{amount_remaining:paid?2499:0},
            {status_transitions:{finalized_at:100,paid_at:paid?null:150}},
            {status_transitions:{finalized_at:100,paid_at:paid?150:null,voided_at:125}}]){
            await assert.rejects(receiveFixture(db,slug,...sign(id,paid,{...cycle4,...patch})));
          }
        }
        assert.deepEqual(await overview(),outstanding);
        const retry4=sign('evt_cycle4_b',false,{...cycle4,attempt_count:2,billing_reason:'subscription_cycle'});
        assert.equal((await receiveFixture(db,slug,...retry4)).duplicate,false);
        assert.equal((await receiveFixture(db,slug,...retry4)).duplicate,true);
        const retried=await overview();
        assert.equal(retried.recoveryRequested,true);
        assert.deepEqual(retried.history.slice(0,2).map(r=>r.attemptCount),[2,1]);
        assert.equal(retried.invoices.length,4);
        assert.equal(retried.invoices.filter(r=>r.status==='paid').length,3);
        assert.equal(await advanceFixture(db,slug,boundary(trial.endsAt,4)),'unsettled');
        // A stale failure is audit history, not a lower retry count.
        await receiveFixture(db,slug,...sign('evt_cycle4_delayed',false,{...cycle4,attempt_count:1}));
        const delayed=await overview();
        assert.deepEqual(delayed.history.slice(0,3).map(r=>r.attemptCount),[1,2,1]);
        assert.equal(delayed.invoices[0].attemptCount,2);
        assert.equal(delayed.recoveryRequested,true);
        // An unnumbered failure cannot be placed in provider attempt order.
        await receiveFixture(db,slug,...sign('evt_cycle4_unknown',false,cycle4));
        await receiveFixture(db,slug,...sign('evt_cycle4_repeat',false,{...cycle4,attempt_count:2}));
        const uncertain=await overview();
        assert.equal(uncertain.history[0].attemptCount,2);
        assert.equal(Object.hasOwn(uncertain.invoices[0],'attemptCount'),false);
        assert.equal(uncertain.invoices.length,4);
        assert.equal(uncertain.recoveryRequested,true);
        await assert.rejects(receiveFixture(db,slug,...sign('evt_cycle4_paid',true,{...cycle4,created:91})));
        await assert.rejects(receiveFixture(db,slug,...sign('evt_cycle4_paid',true,{...cycle4,attempt_count:1})));
        assert.deepEqual(await overview(),uncertain);
        const paid4=sign('evt_cycle4_paid',true,{...cycle4,created:90,status_transitions:{finalized_at:100,paid_at:150},attempt_count:3,billing_reason:'subscription_cycle'});
        await receiveFixture(db,slug,...paid4);
        assert.equal((await receiveFixture(db,slug,...fail4)).status,'paid');
        await assert.rejects(receiveFixture(db,slug,...sign('evt_cycle4_late',false,cycle4)));
        const settled=await overview();
        assert.equal(settled.recoveryRequested,false);
        assert.deepEqual(settled.invoices.map(r=>r.cycle),[4,3,2,1]);
        assert.equal(settled.invoices.reduce((sum,r)=>sum+r.amountMinor,0),9996);
        assert.equal(settled.history[0].attemptCount,3);
        assert.equal(settled.invoices[0].attemptCount,3);
        // A renewal can identify its subscription through the invoice parent.
        assert.equal(await advanceFixture(db,slug,boundary(trial.endsAt,4)),'created');
        assert.equal((await ledger.get()).data().invoiceTimes,null);
        const fifth=(await ledger.get()).data();
        assert.equal(fifth.highestAttempt,0);
        const parentFor=subscription=>({type:'subscription_details',subscription_details:{subscription}});
        for(const paid of [false,true]){
          const post=patch=>receiveFixture(db,slug,...sign(paid?'evt_fifth_paid':'evt_fifth_failed',paid,
            {id:fifth.invoice,created:180,subscription:undefined,...patch},0,paid?270:190));
          const parent=parentFor(ids.subscription);
          await assert.rejects(post({parent:parentFor('sub_other')}));
          await assert.rejects(post({parent,subscription:'sub_other'}));
          await assert.rejects(post({parent:parentFor('sub_other'),subscription:ids.subscription}));
          await assert.rejects(post({}));
          if(paid){
            const before=(await ledger.get()).data();
            assert.equal(before.invoiceTimes.firstEvent,190);
            await assert.rejects(post({parent,status_transitions:{finalized_at:191,paid_at:240}}));
            assert.deepEqual((await ledger.get()).data(),before);
          }
          assert.equal((await post({parent})).status,paid?'paid':'failed');
          assert.equal((await post({parent})).duplicate,true);
        }
        assert.equal((await overview()).invoices.length,5);
        assert.deepEqual((await plan.get()).data(),trial);

        assert.deepEqual((await plan.get()).data(),trial);

        assert.deepEqual((await api(other,200,{slug:second,action:'overview'})).invoices,[]);
      }
      const shop=(account,status,fields={})=>request('business-shop',account.token,status,{slug,action:'read',...fields});
      const preview='shop-preview?slug='+slug;
      const initial=await shop(owner,200);
      assert.deepEqual(await request('business-shop?slug='+slug,owner.token,200),initial);
      await request('business-shop?slug='+slug,other.token,403);
      await request('business-shop?slug='+slug+'&action=visibility',owner.token,400);
      assert.equal(initial.owner,true);
      assert.equal(initial.listed,false);
      assert.equal(initial.revision,0);
      await shop({token:''},401);
      await shop(other,403);
      await shop(owner,403,{slug:second});
      await request(preview,owner.token,404);
      const staff=await createIdentity('shop-staff',slug);
      await request('smart-import',staff.token,403,{slug,action:'preview',rows:[]});
      await request('smart-import',staff.token,403,{slug,action:'appointmentChoices'});
      await request('premium-billing',staff.token,403,{slug,action:'read'});
      await request('premium-billing',staff.token,403,{slug,action:'overview'});
      const member=ref.collection('memberships').doc(staff.uid);
      await shop(staff,403);
      await member.set({synthetic:true,uid:staff.uid,business:slug,role:'EMPLOYEE',active:true,grants:['SHOP_READ']});
      assert.equal((await shop(staff,200)).edit,false);
      assert.equal((await shop(staff,200)).report,undefined);
      const product={id:'care',name:'Care',description:'Shampoo',price:1200,stock:4,visible:true};
      const add={action:'product',revision:0,product};
      await shop(staff,403,add);
      await member.update({grants:['SHOP_READ','SHOP_PRODUCTS']});
      await shop(staff,403,{...add,slug:second});
      await shop(staff,400,{...add,owner:staff.uid});
      await shop(staff,400,{...add,product:{...product,stock:-1}});
      await shop(staff,403,{...add,photo:'A'.repeat(65536)});
      await shop(staff,403,{...add,threshold:1});
      await shop(staff,403,{...add,product:{...product,salePrice:950}});
      await shop(staff,200,add);
      assert.equal((await shop(staff,200)).valuation,undefined);
      assert.equal((await shop(staff,200)).thresholds,undefined);
      await shop(staff,403,{action:'adjust',revision:1,id:'care',delta:1,reason:'Delivery received'});
      assert.equal((await shop(staff,200)).movements,undefined);
      await shop(owner,409,add);
      await shop(owner,200,{...add,revision:1,product:{...product,id:'hidden',visible:false}});
      const publish={action:'visibility',revision:2,listed:true};
      await shop(staff,403,publish);
      await shop(staff,403,{action:'delivery',delivery:true,revision:2});
      await shop(staff,403,{action:'welcome',revision:2,welcome:'Staff edit'});
      await member.update({active:false});
      await shop(staff,403);
      await shop(owner,200,publish);
      const response=await fetch('http://127.0.0.1:5000/api/'+preview);
      assert.equal(response.status,200);
      assert.deepEqual(await response.json(),{slug,name:'Sample Cuts',synthetic:true,acceptingOrders:false,
        products:[{id:'care',name:'Care',description:'Shampoo',price:1200,inStock:true}]});
      assert.deepEqual((await shop(other,200,{slug:second})).products,[]);
      assert.equal(await setup(owner),slug);
      assert.deepEqual((await plan.get()).data(),trial);
      await plan.update({endsAt:Date.now()-1});
      await setup(owner);
      await shop(owner,403);
      await request(preview,owner.token,404);
      await plan.update({status:'active',endsAt:trial.endsAt});
      assert.equal((await shop(owner,200)).revision,3);
      const buyer=await createIdentity('shop-buyer');
      const rival=await createIdentity('shop-rival');
      {
        const seller=await createIdentity('shop-sale-owner');
        await request('business-setup',seller.token,201,{name:'Practice Offers'});
        const store=await setup(seller);
        const offer=(user,status,fields)=>shop(user,status,{...fields,slug:store});
        const original={id:'care',name:'Care',description:'Shampoo',price:1200,visible:true,stock:5};
        const save=(salePrice,revision=0)=>({action:'product',revision,product:{...original,salePrice}});
        for(const invalid of [0,-1,1.25,1200,1300,'950',null])await offer(seller,400,save(invalid));
        await offer(owner,403,save(950));
        await offer(seller,200,save(950));
        const editor=await createIdentity('sale-editor',store);
        await db.collection('previewBusinesses').doc(store).collection('memberships').doc(editor.uid).set({
          synthetic:true,uid:editor.uid,business:store,role:'EMPLOYEE',active:true,grants:['SHOP_READ','SHOP_PRODUCTS']});
        await offer(editor,403,save(900,1));
        await offer(editor,403,{action:'product',revision:1,product:original});
        await offer(seller,200,{action:'visibility',revision:1,listed:true});
        const listing=async()=> (await request('shop-preview?slug='+store,buyer.token,200)).products[0];
        assert.deepEqual(await listing(),{id:'care',name:'Care',description:'Shampoo',price:950,regularPrice:1200,inStock:true});
        const sale={action:'checkout',key:require('node:crypto').randomUUID(),items:[{id:'care',quantity:2,price:950}]};
        for(const price of [900,1200])await offer(buyer,409,{...sale,items:[{...sale.items[0],price}]});
        // A dropped acknowledgement can cause several simultaneous submissions.
        const repeated=await Promise.all(Array.from({length:6},()=>offer(buyer,200,sale)));
        const [saved]=repeated;
        for(const response of repeated)assert.deepEqual(response,saved);
        const storeRef=db.collection('previewBusinesses').doc(store);
        const orders=storeRef.collection('practiceOrders');
        const ledger=storeRef.collection('privatePreview').doc('shop').collection('stockMovements');
        const reservations=async()=> (await ledger.get()).docs.map(doc=>doc.data()).filter(row=>row.reason==='Reserved');
        assert.deepEqual((await orders.get()).docs.map(doc=>doc.id),[saved.id]);
        const first=await reservations();
        assert.equal(first.length,1);
        assert.equal(first[0].orderId,saved.id);
        assert.deepEqual(first[0].changes,[{id:'care',name:'Care',before:5,after:3,quantity:2}]);
        assert.equal(saved.total,1900);
        for(const user of [owner,buyer,editor])await offer(user,403,{action:'inventory'});
        await offer(seller,400,{action:'inventory',revision:3});
        assert.deepEqual(await offer(seller,200,{action:'inventory'}),{
          slug:store,owner:true,synthetic:true,acceptingOrders:false,listed:true,revision:3,
          products:[{id:'care',name:'Care',price:1200,salePrice:950,stock:3,visible:true,threshold:3}],reserved:{care:2}
        });
        await offer(seller,200,{action:'product',revision:3,product:{...original,stock:3}});
        assert.equal((await listing()).price,1200);
        assert.equal((await listing()).regularPrice,undefined);
        await offer(buyer,409,{...sale,key:require('node:crypto').randomUUID()});
        assert.deepEqual(await offer(buyer,200,sale),saved);
        assert.equal((await offer(seller,200,{action:'read'})).products[0].stock,3);
        assert.equal((await offer(buyer,200,{action:'history'})).history[0].lines[0].price,950);

        // Both quantities fit together. Only reuse of the same checkout key should reject the loser.
        const key=require('node:crypto').randomUUID();
        const baskets=[1,2].map(quantity=>({action:'checkout',key,items:[{id:'care',price:1200,quantity}]}));
        const submitShop=(account,fields)=>fetch('http://127.0.0.1:5000/api/business-shop',{
          method:'POST',headers:{Authorization:'Bearer '+account.token,'X-Boustio-Synthetic':'emulator-test',
            'Content-Type':'application/json'},body:JSON.stringify({slug:store,...fields})
        });
        const responses=await Promise.all(baskets.map(fields=>submitShop(buyer,fields)));
        assert.deepEqual(responses.map(r=>r.status).sort(),[200,409]);
        const index=responses.findIndex(r=>r.ok);
        const accepted=await responses[index].json();
        const quantity=baskets[index].items[0].quantity;
        assert.equal(accepted.total,1200*quantity);
        assert.deepEqual(await offer(buyer,200,baskets[index]),accepted);
        await offer(buyer,409,baskets[1-index]);
        const inventory=await offer(seller,200,{action:'inventory'});
        assert.equal(inventory.revision,5);
        assert.equal(inventory.products[0].stock,3-quantity);
        assert.deepEqual(inventory.reserved,{care:2+quantity});
        assert.deepEqual((await orders.get()).docs.map(doc=>doc.id).sort(),[saved.id,accepted.id].sort());
        const movements=await reservations();
        assert.equal(movements.length,2);
        assert.deepEqual(movements.find(row=>row.orderId===accepted.id).changes,
          [{id:'care',name:'Care',before:3,after:3-quantity,quantity}]);

        // Simulate a lost cancellation response while another order still holds stock.
        const cancelSale={action:'resolve',id:saved.id,revision:5,status:'cancelled'};
        const retries=await Promise.all([submitShop(seller,cancelSale),submitShop(seller,cancelSale)]);
        assert.deepEqual(retries.map(r=>r.status).sort(),[200,409]);
        await offer(seller,409,{...cancelSale,revision:6});
        assert.deepEqual(await offer(buyer,200,sale),{...saved,status:'cancelled'});
        const remaining=await offer(seller,200,{action:'inventory'});
        assert.equal(remaining.revision,6);
        assert.equal(remaining.products[0].stock,5-quantity);
        assert.deepEqual(remaining.reserved,{care:quantity});

        // Two owner sessions disagree on the last order. Only one decision can be final.
        const choices=['fulfilled','cancelled'].map(status=>({action:'resolve',id:accepted.id,revision:6,status}));
        const decisions=await Promise.all(choices.map(fields=>submitShop(seller,fields)));
        assert.deepEqual(decisions.map(r=>r.status).sort(),[200,409]);
        const status=choices[decisions.findIndex(r=>r.ok)].status;
        const sold=status==='fulfilled'?quantity:0;
        // The buyer has neither owner reply. Recover both orders by reading
        // their original baskets and history before retrying any writes.
        const shopDoc=storeRef.collection('privatePreview').doc('shop');
        const versions=async()=>Promise.all([shopDoc,orders.doc(saved.id),orders.doc(accepted.id)]
          .map(async ref=>(await ref.get()).updateTime));
        const beforeLookup=await versions();
        const [firstReceipt,lastReceipt,page]=await Promise.all([
          offer(buyer,200,{...sale,action:'checkOrder'}),
          offer(buyer,200,{...baskets[index],action:'checkOrder'}),
          offer(buyer,200,{action:'history',cursor:null})
        ]);
        assert.deepEqual(firstReceipt,{...saved,status:'cancelled'});
        assert.deepEqual(lastReceipt,{...accepted,status});
        assert.equal(page.nextCursor,null);
        assert.equal(page.history.length,2);
        for(const receipt of [firstReceipt,lastReceipt]){
          const row=page.history.find(item=>item.id===receipt.id);
          assert.equal(row.status,receipt.status);
          assert.equal(row.total,receipt.total);
          assert.ok(row.resolvedAt>=row.createdAt);
        }
        await offer(buyer,409,{...baskets[1-index],action:'checkOrder'});
        assert.deepEqual(await versions(),beforeLookup);
        console.log('Buyer recovered competing Shop decisions without rewriting orders or stock');
        for(const choice of choices)await offer(seller,409,{...choice,revision:7});
        assert.deepEqual(await offer(buyer,200,baskets[index]),{...accepted,status});
        const finalStock=await offer(seller,200,{action:'inventory'});
        assert.equal(finalStock.revision,7);
        assert.deepEqual(finalStock.reserved,{});
        assert.equal(finalStock.products[0].stock,5-sold);
        assert.deepEqual((await offer(seller,200,{action:'read'})).report,{
          fulfilled:sold?1:0,sales:1200*sold,units:sold,pending:0,cancelled:sold?1:2
        });
        const events=(await ledger.get()).docs.map(doc=>doc.data()).filter(row=>row.revision>5)
          .sort((a,b)=>a.revision-b.revision);
        assert.deepEqual(events.map(row=>[row.orderId,row.reason,row.changes]),[
          [saved.id,'Restocked',[{id:'care',name:'Care',before:3-quantity,after:5-quantity,quantity:2}]],
          [accepted.id,sold?'Fulfilled':'Restocked',[{id:'care',name:'Care',before:5-quantity,after:5-sold,quantity}]]
        ]);
      }

      const item={id:'care',price:1200,quantity:3};
      const basket={action:'checkout',key:require('node:crypto').randomUUID(),items:[item]};
      await shop(owner,403,basket);
      await shop(staff,403,basket);
      await shop({token:''},401,basket);
      await shop(buyer,400,{...basket,items:[item,item]});
      await shop(buyer,409,{...basket,items:[{...item,price:1}]});
      await shop(buyer,409,{...basket,items:[item,{...item,id:'hidden'}]});
      await shop(buyer,404,{...basket,slug:second});
      const checkOrder={...basket,action:'checkOrder'};
      for(const patch of [{id:''},{id:'x/y'},{id:'x'.repeat(41)},{price:0},{price:-1},{price:100000000}]){
        const items=[{...item,...patch}];
        await shop(buyer,400,{...checkOrder,items});
        await shop(buyer,400,{...basket,items});
      }
      const boundary={id:'a'.repeat(40),price:99999999,quantity:99};
      assert.equal((await shop(buyer,200,{...checkOrder,items:[boundary]})).found,false);
      const missingOrder=await shop(buyer,200,checkOrder);
      assert.equal(missingOrder.found,false);
      assert.equal(missingOrder.lookupId,require('node:crypto').createHash('sha256')
        .update(JSON.stringify([buyer.uid,basket.key])).digest('hex'));
      assert.equal(Object.hasOwn(missingOrder,'id'),false);
      assert.notEqual((await shop(rival,200,checkOrder)).lookupId,missingOrder.lookupId);
      assert.equal((await shop(owner,200)).pending.length,0);
      await shop(staff,403,checkOrder);
      await shop(owner,403,checkOrder);
      await shop(buyer,400,{...checkOrder,customer:rival.uid});
      await shop(buyer,404,{...checkOrder,slug:second});
      const race=await Promise.all([buyer,rival].map(account=>fetch('http://127.0.0.1:5000/api/business-shop',{
        method:'POST',headers:{Authorization:'Bearer '+account.token,'X-Boustio-Synthetic':'emulator-test',
          'Content-Type':'application/json'},body:JSON.stringify({slug,...basket})
      })));
      assert.deepEqual(race.map(r=>r.status).sort(),[200,409]);
      const winner=race[0].ok?buyer:rival;
      const receipt=await race.find(r=>r.ok).json();
      assert.equal(receipt.total,3600);
      {
        const {reviewOrder}=require('./shop-reconciliation.cjs');
        const {randomBytes,createHmac}=require('node:crypto');
        const connectSecret=randomBytes(32);
        const sim=require('../commercial/stripe-simulation.cjs').simulation({businessId:slug,owner:owner.uid,
          account:'acct_shop',customer:'cus_shop',billingSecret:randomBytes(32),connectSecret});
        const read=(user=owner,businessId=slug)=>reviewOrder(db,auth,sim,user.token,businessId,receipt.id);
        await assert.rejects(read(staff));
        await assert.rejects(read(winner));
        await assert.rejects(read(other));
        await assert.rejects(read(owner,second));
        const initial=await read();
        assert.equal(initial.review,'unmatched');
        assert.equal(initial.orderMinor,3600);
        const actor={uid:owner.uid,businessId:slug,active:true};
        const orderRef=ref.collection('practiceOrders').doc(receipt.id);
        const {lines,total,status}= (await orderRef.get()).data();
        sim.prepareShop(actor,{businessId:slug,id:receipt.id,status,total,lines});
        sim.bind(actor,initial.source,'pi_order');
        function signed(id,type,patch){
          const t=Math.floor(Date.now()/1000);
          const raw=Buffer.from(JSON.stringify({id,type,livemode:false,account:'acct_shop',data:{object:{
            metadata:{reference:initial.source},currency:'gbp',amount:3600,...patch}}}));
          const sig=createHmac('sha256',connectSecret).update(t+'.').update(raw).digest('hex');
          return sim.receive('connect',raw,'t='+t+',v1='+sig);
        }
        signed('evt_order','payment_intent.succeeded',{id:'pi_order',status:'succeeded',amount_received:3600});
        assert.equal((await read()).netSettlementMinor,null);
        signed('evt_statement','fixture.shop_statement',{id:'txn_order',payment_intent:'pi_order',refunded:0,fee:74,net:3526});
        const matched=await read();
        assert.equal(matched.feeMinor,74);
        assert.equal(matched.netSettlementMinor,3526);
        await orderRef.update({lines:lines.map(line=>({...line,id:'substituted'}))});
        await assert.rejects(read(),/Rejected simulation/);
        await orderRef.update({lines});
        assert.deepEqual(await read(),matched);
        assert.equal(JSON.stringify(matched).includes(winner.uid),false);
        assert.equal((await ref.collection('practiceOrders').doc(receipt.id).get()).data().status,'pending');
      }
      {
        const saved=ref.collection('practiceOrders').doc(receipt.id);
        const original=(await saved.get()).data();
        for(const patch of [{total:1},{status:'unknown'},{lines:[]},{signature:null},
          {signature:JSON.stringify([['other',1,original.total]])},
          {lines:[original.lines[0],original.lines[0]],total:original.total*2,
            signature:JSON.stringify(Array(2).fill([original.lines[0].id,original.lines[0].quantity,original.lines[0].price]))},
          {lines:[{...original.lines[0],id:'different'}]},
          {method:original.method==='delivery'?'collection':'delivery'}]){
          await saved.set({...original,...patch});
          await shop(winner,409,checkOrder);
          await shop(winner,409,basket);
          await shop(winner,409,{action:'history'});
          await shop(winner,409,{action:'history',cursor:null});
          if(!patch.status){
            const settings=ref.collection('privatePreview').doc('shop');
            const before=(await settings.get()).data();
            await shop(owner,409,{action:'inventory'});
            await shop(owner,409,{action:'advanceOrder',id:receipt.id,stage:'preparing',revision:before.revision});
            for(const status of ['fulfilled','cancelled']){
              await shop(owner,409,{action:'resolve',id:receipt.id,status,revision:before.revision});
            }
            assert.deepEqual((await settings.get()).data(),before);
          }
          assert.deepEqual((await saved.get()).data(),{...original,...patch});
        }
        await saved.set(original);
      }
      assert.deepEqual(await shop(winner,200,checkOrder),receipt);
      assert.equal((await shop(winner===buyer?rival:buyer,200,checkOrder)).found,false);
      await shop(winner,409,{...checkOrder,items:[{...item,quantity:1}]});
      assert.deepEqual(await shop(winner,200,basket),receipt);
      await shop(winner,409,{...basket,items:[{...item,quantity:1}]});
      const after=await shop(owner,200);
      assert.equal(after.products[0].stock,1);
      assert.equal(after.pending.length,1);
      assert.equal(after.pending[0].customer,undefined);
      assert.deepEqual((await shop(other,200,{slug:second})).pending,[]);
      const history={action:'history'};
      await shop({token:''},401,history);
      await shop(staff,403,history);
      await shop(owner,403,history);
      await shop(winner,400,{...history,customer:rival.uid});
      await shop(winner,400,{...history,cursor:'bad/path'});
      await shop(winner,400,{...history,cursor:null,limit:500});
      {
        const saved=ref.collection('practiceOrders').doc(receipt.id);
        const original=(await saved.get()).data();
        const [line]=original.lines;
        try{
          for(const patch of [{total:1},{status:'other'},{method:'unsupported'},{lines:[]},
            {lines:[{...line,name:{internal:'private'}}]},{lines:[{...line,price:0}]},
            {preparingAt:original.createdAt-1},{readyAt:original.createdAt},{resolvedAt:original.createdAt},
            {status:'fulfilled',resolvedAt:9000000000000000},
            {returnCase:{selected:[{...line,id:{internal:1}}]}}]){
            await saved.set({...original,...patch});
            await shop(winner,409,checkOrder);
            await shop(winner,409,basket);
            await shop(winner,409,{...history,cursor:null});
            await shop(winner,409,history);
            assert.deepEqual((await saved.get()).data(),{...original,...patch});
          }
        }finally{await saved.set(original);}
      }
      const firstPage=await shop(winner,200,{...history,cursor:null});
      assert.equal(firstPage.nextCursor,null);
      const mine=await shop(winner,200,history);
      assert.deepEqual(firstPage.history,mine.history);
      assert.equal(mine.report,undefined);
      assert.equal(mine.history.length,1);
      assert.deepEqual(Object.keys(mine.history[0]).sort(),['createdAt','id','lines','resolvedAt','status','total']);
      assert.equal(mine.history[0].status,'pending');
      assert.equal(mine.history[0].id,receipt.id);
      assert.deepEqual((await shop(winner===buyer?rival:buyer,200,history)).history,[]);
      assert.deepEqual((await shop(winner,200,{...history,slug:second})).history,[]);
      assert.deepEqual(after.report,{fulfilled:0,sales:0,units:0,pending:1,cancelled:0});
      const cancel={action:'resolve',status:'cancelled',revision:4,id:receipt.id};
      await shop(other,403,cancel);
      await shop(winner,403,cancel);
      await shop(other,409,{...cancel,slug:second,revision:0});
      assert.equal((await shop(owner,200,cancel)).products[0].stock,4);
      await shop(owner,409,{...cancel,revision:5});
      assert.equal((await shop(winner,200,basket)).status,'cancelled');
      const next=await shop(buyer,200,{...basket,key:require('node:crypto').randomUUID()});
      const done=await shop(owner,200,{...cancel,revision:6,id:next.id,status:'fulfilled'});
      assert.equal(done.products[0].stock,1);
      assert.ok(done.analytics.count>0);
      assert.equal(done.comparison.current.net,null);
      assert.equal(done.comparison.current.orders,done.analytics.count);

      assert.equal(done.performance.find(p=>p.id==='care').sold,3);
      assert.equal(done.performance.find(p=>p.id==='care').rate,75);
      assert.deepEqual((await shop(other,200,{slug:second})).performance,[]);
      assert.deepEqual(done.pending,[]);
      assert.equal(done.movements[0].reason,'Fulfilled');
      assert.equal(done.movements[0].changes[0].before,done.movements[0].changes[0].after);
      assert.deepEqual(done.report,{fulfilled:1,sales:3600,units:3,pending:0,cancelled:1});
      assert.deepEqual((await shop(owner,200)).report,done.report);
      assert.equal((await shop(other,200,{slug:second})).report.sales,0);
      assert.equal((await shop(winner,200,history)).history.find(o=>o.id===receipt.id).status,'cancelled');
      const fulfilled=(await shop(buyer,200,history)).history.find(o=>o.id===next.id);
      assert.equal(fulfilled.status,'fulfilled');
      {
        const requestCase={action:'requestReturn',id:next.id,kind:'refund'};
        const review={action:'reviewReturn',id:next.id,decision:'approved'};
        await shop(rival,403,requestCase);
        await shop(buyer,403,{...requestCase,slug:second});
        await shop(winner,409,{...requestCase,id:receipt.id});
        await shop(buyer,400,{...requestCase,amount:100});
        await shop(owner,409,review);
        const [first,retry]=await Promise.all([shop(buyer,200,requestCase),shop(buyer,200,requestCase)]);
        assert.deepEqual(first,retry);
        assert.equal(first.returnCase.status,'requested');
        await shop(buyer,409,{...requestCase,kind:'return'});
        await shop(staff,403,review);
        await shop(buyer,403,review);
        assert.equal((await shop(owner,200)).returns[0].status,'requested');
        assert.equal((await shop(other,200,{slug:second})).returns,undefined);
        const decision=await shop(owner,200,review);
        assert.deepEqual(await shop(owner,200,review),decision);
        await shop(owner,409,{...review,decision:'declined'});
        const result=(await shop(buyer,200,history)).history.find(o=>o.id===next.id);
        assert.deepEqual(result.returnCase,decision.returnCase);
        assert.equal(result.returnCase.status,'approved');
        assert.equal(result.returnCase.actor,undefined);
        const events=await db.collection('previewBusinesses').doc(slug).collection('practiceOrders').doc(next.id).collection('returnEvents').get();
        assert.equal(events.size,2);
        assert.equal(events.docs.find(d=>d.id==='request').data().actor,buyer.uid);
        assert.equal(events.docs.find(d=>d.id==='decision').data().actor,owner.uid);
        const unchanged=await shop(owner,200);
        assert.deepEqual(unchanged.report,done.report);
        assert.equal(unchanged.products[0].stock,1);
      }
      assert.ok(fulfilled.resolvedAt>=fulfilled.createdAt);
      assert.deepEqual(fulfilled.lines,[{id:'care',name:'Care',quantity:3,price:1200}]);
      {
        const payments=(who,status,fields={})=>request('manual-payments',who.token,status,{slug,action:'read',...fields});
        await payments({token:''},401);
        await payments(other,403);
        await payments(buyer,403);
        await payments(staff,403);
        const sale=(await payments(owner,200)).choices.find(s=>s.kind==='shop');
        assert.equal(sale.amount,3600);
        const record={action:'record',source:sale.source,version:0,method:'sumup',amount:3600};
        await payments(other,409,{...record,slug:second});
        await payments(owner,400,{...record,verified:true});
        await payments(owner,400,{...record,method:'later'});
        await payments(owner,409,{...record,amount:1});
        await member.update({active:true,grants:['PAYMENTS_READ']});
        await payments(staff,403,record);
        await member.update({grants:['PAYMENTS_READ','PAYMENTS_RECORD']});
        await payments(staff,403,{...record,directCost:0});
        await payments(owner,400,{...record,directCost:100});
        const result=await payments(staff,200,record);
        assert.equal(result.verified,false);
        assert.equal(result.total,3600);
        assert.deepEqual(result.byMethod,{sumup:3600});
        await payments(staff,409,record);
        await payments(owner,409,{...record,version:1});
        const undo={action:'void',source:sale.source,version:1,reason:'wrong_method'};
        await payments(staff,403,undo);
        await payments(owner,400,{...undo,reason:'free text'});
        assert.equal((await payments(owner,200,undo)).total,0);
        await payments(owner,409,undo);
        const fixed=await payments(owner,200,{...record,version:2,method:'bank'});
        assert.deepEqual(fixed.byMethod,{bank:3600});
        const trail=await ref.collection('manualReceipts').doc(sale.source).collection('audit').get();
        assert.equal(trail.size,3);
        assert.equal(trail.docs[0].data().actor,staff.uid);
        assert.equal(trail.docs[1].data().reason,'wrong_method');
        assert.equal((await payments(other,200,{slug:second})).total,0);
        await member.update({active:false});
        await payments(staff,403);
        const visit=ref.collection('appointments').doc('manual-practice');
        await visit.set({synthetic:true,status:'confirmed',date:'2026-12-13',start:'10:00'});
        const booking=(await payments(owner,200)).choices.find(c=>c.kind==='appointment');
        const cash={...record,method:'cash',source:booking.source,amount:2550};
        await payments(owner,400,{...cash,amount:-1});
        await payments(owner,400,{...cash,directCost:-1});
        await payments(owner,400,{...cash,serviceId:'forged'});
        const totals=await payments(owner,200,{...cash,directCost:550});
        assert.ok(totals.rows.every(row=>!Object.hasOwn(row,'attribution')));
        assert.deepEqual(totals.byKind,{appointment:2550,shop:3600});
        assert.equal(totals.total,6150);
        const imported=(await ref.collection('appointments').where('status','==','confirmed').get()).docs.find(d=>d.data().batch);
        const paidSource=require('node:crypto').createHash('sha256').update(slug+':appointment:'+imported.id).digest('hex');
        if(paidSource!==booking.source)await payments(owner,200,{...cash,source:paidSource});
        await request('smart-import',owner.token,409,{slug,action:'undo',token:imported.data().batch});
        if(paidSource!==booking.source)await payments(owner,200,{action:'void',source:paidSource,version:1,reason:'duplicate'});
        const report={action:'report',from:'',to:''};
        await payments(other,403,report);
        await payments(staff,403,report);
        await payments(owner,400,{...report,from:'2026-02-30'});
        await payments(owner,400,{...report,from:'2026-12-13',to:'2026-12-12'});
        const initialReport=await payments(owner,200,report);
        assert.equal(initialReport.settlements.net,null);
        const compactQuery={...report,action:'reconciliationSummary'};
        await payments(other,403,compactQuery);
        await payments(staff,403,compactQuery);
        await payments(owner,400,{...compactQuery,vat:'20'});
        await payments(owner,400,{...compactQuery,from:'2026-02-30'});
        const exceptions=await payments(owner,200,compactQuery);
        assert.deepEqual(exceptions.groups,initialReport.reconciliation);
        assert.deepEqual(Object.keys(exceptions).sort(),['bookingReasons','from','groups','orderReasons','slug','synthetic','to','verified']);
        assert.equal(exceptions.verified,false);
        assert.ok(exceptions.orderReasons.missing>0);
        for(const [key,reasons] of [['orders',exceptions.orderReasons],['bookings',exceptions.bookingReasons]]){
          assert.equal(Object.values(reasons).reduce((n,count)=>n+count,0),exceptions.groups[key].count);
        }
        {
          const {reviewOrder}=require('./shop-reconciliation.cjs');
          const {randomBytes,createHmac}=require('node:crypto');
          const connectSecret=randomBytes(32);
          const sim=require('../commercial/stripe-simulation.cjs').simulation({businessId:slug,owner:owner.uid,
            account:'acct_report',customer:'cus_report',billingSecret:randomBytes(32),connectSecret});
          const check=()=>reviewOrder(db,auth,sim,owner.token,slug,next.id,{saveSnapshot:true});
          const {source,orderMinor}=await check();
          const statementRef=ref.collection('practiceSettlements').doc(source);
          const firstStatement=await statementRef.get();
          await check();
          assert.ok(firstStatement.updateTime.isEqual((await statementRef.get()).updateTime));
          const actor={uid:owner.uid,businessId:slug,active:true};
          sim.prepare(actor,{businessId:slug,id:source,kind:'shop',amountMinor:orderMinor});
          sim.bind(actor,source,'pi_report');
          function deliver(id,type,patch,appointment=false){
            const t=Math.floor(Date.now()/1000);
            const raw=Buffer.from(JSON.stringify({id,type,livemode:false,account:'acct_report',data:{object:{
              metadata:{reference:source},currency:'gbp',amount:orderMinor,...patch}}}));
            const sig=createHmac('sha256',connectSecret).update(t+'.').update(raw).digest('hex');
            const signature='t='+t+',v1='+sig;
            if(appointment)return require('./shop-reconciliation.cjs').receiveAppointment(db,auth,sim,owner.token,slug,imported.id,raw,signature);
            sim.receive('connect',raw,signature);
          }
          deliver('evt_paid','payment_intent.succeeded',{id:'pi_report',status:'succeeded',amount_received:3600});
          deliver('evt_net','fixture.shop_statement',{id:'txn_report',payment_intent:'pi_report',refunded:0,fee:74,net:3526});
          await check();
          assert.ok(!firstStatement.updateTime.isEqual((await statementRef.get()).updateTime));
          const resolvedAt=firstStatement.data().resolvedAt;
          await statementRef.update({checkedAt:resolvedAt-1});
          await check();
          const repairedStatement=await statementRef.get();
          assert.ok(repairedStatement.data().checkedAt>=resolvedAt);
          await check();
          assert.ok(repairedStatement.updateTime.isEqual((await statementRef.get()).updateTime));
          const customerReceipt=async()=> (await shop(buyer,200,history)).history.find(o=>o.id===next.id);
          assert.deepEqual((await customerReceipt()).payment,{paid:3600,refunded:0,history:[]});
          assert.equal((await shop(rival,200,history)).history.some(o=>o.id===next.id),false);
          const {reviewAppointment}=require('./shop-reconciliation.cjs');
          const review=(who=owner)=>reviewAppointment(db,auth,sim,who.token,slug,imported.id);
          await assert.rejects(review());
          const {provisionTerms}=require('./shop-reconciliation.cjs');
          const testBooking=ref.collection('appointments').doc('synthetic-deposit-check');
          await testBooking.create({synthetic:true,status:'confirmed'});
          const quote=(total=6500)=>provisionTerms(db,auth,owner.token,slug,testBooking.id,total);
          const policy={action:'depositPolicy'},edit={action:'setDeposit',percent:40,version:0};
          assert.equal((await payments(owner,200,policy)).percent,25);
          assert.equal((await quote()).depositMinor,1625);
          await payments(staff,403,edit);
          await payments(other,403,edit);
          for(const percent of [-1,101,1.5,'25',null])await payments(owner,400,{...edit,percent});
          assert.equal((await payments(owner,200,edit)).percent,40);
          await payments(owner,409,edit);
          assert.equal((await payments(other,200,{...policy,slug:second})).percent,25);
          assert.equal((await quote()).depositMinor,1625);
          await assert.rejects(quote(6600));
          for(const [version,percent,expected] of [[1,40,2600],[2,0,0],[3,100,6500],[4,25,1625]]){
            await ref.collection('practiceBookingTerms').doc(testBooking.id).delete();
            await payments(owner,200,{...edit,version,percent});
            assert.equal((await quote()).depositMinor,expected);
          }
          await ref.collection('practiceBookingTerms').doc(testBooking.id).delete();
          const services=(await payments(owner,200,policy)).services;
          const scope='service:'+services[0].id;
          const fixed={scope,mode:'fixed',value:1200};
          const newCustomer={scope:'new',mode:'percent',value:50};
          const change={...edit,percent:25,version:5,rules:[newCustomer,fixed]};
          for(const rules of [[fixed,fixed],[{...fixed,value:-1}],[{...fixed,scope:'service:foreign'}],null])
            await payments(owner,400,{...change,rules});
          await payments(owner,200,change);
          assert.equal((await quote()).depositMinor,3250);
          await ref.collection('practiceBookingTerms').doc(testBooking.id).delete();
          await testBooking.update({serviceId:services[0].id});
          assert.equal((await quote()).depositMinor,1200);
          await ref.collection('practiceBookingTerms').doc(testBooking.id).delete();
          await testBooking.delete();
          const terms=ref.collection('practiceBookingTerms').doc(imported.id);
          const visit={id:imported.id,businessId:slug,synthetic:true,status:'confirmed',totalMinor:6500,depositMinor:1500};
          await terms.create({appointment:visit.id,businessId:slug,version:imported.updateTime,totalMinor:6500,depositMinor:1500});
          await assert.rejects(review(staff));
          await assert.rejects(review(other));
          const deposit=sim.prepareAppointment(actor,visit,'deposit');
          sim.bind(actor,deposit.reference,'pi_visit');
          const sendVisit=reference=>deliver('evt_visit','payment_intent.succeeded',{id:'pi_visit',status:'succeeded',amount:1500,
            amount_received:1500,metadata:{reference}},true);
          await assert.rejects(sendVisit(source));
          assert.equal(await sendVisit(deposit.reference),'paid');
          const savedReview=ref.collection('practiceBookingReviews').doc(paidSource);
          const beforeRetry=await savedReview.get();
          assert.equal(beforeRetry.data().deposit,1500);
          assert.deepEqual(beforeRetry.data().refundAttempts,[]);
          assert.deepEqual(beforeRetry.data().transactions.map(t=>t.amountMinor),[1500]);
          assert.equal(await sendVisit(deposit.reference),'duplicate');
          assert.ok(beforeRetry.updateTime.isEqual((await savedReview.get()).updateTime));
          assert.equal(beforeRetry.data().appointmentFeeMinor,null);
          const statement={id:'txn_deposit',payment_intent:'pi_visit',amount:1500,refunded:0,
            fee:45,net:1455,metadata:{reference:deposit.reference}};
          await assert.rejects(deliver('evt_wrong_net','fixture.appointment_statement',{...statement,net:1456},true));
          await assert.rejects(deliver('evt_wrong_lane','fixture.shop_statement',statement,true));
          assert.equal(await deliver('evt_deposit_net','fixture.appointment_statement',statement,true),'matched');
          assert.equal(await deliver('evt_deposit_net','fixture.appointment_statement',statement,true),'duplicate');
          assert.equal((await savedReview.get()).data().appointmentFeeMinor,45);
          await review();
        }
        const figures=await payments(owner,200,report);
        assert.equal(figures.appointmentPayments.fees,45);
        assert.equal(figures.appointmentPayments.deposit,1500);
        assert.equal(figures.appointmentPayments.outstanding,5000);
        assert.equal(figures.appointmentPayments.matched,1);
        assert.equal((await payments(other,200,{...report,slug:second})).appointmentPayments.matched,0);
        assert.equal(figures.settlements.net,3526);
        assert.equal(figures.settlements.details[0].net,3526);
        assert.deepEqual((await payments(other,200,{...report,slug:second})).settlements.details,[]);
        assert.equal(figures.settlements.fees,74);
        assert.equal((await payments(other,200,{...report,slug:second})).settlements.matched,0);
        assert.equal(figures.receipts,6150);
        const pastVisit=ref.collection('appointments').doc('attendance-test');
        await pastVisit.set({owner:buyer.uid,date:'2020-01-02',start:'10:00',end:'10:30',synthetic:true,status:'confirmed',staffId:'initial-staff',serviceId:'initial-service'});
        const period={...report,from:'2020-01-02',to:'2020-01-02'};
        const attendance=(await payments(owner,200,period)).activity;
        const mark={action:'attendance',key:attendance.register[0].key,version:0,outcome:'missed'};
        await payments(other,403,mark);
        await payments(staff,403,mark);
        await payments(other,409,{...mark,slug:second});
        await payments(owner,400,{...mark,outcome:'invalid'});
        await payments(owner,200,mark);
        await payments(owner,409,mark);
        assert.equal((await payments(owner,200,period)).activity.register[0].outcome,'missed');
        const summaryRequest=(user,status,extra={})=>request('appointment-summary',user.token,status,{slug,id:pastVisit.id,...extra});
        const tipSource=require('node:crypto').createHash('sha256').update(slug+':appointment:'+pastVisit.id).digest('hex');
        const tipReview=ref.collection('practiceBookingReviews').doc(tipSource);
        await summaryRequest(buyer,409);
        await tipReview.create({source:tipSource,simulation:true,version:(await pastVisit.get()).updateTime,checkedAt:Date.now(),
          total:6500,deposit:1625,balance:4875,refunds:0,tips:0,outstanding:0,review:false,tipStatus:'absent',
          transactions:[{kind:'deposit',amountMinor:1625,at:1000,privateId:'private'},{kind:'balance',amountMinor:4875,at:2000}]});
        assert.equal((await summaryRequest(buyer,200)).eligible,false);
        await payments(owner,200,{...mark,version:1,outcome:'attended'});
        {
          const attendance=ref.collection('practiceAttendance').doc(mark.key);
          const current=(await attendance.get()).data();
          const audit=attendance.collection('audit').doc(String(current.version));
          const later=attendance.collection('audit').doc('3');
          const verifyBlocked=async()=>{
            const receipt=await summaryRequest(buyer,200);
            assert.equal(receipt.eligible,false);
            assert.equal(receipt.total,6500);
            await summaryRequest(buyer,409,{version:receipt.version,tipMinor:500});
            assert.equal((await ref.collection('practiceTipChoices').doc(tipSource).get()).exists,false);
          };
          try{
            await audit.delete();
            await verifyBlocked();
            await audit.set({...current,outcome:'missed'});
            await verifyBlocked();
            await audit.set(current);
            await later.create({...current,version:3,outcome:'missed'});
            await verifyBlocked();
            await later.delete();
            for(const patch of [{at:0},{actor:''},{at:Date.now()+86400000}]){
              await attendance.set({...current,...patch});
              await audit.set({...current,...patch});
              await verifyBlocked();
            }
          }finally{
            await attendance.set(current);
            await audit.set(current);
          }
        }
        {
          const summary=await summaryRequest(buyer,200);
          assert.equal(summary.eligible,true);
          assert.equal(summary.uid,undefined);
          assert.equal(summary.receipt,tipSource.slice(0,16));
          assert.deepEqual(summary.transactions,[{kind:'deposit',amountMinor:1625,at:1000},{kind:'balance',amountMinor:4875,at:2000}]);
          assert.equal(summary.date,'2020-01-02');
          const choice={version:summary.version,tipMinor:500};
          await summaryRequest(rival,403,choice);
          await summaryRequest(buyer,403,{...choice,slug:second});
          await summaryRequest(buyer,400,{...choice,tipMinor:-1});
          await summaryRequest(buyer,409,{...choice,version:'0'.repeat(64)});
          const originalReview=(await tipReview.get()).data();
          const preference=ref.collection('practiceTipChoices').doc(tipSource);
          try{
            for(const patch of [
              {transactions:[...summary.transactions,{kind:'tip',amountMinor:500,at:3000},{kind:'tip',amountMinor:-500,at:4000}]},
              {refunds:500,transactions:[...summary.transactions,{kind:'balance',amountMinor:-500,at:4000}]},
              ...['failed','canceled','pending'].map(status=>({review:status==='pending',
                refundAttempts:[{kind:'balance',amountMinor:500,status,requestedAt:3000,resolvedAt:status==='pending'?null:4000}]}))
            ]){
              await tipReview.set({...originalReview,...patch});
              const receipt=await summaryRequest(buyer,200);
              assert.equal(receipt.eligible,false);
              assert.deepEqual(receipt.transactions,patch.transactions??summary.transactions);
              await summaryRequest(buyer,409,{...choice,version:receipt.version});
              assert.equal((await preference.get()).exists,false);
            }
          }finally{await tipReview.set(originalReview);}
          await tipReview.update({tipStatus:'pending'});
          assert.equal((await summaryRequest(buyer,200)).eligible,false);
          await tipReview.update({tipStatus:'absent'});
          await summaryRequest(buyer,409,choice);
          choice.version=(await summaryRequest(buyer,200)).version;
          const saved=await Promise.all([summaryRequest(buyer,200,choice),summaryRequest(buyer,200,choice)]);
          assert.ok(saved.every(s=>s.selected===500&&!s.eligible&&s.tips===0));
          await summaryRequest(buyer,409,{...choice,tipMinor:600});
          const originalChoice=(await preference.get()).data();
          for(const patch of [{tipMinor:null},{tipMinor:'500'},{tipMinor:-1},{tipMinor:100000000},
              {version:'invalid'},{at:0},{at:Date.now()+86400000}]){
            await preference.set({...originalChoice,...patch});
            const before=await preference.get();
            await summaryRequest(buyer,409);
            await summaryRequest(buyer,409,choice);
            assert.ok(before.updateTime.isEqual((await preference.get()).updateTime));
          }
          await preference.set(originalChoice);
          const restored=await preference.get();
          await summaryRequest(buyer,200,choice);
          await tipReview.update({checkedAt:originalReview.checkedAt-1});
          const refreshed=await summaryRequest(buyer,200);
          assert.equal(refreshed.selected,500);
          assert.equal(refreshed.eligible,false);
          assert.notEqual(refreshed.version,choice.version);
          await summaryRequest(buyer,409,{...choice,version:refreshed.version});
          assert.ok(restored.updateTime.isEqual((await preference.get()).updateTime));
          await preference.delete();
          await tipReview.delete();
        }
        {
          const returning=ref.collection('appointments').doc('synthetic-returning-check');
          await returning.create({owner:buyer.uid,synthetic:true,status:'confirmed',date:'2027-01-01',serviceId:'initial-service'});
          const current=await payments(owner,200,{action:'depositPolicy'});
          await payments(owner,200,{action:'setDeposit',version:current.version,percent:25,rules:[
            {scope:'new',mode:'percent',value:50},{scope:'returning',mode:'percent',value:0}]});
          const proof=ref.collection('practiceAttendance').doc(mark.key).collection('audit').doc('2');
          const originalProof=(await proof.get()).data();
          try{
            await proof.update({outcome:'missed'});
            await assert.rejects(require('./shop-reconciliation.cjs').provisionTerms(
              db,auth,owner.token,slug,returning.id,6500),/Review attendance history/);
            assert.equal((await ref.collection('practiceBookingTerms').doc(returning.id).get()).exists,false);
            await request('synthetic-booking',buyer.token,503,{slug,date,service:'initial-service',
              staff:'initial-staff',start:'16:30',key:'attendance-evidence',checkout:'preview'});
            assert.equal((await ref.collection('appointments').doc('synthetic-attendance-evidence').get()).exists,false);
          }finally{await proof.set(originalProof);}
          const terms=await require('./shop-reconciliation.cjs').provisionTerms(db,auth,owner.token,slug,returning.id,6500);
          assert.equal(terms.scope,'returning');
          assert.equal(terms.depositMinor,0);
          await ref.collection('practiceBookingTerms').doc(returning.id).delete();
          await returning.delete();
        }
        const overview=(await payments(owner,200,period)).customers;
        assert.equal(overview.visitors,1);
        assert.equal(JSON.stringify(overview).includes(buyer.uid),false);
        assert.equal((await payments(other,200,{...period,slug:second})).customers.visitors,0);
        const loyalty={action:'loyalty'};
        await payments(staff,403,loyalty);
        await payments(other,403,loyalty);
        const initialRewards=await payments(owner,200,loyalty);
        assert.equal(initialRewards.members.length,1);
        assert.equal(initialRewards.members[0].balance,1);
        assert.equal(JSON.stringify(initialRewards).includes(buyer.uid),false);
        const redeem={action:'redeem',member:initialRewards.members[0].id,key:require('node:crypto').randomUUID(),version:0};
        await payments(owner,409,redeem);
        await payments(owner,400,{...redeem,points:1});
        const extraVisits=[];
        for(let day=3;day<=6;day++){
          const doc=ref.collection('appointments').doc('reward-test-'+day);
          extraVisits.push(doc);
          await doc.set({...((await pastVisit.get()).data()),date:'2020-01-0'+day});
        }
        const visitsForRewards=(await payments(owner,200,{...period,from:'2020-01-03',to:'2020-01-06'})).activity.register;
        assert.equal(visitsForRewards.length,4);
        for(const r of visitsForRewards)await payments(owner,200,{...mark,key:r.key,outcome:'attended'});
        await payments(staff,403,redeem);
        await payments(other,409,{...redeem,slug:second});
        const planUpdate={action:'setRewards',reward:4,vipAt:5,revision:0};
        await payments(staff,403,planUpdate);
        await payments(other,403,planUpdate);
        for(const val of [0,101,1.5,'4',null]){
          await payments(owner,400,{...planUpdate,reward:val});
          await payments(owner,400,{...planUpdate,vipAt:val});
        }
        {
          const audit=ref.collection('practiceAttendance').doc(visitsForRewards[0].key).collection('audit');
          const proof=audit.doc('1');
          const original=(await proof.get()).data();
          const checkConflict=async()=>{
            await payments(owner,409,loyalty);
            await payments(owner,409,redeem);
            await payments(owner,409,planUpdate);
            await shop(buyer,409,{action:'joinRewards',revision:0});
            assert.equal((await shop(buyer,200,{action:'myRewards'})).active,false);
            assert.equal((await ref.collection('practiceRewards').doc(redeem.key).get()).exists,false);
          };
          try{
            await proof.delete();
            await checkConflict();
            await proof.set({...original,outcome:'missed'});
            await checkConflict();
          }finally{await proof.set(original);}
          assert.equal((await payments(owner,200,loyalty)).members[0].balance,5);
        }
        const changedPlan=await payments(owner,200,planUpdate);
        assert.equal(changedPlan.members[0].vip,true);
        assert.equal(changedPlan.revision,1);
        assert.equal((await payments(other,200,{...loyalty,slug:second})).revision,0);
        await payments(owner,409,planUpdate);
        await payments(owner,409,redeem);
        await payments(owner,200,{...planUpdate,revision:1,reward:5,vipAt:10});
        redeem.revision=2;
        const twice=await Promise.all([payments(owner,200,redeem),payments(owner,200,redeem)]);
        for(const result of twice){
          assert.equal(result.members[0].balance,0);
          assert.equal(result.history.length,1);
          assert.equal(result.history[0].actor,undefined);
        }
        await payments(owner,409,{...redeem,key:require('node:crypto').randomUUID()});
        await payments(owner,200,{...mark,key:visitsForRewards[0].key,version:1,outcome:'unknown'});
        assert.equal((await payments(owner,200,loyalty)).members[0].balance,-1);
        const mineOnly={action:'myRewards'};
        const enrol={action:'joinRewards',revision:0};
        await shop(staff,403,enrol);
        await shop(owner,403,enrol);
        await shop(rival,400,{...mineOnly,member:buyer.uid});
        assert.equal((await shop(buyer,200,mineOnly)).balance,undefined);
        const joined=await shop(buyer,200,enrol);
        assert.equal(joined.balance,-1);
        assert.equal(joined.earned,4);
        const membership=ref.collection('practiceEnrolments').doc(redeem.member);
        const joinedRecord=await membership.get();
        assert.deepEqual(await shop(buyer,200,enrol),joined);
        assert.ok(joinedRecord.updateTime.isEqual((await membership.get()).updateTime));
        const joinProof=membership.collection('audit').doc('1');
        const originalJoin=(await joinProof.get()).data();
        try{
          await joinProof.update({active:false});
          await shop(buyer,409,mineOnly);
          await shop(buyer,409,enrol);
          await joinProof.delete();
          await shop(buyer,409,mineOnly);
          assert.ok(joinedRecord.updateTime.isEqual((await membership.get()).updateTime));
        }finally{await joinProof.set(originalJoin);}
        assert.equal(joined.history,undefined);
        assert.equal((await shop(rival,200,enrol)).balance,0);
        assert.equal((await shop(buyer,200,{...mineOnly,slug:second})).active,false);
        const adjusted=await payments(owner,200,{...planUpdate,revision:2});
        assert.equal(adjusted.history[0].points,5);
        {
          const settings=ref.collection('practiceSettings').doc('loyalty');
          const saved=(await settings.get()).data();
          const audit=settings.collection('audit');
          const previous=(await audit.doc('2').get()).data();
          try{
            await settings.set(previous);
            await payments(owner,409,loyalty);
            await payments(owner,409,{...planUpdate,revision:2});
            await shop(buyer,409,mineOnly);
            assert.deepEqual((await settings.get()).data(),previous);
            assert.equal((await audit.get()).size,3);
          }finally{await settings.set(saved);}
          const refreshed=await payments(owner,200,loyalty);
          assert.equal(refreshed.revision,3);
          assert.equal(refreshed.reward,planUpdate.reward);
          assert.equal(refreshed.vipAt,planUpdate.vipAt);
        }
        assert.equal(adjusted.members[0].balance,-1);
        assert.equal((await payments(owner,200,redeem)).history.length,1);
        assert.equal((await shop(buyer,200,mineOnly)).reward,4);
        await payments(owner,409,{...redeem,revision:adjusted.revision});
        {
          const ledger=ref.collection('practiceRewards');
          const entry=ledger.doc(redeem.key);
          const saved=(await entry.get()).data();
          const copy=ledger.doc(require('node:crypto').randomUUID());
          const reject=async()=>{
            await payments(owner,409,loyalty);
            await payments(owner,409,redeem);
            await shop(buyer,409,mineOnly);
          };
          try{
            await copy.create(saved);
            await reject();
            await copy.delete();
            for(const patch of [{version:1},{points:-1},{points:4},{revision:adjusted.revision+1},{actor:other.uid}]){
              await entry.set({...saved,...patch});
              await reject();
            }
          }finally{await entry.set(saved);}
          const policyAudit=ref.collection('practiceSettings').doc('loyalty').collection('audit');
          const earlier=policyAudit.doc(String(saved.revision));
          const originalPolicy=(await earlier.get()).data();
          try{
            await earlier.update({reward:4});
            await reject();
            await earlier.delete();
            await reject();
          }finally{await earlier.set(originalPolicy);}
          assert.equal((await shop(buyer,200,mineOnly)).balance,-1);
          assert.equal((await payments(owner,200,redeem)).history.length,1);
        }
        const left=await shop(buyer,200,{action:'leaveRewards',revision:1});
        assert.equal(left.active,false);
        assert.equal(left.balance,undefined);
        const leftRecord=await membership.get();
        assert.deepEqual(await shop(buyer,200,{action:'leaveRewards',revision:1}),left);
        assert.ok(leftRecord.updateTime.isEqual((await membership.get()).updateTime));
        await shop(buyer,409,enrol);
        assert.equal((await shop(buyer,200,{...enrol,revision:2})).balance,-1);
        await shop(buyer,409,{action:'leaveRewards',revision:1});
        await shop(buyer,409,enrol);
        assert.equal((await membership.collection('audit').get()).size,3);
        for(const doc of extraVisits)await doc.delete();
        await pastVisit.update({status:'cancelled'});
        await payments(owner,409,{...mark,version:2});
        assert.equal((await payments(owner,200,period)).activity.register.length,0);
        await pastVisit.delete();
        assert.equal(figures.services[0].contribution,2000);
        assert.equal(figures.professionals[0].amount,2550);
        assert.deepEqual((await payments(other,200,{...report,slug:second})).services,[]);
        assert.equal(figures.sales,3600);
        assert.equal(figures.matched,3600);
        assert.equal(figures.profit,null);
        const expense={action:'expense',key:require('node:crypto').randomUUID(),category:'Rent',
          day:'2026-12-13',amount:1200,input:200};
        await payments(staff,403,expense);
        await payments(other,403,expense);
        await payments(owner,400,{...expense,input:1500});
        await payments(owner,400,{...expense,day:'2026-02-30'});
        await payments(owner,400,{...expense,category:'invalid'});
        await payments(owner,400,{...report,vat:'invalid'});
        await payments(owner,200,expense);
        await payments(owner,200,expense);
        await payments(owner,409,{...expense,amount:900});
        const summaryQuery={action:'expenseSummary',from:expense.day,to:expense.day};
        await payments(staff,403,summaryQuery);
        await payments(other,403,summaryQuery);
        await payments(owner,400,{...summaryQuery,from:''});
        await payments(owner,400,{...summaryQuery,from:'2026-02-30'});
        await payments(owner,400,{...summaryQuery,includeRecords:true});
        const compact=await payments(owner,200,summaryQuery);
        assert.equal(compact.amount,1200);
        assert.equal(compact.prior,0);
        assert.deepEqual(compact.categories,[{category:'Rent',amount:1200,count:1,share:100,prior:0,change:1200}]);
        assert.deepEqual(compact.trend,[{from:expense.day,to:expense.day,priorFrom:'2026-12-12',
          priorTo:'2026-12-12',amount:1200,prior:0,difference:1200,percent:null}]);
        assert.deepEqual(Object.keys(compact).sort(),['amount','categories','currency','from','prior','priorFrom',
          'priorTo','slug','synthetic','to','trend','verified']);
        assert.equal((await payments(other,200,{...summaryQuery,slug:second})).amount,0);
        const nextDay=await payments(owner,200,{...summaryQuery,from:'2026-12-14',to:'2026-12-14'});
        assert.equal(nextDay.prior,1200);
        assert.equal(nextDay.trend[0].percent,-100);
        const withCost=await payments(owner,200,{...report,vat:'20'});
        assert.equal(withCost.summary.income,6150);
        assert.equal(withCost.summary.expenses,1200);
        assert.equal(withCost.summary.input,200);
        assert.equal(withCost.summary.net,null);
        assert.equal(withCost.overheads.length,1);
        assert.equal((await payments(other,200,{...report,slug:second})).summary.expenses,0);
        const remove={action:'voidExpense',key:expense.key,reason:'incorrect'};
        await payments(other,403,remove);
        await payments(owner,200,remove);
        await payments(owner,200,remove);
        await payments(owner,409,expense);
        assert.deepEqual((await payments(owner,200,summaryQuery)).categories,[]);
        assert.equal((await payments(owner,200,report)).summary.expenses,0);
        const audit=(await ref.collection('practiceExpenses').doc(expense.key).get()).data();
        assert.equal(audit.voidedBy,owner.uid);
        assert.equal(audit.amount,1200);
        assert.equal(figures.items[0].missing,3);
        assert.deepEqual(figures.unmatched,[]);
        assert.equal((await payments(other,200,{...report,slug:second})).sales,0);
        assert.equal((await payments(owner,200,{...report,to:'2000-01-01'})).receipts,0);
        assert.equal((await shop(owner,200)).report.sales,3600);
        assert.equal((await visit.get()).data().status,'confirmed');
      }
      await shop(owner,200,{...publish,revision:7,listed:false});
      await shop(buyer,404,basket);
      await request(preview,owner.token,404);
      {
        const oil={...product,id:'oil',name:'Oil',stock:5,price:1000};
        const create={...add,product:oil,revision:8,unitCost:420};
        await shop(owner,400,{...create,unitCost:-1});
        await shop(owner,200,create);
        await shop(owner,200,{...publish,revision:9});
        assert.equal((await request(preview,owner.token,200)).products.find(p=>p.id==='oil').unitCost,undefined);
        const sale=await shop(buyer,200,{...basket,key:require('node:crypto').randomUUID(),
          items:[{id:'oil',quantity:2,price:1000}]});
        await shop(owner,200,{...create,revision:11,product:{...oil,stock:3},unitCost:900});
        await shop(owner,200,{...cancel,id:sale.id,revision:12,status:'fulfilled'});
        const figures=await request('manual-payments',owner.token,200,{slug,action:'report',from:'',to:''});
        assert.equal(figures.items.find(p=>p.id==='oil').profit,1160);
        assert.equal(figures.unmatched.length,1);
        assert.equal(figures.sales,5600);
        assert.equal(figures.receipts,6150);
        assert.equal(figures.matched,3600);
        assert.equal((await shop(buyer,200,history)).history.find(o=>o.id===sale.id).costs,undefined);
        await shop(owner,200,{...publish,revision:13,listed:false});
        const greeting={action:'welcome',revision:14,welcome:'Our salon favourites'};
        await shop(other,403,greeting);
        const titled={...greeting,collectionTitle:'Winter essentials',headerStyle:'lagoon',logo:'AHVu'.repeat(16384)};
        for(const logo of ['bad','!'.repeat(65536),42,{}])await shop(owner,400,{...titled,logo});
        for(const headerStyle of ['red','<style>',42,null])await shop(owner,400,{...titled,headerStyle});
        await shop(staff,403,titled);
        await shop(other,403,titled);
        for(const title of ['x'.repeat(49),'<img>',42,' Wrong '])
          await shop(owner,400,{...greeting,collectionTitle:title});
        await shop(owner,400,{...greeting,welcome:'x'.repeat(161)});
        await shop(owner,400,{...greeting,welcome:'<script>'});
        await shop(owner,400,{...greeting,listed:true});
        assert.equal((await shop(owner,200,titled)).welcome,greeting.welcome);
        assert.equal((await shop(owner,200)).collectionTitle,titled.collectionTitle);
        assert.equal((await shop(other,200,{slug:second})).collectionTitle,undefined);
        await shop(owner,409,greeting);
        assert.equal((await shop(other,200,{slug:second})).welcome,undefined);
        await request(preview,owner.token,404);
        const tagged={...add,revision:15,product:{...oil,stock:3,category:'Hair care',picture:'dropper',featured:true}};
        await shop(owner,400,{...tagged,product:{...tagged.product,category:'x'.repeat(33)}});
        await shop(owner,400,{...tagged,product:{...tagged.product,picture:'https://example.test/image.png'}});
        await shop(owner,400,{...tagged,product:{...tagged.product,featured:'true'}});
        for(const photo of ['data:image/png;base64,AAAA','A'.repeat(65535),'!'.repeat(65536),123])
          await shop(owner,400,{...tagged,photo});
        const samplePhoto='A'.repeat(65536);
        await shop(owner,200,{...tagged,photo:samplePhoto});
        assert.equal((await shop(owner,200)).photos.p_oil,samplePhoto);
        assert.equal((await shop(other,200,{slug:second})).photos,undefined);
        await shop(owner,200,{...add,revision:16,photo:'B'.repeat(65536),product:{...product,id:'draft',picture:'tin',featured:true,visible:false,category:'Private range'}});
        await shop(owner,200,{...publish,revision:17});
        const display=await request(preview,owner.token,200);
        assert.equal(display.welcome,greeting.welcome);
        assert.equal(display.collectionTitle,titled.collectionTitle);
        assert.equal(display.headerStyle,'lagoon');
        assert.equal(display.logo,titled.logo);
        assert.equal((await shop(owner,200)).logo,titled.logo);
        assert.equal((await shop(other,200,{slug:second})).logo,undefined);
        await shop(owner,409,{...titled,logo:null});
        assert.equal((await shop(owner,200)).headerStyle,'lagoon');
        assert.equal((await shop(other,200,{slug:second})).headerStyle,undefined);
        assert.equal(display.products.find(p=>p.id==='oil').photo,samplePhoto);
        assert.equal(JSON.stringify(display).includes('B'.repeat(100)),false);
        assert.equal(display.photos,undefined);
        assert.equal(display.products.find(p=>p.id==='oil').category,'Hair care');
        assert.equal(JSON.stringify(display).includes('Private range'),false);
        assert.deepEqual(display.products.filter(p=>p.featured).map(p=>[p.id,p.picture]),[['oil','dropper']]);
        assert.equal((await shop(other,200,{slug:second})).products.some(p=>p.picture==='dropper'),false);
        await shop(owner,200,{...greeting,revision:18,welcome:'',collectionTitle:'',logo:null});
        assert.equal((await request(preview,owner.token,200)).collectionTitle,undefined);
        assert.equal((await request(preview,owner.token,200)).headerStyle,'lagoon');
        assert.equal((await request(preview,owner.token,200)).logo,undefined);
        assert.equal((await request(preview,owner.token,200)).welcome,undefined);
        await shop(owner,200,{...publish,revision:19,listed:false});
        await shop(owner,409,{...tagged,photo:null});
        await shop(owner,200,{...tagged,revision:20});
        assert.equal((await shop(owner,200)).photos.p_oil,samplePhoto);
        await shop(owner,200,{...tagged,revision:21,photo:null});
        assert.equal((await shop(owner,200)).photos.p_oil,undefined);
        await shop(owner,200,{...publish,revision:22});
        const shipping={action:'delivery',revision:23,delivery:true};
        const dispatch={...basket,method:'delivery',key:require('node:crypto').randomUUID(),
          items:[{id:'oil',quantity:2,price:1000}]};
        await shop(buyer,409,dispatch);
        await shop(buyer,400,{...dispatch,method:'unknown'});
        await shop(other,403,shipping);
        await shop(owner,400,{...shipping,delivery:'yes'});
        await shop(owner,200,shipping);
        assert.equal((await request(preview,owner.token,200)).delivery,true);
        assert.equal((await shop(other,200,{slug:second})).delivery,undefined);
        await shop(buyer,400,{...dispatch,address:'Test'});
        const placed=await shop(buyer,200,dispatch);
        assert.equal(placed.method,'delivery');
        assert.equal(placed.total,2000);
        await shop(buyer,409,{...dispatch,method:'collection'});
        const queue=await shop(owner,200,{...shipping,revision:25,delivery:false});
        assert.equal(queue.pending.find(o=>o.id===placed.id).method,'delivery');
        assert.equal(queue.reserved.oil,2);
        assert.equal(queue.valuation.reservedCost,1800);
        assert.equal(queue.valuation.availableCost,900);
        assert.ok(queue.valuation.missing>0);
        assert.equal((await request(preview,owner.token,200)).valuation,undefined);
        await shop(owner,409,{action:'adjust',id:'oil',revision:26,delta:9998,reason:'Delivery received'});
        await shop(owner,409,{...tagged,revision:26,product:{...tagged.product,stock:9999}});
        assert.equal((await request(preview,owner.token,200)).movements,undefined);
        assert.equal(queue.products.find(p=>p.id==='oil').stock,1);
        assert.equal((await shop(buyer,200,dispatch)).id,placed.id);
        assert.equal((await shop(buyer,200,history)).history.find(o=>o.id===placed.id).method,'delivery');
        const restoredStock=await shop(owner,200,{...cancel,revision:26,id:placed.id});
        assert.equal(restoredStock.products.find(p=>p.id==='oil').stock,3);
        assert.equal(restoredStock.reserved,undefined);
        const pickup=await shop(buyer,200,{...dispatch,key:require('node:crypto').randomUUID(),method:'collection'});
        assert.equal(pickup.method,'collection');
        await shop(owner,200,{...cancel,revision:28,id:pickup.id});
        await shop(owner,200,{...publish,revision:29,listed:false});
        const adjust={action:'adjust',revision:30,id:'oil',delta:5,reason:'Delivery received'};
        await shop(other,403,adjust);
        for(const delta of [0,1.5,-2,'3'])await shop(owner,400,{...adjust,delta});
        await shop(owner,400,{...adjust,reason:'Damaged'});
        await shop(owner,409,{...adjust,delta:-4,reason:'Damaged'});
        const received=await shop(owner,200,adjust);
        assert.equal(received.products.find(p=>p.id==='oil').stock,8);
        await shop(owner,409,adjust);
        const loss=await shop(owner,200,{...adjust,revision:31,delta:-6,reason:'Damaged'});
        assert.equal(loss.movements[0].changes[0].after,2);
        const counted=await shop(owner,200,{...adjust,revision:32,delta:1,reason:'Count correction'});
        assert.deepEqual(counted.movements.slice(0,5).map(m=>m.reason),
          ['Count correction','Damaged','Delivery received','Restocked','Reserved']);
        assert.equal(counted.movements.filter(m=>m.orderId===placed.id&&m.reason==='Reserved').length,1);
        assert.equal(counted.movements[0].actor,undefined);
        assert.equal(counted.valuation.availableCost,2700);
        assert.equal(counted.valuation.reservedCost,0);
        const alertEdit={...tagged,revision:33,threshold:0};
        for(const threshold of [-1,10000,1.5,'2'])await shop(owner,400,{...alertEdit,threshold});
        assert.equal((await shop(owner,200,alertEdit)).thresholds.p_oil,0);
        await shop(owner,409,alertEdit);
        assert.equal((await shop(other,200,{slug:second})).thresholds.p_oil,undefined);
        const free=await shop(owner,200,{...alertEdit,revision:34,threshold:5,unitCost:0});
        assert.equal(free.valuation.availableCost,0);
        assert.equal(free.valuation.missing,counted.valuation.missing);
        assert.equal(free.thresholds.p_oil,5);
        const cleared=await shop(owner,200,{...alertEdit,revision:35,threshold:null,unitCost:900});
        assert.equal(cleared.thresholds.p_oil,undefined);
        {
          const id=sale.id;
          const ask={action:'requestReturn',kind:'return',id,reason:'Damaged',quantities:[1]};
          for(const quantities of [[3],[-1],[0],[1.5],[1,1],[]])await shop(buyer,400,{...ask,quantities});
          await shop(buyer,400,{...ask,reason:'invalid'});
          const lookup={...ask,action:'checkReturn'};
          const receiptRef=ref.collection('practiceOrders').doc(id);
          const stamp=async()=> (await receiptRef.get()).updateTime;
          const beforeRequest=await stamp();
          const pending=await shop(buyer,200,lookup);
          assert.equal(pending.lookupId,id);
          assert.equal(pending.found,false);
          assert.equal(Object.hasOwn(pending,'returnCase'),false);
          assert.ok(beforeRequest.isEqual(await stamp()));
          assert.equal((await receiptRef.collection('returnEvents').get()).size,0);
          await shop(buyer,400,{action:'checkReturn',id,kind:'return'});
          const item=(await shop(buyer,200,ask)).returnCase;
          const submitted=await stamp();
          const found=await shop(buyer,200,lookup);
          assert.equal(found.found,true);
          assert.equal(found.lookupId,id);
          assert.deepEqual(found.returnCase,item);
          await shop(rival,403,lookup);
          await shop(owner,403,lookup);
          await shop(staff,403,lookup);
          await shop(buyer,409,{...lookup,quantities:[2]});
          await shop(buyer,409,{...lookup,kind:'refund'});
          assert.ok(submitted.isEqual(await stamp()));
          assert.equal((await receiptRef.collection('returnEvents').get()).size,1);
          assert.equal(item.amount,1000);
          assert.equal(item.selected[0].quantity,1);
          await shop(buyer,409,{...ask,quantities:[2]});
          const stock={action:'restockReturn',id},queue={action:'queueRefund',id};
          await shop(owner,409,stock);
          await shop(owner,200,{action:'reviewReturn',decision:'approved',id});
          assert.equal((await shop(buyer,200,lookup)).returnCase.status,'approved');
          await shop(staff,403,stock);
          await shop(buyer,403,queue);
          await shop(owner,409,queue);
          const returnRef=ref.collection('practiceOrders').doc(id);
          const approved=(await returnRef.get()).data().returnCase;
          const {selected,...incomplete}=approved;
          for(const bad of [incomplete,{...approved,amount:1},{...approved,quantities:[2]},
            {...approved,selected:[{...selected[0],name:'Other product'}]}]){
            await returnRef.update({returnCase:bad});
            await shop(buyer,409,{action:'history',cursor:null});
            await shop(buyer,409,lookup);
            await shop(buyer,409,ask);
            await shop(owner,409,{action:'reviewReturn',decision:'approved',id});
            assert.deepEqual((await returnRef.get()).data().returnCase,bad);
          }
          await returnRef.update({returnCase:incomplete});
          await shop(owner,409,stock);
          assert.equal((await returnRef.collection('returnEvents').doc('restockReturn').get()).exists,false);
          await returnRef.update({returnCase:approved});
          const before=cleared.products.find(p=>p.id==='oil').stock;
          const responses=await Promise.all([shop(owner,200,stock),shop(owner,200,stock)]);
          assert.deepEqual(responses[0],responses[1]);
          assert.deepEqual(await shop(owner,200,stock),responses[0]);
          const business=db.collection('previewBusinesses').doc(slug);
          const audit=await business.collection('practiceOrders').doc(id).collection('returnEvents').doc('restockReturn').get();
          assert.equal(audit.data().at,responses[0].returnCase.restockedAt);
          assert.equal(audit.data().actor,owner.uid);
          const completed=(await returnRef.get()).data();
          const inventory=await shop(owner,200,{action:'inventory'});
          try{
            for(const patch of [{actor:buyer.uid},{amount:1},{at:audit.data().at+1},{action:'queueRefund'}]){
              await audit.ref.set({...audit.data(),...patch});
              await shop(owner,409,stock);
              assert.deepEqual((await returnRef.get()).data(),completed);
            }
            await audit.ref.set(audit.data());
            await returnRef.update({returnCase:approved});
            await shop(owner,409,stock);
            await returnRef.set(completed);
            await audit.ref.delete();
            await shop(owner,409,stock);
            assert.deepEqual(await shop(owner,200,{action:'inventory'}),inventory);
          }finally{
            await returnRef.set(completed);
            await audit.ref.set(audit.data());
          }
          assert.deepEqual(await shop(owner,200,stock),responses[0]);
          const ledger=await business.collection('privatePreview').doc('shop').collection('stockMovements').get();
          const returned=ledger.docs.map(d=>d.data()).filter(m=>m.orderId===id&&m.reason==='Return received');
          assert.equal(returned.length,1);
          assert.equal(returned[0].changes.find(c=>c.id==='oil').quantity,1);
          assert.equal((await db.collection('syntheticBookingLeases').doc('shop-returns-'+slug).get()).exists,false);
          const updated=await shop(owner,200);
          assert.equal(updated.products.find(p=>p.id==='oil').stock,before+1);
          assert.equal(updated.revision,cleared.revision+1);
          assert.equal(updated.performance.find(p=>p.id==='oil').sold,cleared.performance.find(p=>p.id==='oil').sold-1);
          assert.equal(updated.movements[0].reason,'Return received');
          const {reviewOrder,processQueuedRefund,retryShopRefund}=require('./shop-reconciliation.cjs');
          const {randomBytes,createHmac}=require('node:crypto');
          const connectSecret=randomBytes(32);
          const sim=require('../commercial/stripe-simulation.cjs').simulation({businessId:slug,owner:owner.uid,
            account:'acct_returns',customer:'cus_returns',billingSecret:randomBytes(32),connectSecret});
          const args=[db,auth,sim,owner.token,slug,id];
          const {source}=await reviewOrder(...args);
          const actor={uid:owner.uid,businessId:slug,active:true};
          sim.prepare(actor,{businessId:slug,id:source,kind:'shop',amountMinor:2000});
          sim.bind(actor,source,'pi_returns');
          function deliver(event,type,patch){
            const t=Math.floor(Date.now()/1000);
            const raw=Buffer.from(JSON.stringify({id:event,type,livemode:false,account:'acct_returns',data:{object:{
              metadata:{reference:source},currency:'gbp',amount:2000,...patch}}}));
            const sig=createHmac('sha256',connectSecret).update(t+'.').update(raw).digest('hex');
            sim.receive('connect',raw,'t='+t+',v1='+sig);
          }
          deliver('evt_return_paid','payment_intent.succeeded',{id:'pi_returns',status:'succeeded',amount_received:2000});
          deliver('evt_return_statement','fixture.shop_statement',{id:'txn_returns',payment_intent:'pi_returns',refunded:0,fee:50,net:1950});
          await reviewOrder(...args,{saveSnapshot:true});
          await assert.rejects(processQueuedRefund(...args));
          const stockedCase=(await returnRef.get()).data().returnCase;
          await returnRef.update({returnCase:{...stockedCase,amount:2000}});
          await shop(owner,409,queue);
          assert.equal((await returnRef.collection('returnEvents').doc('queueRefund').get()).exists,false);
          await returnRef.update({returnCase:stockedCase});
          const queued=await Promise.all([shop(owner,200,queue),shop(owner,200,queue)]);
          assert.deepEqual(queued[0],queued[1]);
          const queuedOrder=business.collection('practiceOrders').doc(id);
          const queuedSnapshot=(await queuedOrder.get()).data();
          const approvedCase=queuedSnapshot.returnCase;
          try{
            for(const signature of [null,JSON.stringify([['different',2,1000]])]){
              await queuedOrder.update({signature});
              await shop(owner,409,queue);
              await shop(owner,409,stock);
              await assert.rejects(processQueuedRefund(...args),/Return evidence/);
              assert.equal(sim.report(actor,'connect').pendingRefundMinor,0);
              assert.deepEqual((await queuedOrder.get()).data(),{...queuedSnapshot,signature});
            }
          }finally{await queuedOrder.set(queuedSnapshot);}
          const {amount:approvedAmount,...missingAmount}=approvedCase;
          assert.equal(approvedAmount,1000);
          for(const corrupted of [missingAmount,{...approvedCase,amount:2000},
              {...approvedCase,quantities:[2]},{...approvedCase,selected:[]},
              {...approvedCase,refundAttempt:2},{...approvedCase,retryRequestedAt:Date.now()}]){
            await queuedOrder.update({returnCase:corrupted});
            await assert.rejects(processQueuedRefund(...args),/Return evidence/);
            assert.equal(sim.report(actor,'connect').pendingRefundMinor,0);
          }
          await queuedOrder.update({returnCase:approvedCase});
          const settlement=business.collection('practiceSettlements').doc(source);
          let refund=await processQueuedRefund(...args);
          assert.equal(refund.amount,1000);
          await assert.rejects(retryShopRefund(...args,1),/Retry unavailable/);
          for(const [attempt,status] of [[1,'failed'],[2,'canceled']]){
            deliver('evt_unsuccessful_'+attempt,'refund.updated',{id:'re_unsuccessful_'+attempt,
              payment_intent:'pi_returns',amount:1000,status,metadata:refund.metadata});
            assert.deepEqual(await processQueuedRefund(...args),refund);
            const failedStatement=await settlement.get();
            assert.deepEqual(await processQueuedRefund(...args),refund);
            assert.ok(failedStatement.updateTime.isEqual((await settlement.get()).updateTime));
            const report=(await request('manual-payments',owner.token,200,
              {slug,action:'report',from:'',to:''})).settlements.returns;
            const row=report.details.find(r=>r.status===(attempt===1?'failed':'cancelled'));
            assert.equal(row.refundAttempt,attempt);
            assert.equal(report.reconciled,0);
            assert.equal(report.restocked,1);
            await assert.rejects(retryShopRefund(db,auth,sim,other.token,slug,id,attempt),/Forbidden/);
            await assert.rejects(retryShopRefund(...args,attempt+1),/Retry unavailable/);
            const command={action:'requestRefundRetry',id,attempt};
            await shop(other,403,command);
            await shop(owner,400,{...command,amount:1});
            await shop(owner,409,{...command,attempt:attempt+1});
            if(attempt===1){
              const priorRef=queuedOrder.collection('returnEvents').doc('refundResult');
              await priorRef.update({actor:other.uid});
              await shop(owner,409,command);
              await assert.rejects(retryShopRefund(...args,attempt),/Review refund/);
              await priorRef.update({actor:owner.uid});
              await retryShopRefund(...args,attempt);
            }
            else {
              assert.equal((await shop(owner,200,command)).retryRequested,true);
              assert.equal((await shop(owner,200,command)).retryRequested,true);
              const requestRef=queuedOrder.collection('returnEvents').doc('requestRetry-'+attempt);
              const savedRequest=(await requestRef.get()).data();
              const savedCase=(await queuedOrder.get()).data().returnCase;
              for(const at of [savedCase.refundAt-1,8640000000000001]){
                await requestRef.update({at});
                await queuedOrder.update({'returnCase.retryRequestedAt':at});
                await shop(owner,409,command);
                await assert.rejects(processQueuedRefund(...args),/Return evidence/);
              }
              await queuedOrder.update({returnCase:savedCase});
              await requestRef.set(savedRequest);
              await requestRef.update({amount:savedRequest.amount+1});
              await shop(owner,409,command);
              await assert.rejects(processQueuedRefund(...args),/Return evidence/);
              await requestRef.set(savedRequest);
              assert.ok((await shop(owner,200)).returns.find(r=>r.id===id).retryRequestedAt);
              const pendingRetry=(await shop(buyer,200,history)).history.find(o=>o.id===id);
              assert.ok(pendingRetry.returnCase.retryRequestedAt);
              assert.equal(pendingRetry.returnCase.refundStatus,'cancelled');
              assert.equal(pendingRetry.returnCase.refundAttempt,2);
              assert.equal((await shop(rival,200,history)).history.some(o=>o.id===id),false);
            }
            const next=await processQueuedRefund(...args);
            await assert.rejects(retryShopRefund(...args,attempt),/Retry unavailable/);
            await shop(owner,409,command);
            assert.notEqual(next.idempotencyKey,refund.idempotencyKey);
            assert.equal(next.amount,refund.amount);
            refund=next;
          }
          assert.equal(refund.amount,1000);
          {
            const events=queuedOrder.collection('returnEvents');
            const request=events.doc('requestRetry-2');
            const saved=(await request.get()).data();
            const advanced=(await events.doc('retry-2').get()).data();
            assert.equal(advanced.requestedAt,saved.at);
            const before=sim.report(actor,'connect');
            try{
              for(const patch of [{at:advanced.at+1},{amount:1},{actor:other.uid}]){
                await request.set({...saved,...patch});
                await assert.rejects(processQueuedRefund(...args),/Return evidence/);
              }
              await request.delete();
              await assert.rejects(processQueuedRefund(...args),/Return evidence/);
              assert.deepEqual(sim.report(actor,'connect'),before);
            }finally{await request.set(saved);}
          }
          assert.deepEqual(await processQueuedRefund(...args),refund);
          const receiptFor=async()=> (await shop(buyer,200,history)).history.find(o=>o.id===id);
          assert.equal((await receiptFor()).returnCase.refundStatus,undefined);
          deliver('evt_return_refund','refund.updated',{id:'re_item',payment_intent:'pi_returns',amount:1000,
            status:'succeeded',metadata:refund.metadata});
          deliver('evt_return_final','fixture.shop_statement',{id:'txn_after',payment_intent:'pi_returns',refunded:1000,fee:50,net:950});
          const outcome=business.collection('practiceOrders').doc(id).collection('returnEvents').doc('refundResult-3');
          const interrupted={
            collection:name=>db.collection(name),
            runTransaction:callback=>db.runTransaction(tx=>callback({
              get:ref=>tx.get(ref),
              getAll:(...refs)=>tx.getAll(...refs),
              create:(...values)=>tx.create(...values),
              update:(...values)=>tx.update(...values),
              set:()=>{throw Error('Interrupted settlement write');}
            }))
          };
          await assert.rejects(processQueuedRefund(interrupted,...args.slice(1)),/Interrupted settlement write/);
          assert.equal((await outcome.get()).exists,false);
          assert.equal((await receiptFor()).returnCase.refundStatus,undefined);
          assert.deepEqual(await processQueuedRefund(...args),refund);
          const recorded=await outcome.get();
          const recoveredStatement=await settlement.get();
          assert.equal(recorded.data().amount,1000);
          await processQueuedRefund(...args);
          assert.ok(recorded.updateTime.isEqual((await outcome.get()).updateTime));
          try{
            for(const patch of [{actor:other.uid},{amount:1},{requestKey:'different'},{refundStatus:'failed'},{at:0}]){
              await outcome.set({...recorded.data(),...patch});
              await assert.rejects(processQueuedRefund(...args),/Refund outcome/);
              assert.ok(recoveredStatement.updateTime.isEqual((await settlement.get()).updateTime));
            }
            await outcome.delete();
            await assert.rejects(processQueuedRefund(...args),/Refund outcome/);
          }finally{await outcome.set(recorded.data());}
          assert.ok(recoveredStatement.updateTime.isEqual((await settlement.get()).updateTime));
          const attempts=sim.report(actor,'connect').history.filter(e=>e.id===source&&e.status==='refund_requested');
          assert.equal(attempts.filter(e=>e.requestKey===refund.idempotencyKey).length,1);
          assert.equal(attempts.length,3);
          await assert.rejects(retryShopRefund(...args,3),/Retry unavailable/);
          const final=await receiptFor();
          assert.equal(final.returnCase.refundStatus,'confirmed');
          assert.equal(final.payment.refunded,1000);
          assert.equal(final.payment.history.length,1);
          assert.equal(final.returnCase.refundAttempt,3);
          assert.equal(final.returnCase.retryRequestedAt,undefined);
          assert.deepEqual(final.payment.history[0],{at:final.returnCase.refundAt,amountMinor:1000});
          assert.equal((await shop(rival,200,history)).history.some(o=>o.id===id),false);
          const returnsFor=async(who,business)=>(await request('manual-payments',who.token,200,
            {slug:business,action:'report',from:'',to:''})).settlements.returns;
          const activity=await returnsFor(owner,slug);
          assert.equal(activity.reconciled,1000);
          assert.equal(activity.restocked,1);
          assert.deepEqual((await returnsFor(other,second)).details,[]);
        }
        assert.equal(cleared.movements[0].revision,counted.movements[0].revision);
        {
          const before=await shop(owner,200);
          await shop(owner,200,{...publish,revision:before.revision});
          const placedOrder=await shop(buyer,200,{...dispatch,method:'collection',key:require('node:crypto').randomUUID()});
          const id=placedOrder.id,start=await shop(owner,200);
          const prep={action:'advanceOrder',id,stage:'preparing',revision:start.revision};
          await shop(other,403,prep);
          await shop(staff,403,prep);
          await shop(buyer,403,prep);
          await shop(owner,400,{...prep,readyAt:1});
          await shop(owner,409,{...prep,stage:'ready'});
          const preparing=await shop(owner,200,prep);
          await shop(owner,409,prep);
          const ready=await shop(owner,200,{...prep,revision:preparing.revision,stage:'ready'});
          await shop(owner,409,{...prep,revision:ready.revision});
          assert.deepEqual(ready.reserved,start.reserved);
          assert.deepEqual(ready.products,start.products);
          assert.deepEqual(ready.report,start.report);
          assert.deepEqual(ready.movements,start.movements);
          const row=ready.pending.find(p=>p.id===id);
          assert.ok(row.preparingAt>0&&row.readyAt>=row.preparingAt);
          const receipt=(await shop(buyer,200,history)).history.find(p=>p.id===id);
          assert.equal(receipt.readyAt,row.readyAt);
          assert.equal(receipt.status,'pending');
          assert.equal(receipt.actor,undefined);
          assert.equal((await shop(rival,200,history)).history.some(p=>p.id===id),false);
          const closed=await shop(owner,200,{...cancel,id,revision:ready.revision});
          assert.deepEqual(closed.products,before.products);
          const past=closed.recentOrders.find(p=>p.id===id);
          assert.equal(past.status,'cancelled');
          assert.equal(past.readyAt,row.readyAt);
          assert.ok(past.resolvedAt>=row.readyAt);
          assert.deepEqual((await shop(owner,200)).recentOrders,closed.recentOrders);
          assert.equal(past.customer,undefined);
          assert.equal((await shop(buyer,200,history)).analytics,undefined);
          assert.equal((await shop(buyer,200,history)).comparison,undefined);
          assert.equal((await shop(buyer,200,history)).recentOrders,undefined);
          assert.equal((await shop(other,200,{slug:second})).recentOrders,undefined);
          await shop(owner,409,{...prep,revision:closed.revision});
          await shop(owner,200,{...publish,listed:false,revision:closed.revision});
        }
        assert.equal((await shop(other,200,{slug:second})).movements,undefined);
      }
      {
        const send=(data,status=200,actor=owner)=>request('smart-import',actor.token,status,{slug,...data});
        const rows=Array.from({length:400},(_,i)=>({name:'Practice Person',email:'batch'+i+'@example.test',
          phone:'07700900'+String(i).padStart(3,'0'),preferredName:'Pat',notes:'Practice notes',
          date:'',start:'',staff:'',service:''}));
        const preview={action:'preview',version:2,rows};
        const recover={...preview,action:'recover'};
        await send({...preview,rows:[...rows,rows[0]]},400);
        await send({...preview,rows:rows.slice(0,151).map(r=>({...r,date}))},400);
        await send({...preview,rows:[{...rows[0],notes:'x'.repeat(301)}]},400);
        for(const patch of [{phone:'07712345678'},{notes:'=FORMULA()'},{preferredName:'123'}])
          assert.equal((await send({...preview,rows:[{...rows[0],...patch}]})).issues.length,1);
        // A pre-existing collision must not make either contact an exact match
        // just because its document happened to be read last.
        {
          const phone='07700900998';
          const pair=['alpha','beta'].map(key=>({...rows[0],email:key+'@example.test',phone}));
          const refs=pair.map(p=>ref.collection('importContacts').doc(
            require('node:crypto').createHash('sha256').update(slug+':contact:'+p.email).digest('hex')));
          const staged={...preview,skipExact:true,stage:3,rows:[pair[0],rows[2]]};
          const fixture=p=>({synthetic:true,name:p.name,email:p.email,phone,preferredName:p.preferredName,notes:p.notes});
          await refs[0].create(fixture(pair[0]));
          try{
            const initial=await send(staged);
            assert.deepEqual(initial.skipped,[2]);
            await refs[1].create(fixture(pair[1]));
            try{
              for(const person of pair){
                const result=await send({...staged,rows:[{...person,phone:'+44 7700 900998'},rows[2]]});
                assert.deepEqual(result.issues,[{row:2,issue:'Telephone matches a different contact'}]);
                assert.deepEqual(result.skipped,[]);
                assert.equal(result.token,undefined);
              }
              await send({...staged,action:'approve',token:initial.token},409);
              const separate=await send({...staged,slug:second},200,other);
              assert.equal(separate.customers,2);
              assert.deepEqual(separate.issues,[]);
              for(const [i,doc] of refs.entries())assert.deepEqual((await doc.get()).data(),fixture(pair[i]));
            }finally{await refs[1].delete();}
            assert.deepEqual((await send(staged)).skipped,[2]);
          }finally{await refs[0].delete();}
        }
        const duplicate={...rows[1],phone:'+44 7700 900000'};
        assert.equal((await send({...preview,rows:[rows[0],duplicate]})).issues.length,1);
        const ready=await send(preview);
        assert.equal(ready.customers,400);
        await send(recover,403,staff);
        await send({...recover,slug:second},409,other);
        await send({...recover,rows:rows.slice(1)},409);
        const restored=await send(recover);
        assert.equal(restored.token,ready.token);
        assert.equal(restored.recovered,true);
        const approval={...preview,action:'approve',token:restored.token};
        const otherContactTab=await send(preview);
        assert.notEqual(otherContactTab.token,restored.token);
        assert.equal((await send(recover)).token,otherContactTab.token);
        const savedContacts=await send(approval);
        const finished=await send(recover);
        assert.deepEqual(finished,{...savedContacts,recovered:true});
        assert.equal(finished.approved,true);
        assert.equal(finished.token,undefined);
        assert.equal((await send(approval)).customers,400);
        const contacts=(await send({action:'contacts'})).contacts.filter(c=>c.email.startsWith('batch'));
        assert.equal(contacts.length,400);
        assert.equal(contacts[0].preferredName,'Pat');
        assert.equal(contacts[0].notes,'Practice notes');
        assert.ok(contacts.every(c=>c.phone.startsWith('07700900')));
        {
          const fresh={...rows[0],email:'cross@example.test',phone:'07700900999'};
          const mixed={...preview,skipExact:true,stage:1,rows:[rows[0],fresh]};
          await send({...mixed,stage:4},400);
          await send({...mixed,rows:rows.slice(0,251)},400);
          await send({...mixed,rows:[{...fresh,staff:'Staff'}]},400);
          const first=await send(mixed);
          assert.deepEqual(first.skipped,[2]);
          assert.equal(first.customers,1);
          await send({...mixed,action:'recover',stage:0},409);
          await send({...mixed,action:'approve',token:first.token,stage:0},409);
          const secondPreview=await send({...mixed,stage:2});
          assert.equal((await send({...mixed,action:'recover'})).token,first.token);
          await send({...mixed,action:'approve',token:first.token});
          await send({...mixed,action:'approve',stage:2,token:secondPreview.token},409);
          const unchanged=await send({...mixed,stage:2});
          assert.deepEqual(unchanged.skipped,[2,3]);
          assert.equal(unchanged.token,undefined);
          assert.equal((await send({...mixed,action:'recover'})).approved,true);
          assert.equal((await send({...mixed,rows:[{...fresh,notes:'Different'}]})).issues.length,1);
          await send({action:'undo',token:first.token});
          await send({...mixed,action:'recover'},409);
          assert.equal((await send({action:'contacts'})).contacts.some(c=>c.email===fresh.email),false);
          assert.deepEqual((await send({...mixed,rows:[rows[0]]})).skipped,[2]);
        }
        const next={...preview,rows:rows.slice(0,250).map((r,i)=>({...r,email:'stage'+i+'@example.test',phone:'07700900'+(400+i)}))};
        const stage=await send(next);
        await send({...next,action:'approve',token:stage.token});
        assert.equal((await send({action:'contacts'})).contacts.filter(c=>/^(batch|stage)\d+@/.test(c.email)).length,650);
        assert.equal((await send({...next,rows:[{...next.rows[0],email:'another@example.test'}]})).issues.length,1);
        await send({...preview,rows:rows.map((r,i)=>({name:r.name,email:'overflow'+i+'@example.test',date:'',start:'',staff:'',service:''}))},409);
        await send({action:'undo',token:stage.token});
        assert.equal((await send(recover)).approved,true);
        const changed={...rows[0],notes:'Changed',date,start:'16:00',staff:'Test professional',service:'Haircut'};
        assert.equal((await send({...preview,rows:[changed]})).issues.length,1);
        await send({action:'undo',token:ready.token});
        await send(recover,409);
        assert.equal((await send({action:'contacts'})).contacts.filter(c=>c.email.startsWith('batch')).length,0);
        const expired=await send({...preview,rows:[rows[0]]});
        await ref.collection('practiceImports').doc(expired.token).update({expiresAt:0});
        await send({...recover,rows:[rows[0]]},409);
      }
    }
    const customer = await createIdentity('customer');
    const employee = await createIdentity('employee', slug);
    const foreign = await createIdentity('foreign-employee', 'demo-boustio');
    assert.equal(new Set([customer.uid, employee.uid, foreign.uid]).size, 3);

    const input = { slug, date, service: 'kb-service-001', staff: 'kb-staff-001', start: '09:00', key: 'employee-access-regression' };
    const booking = await request('synthetic-booking', customer.token, 201, input);
    const appointment = business.collection('appointments').doc(booking.id);
    const original = (await appointment.get()).data();
    assert.equal(original.owner, customer.uid);
    // Use a separate synthetic appointment so damaged counters never touch the original.
    {
      const damaged=business.collection('appointments').doc('synthetic-revision-check');
      const replayBooking=async expected=>{
        const result=await require('./transactions.cjs').book({...input,key:'revision-check'},customer.uid);
        assert.equal(result.status,expected);
        return result;
      };
      const lock=business.collection('bookingLocks').doc(input.staff+'_'+date);
      const before=await lock.get();
      const change=(action,revision)=>require('./transactions.cjs').manage({
        slug,id:damaged.id,action,revision,date,start:'11:00'
      },customer.uid);
      try{
        for(const revision of [null,false,'',-1,0.5,Number.MAX_SAFE_INTEGER]){
          await damaged.set({...original,revision});
          const saved=await damaged.get();
          // A read-only replay is valid at the last safe revision, even though a move is not.
          await replayBooking(revision===Number.MAX_SAFE_INTEGER?200:409);
          assert.ok(saved.updateTime.isEqual((await damaged.get()).updateTime));
          for(const action of ['reschedule','cancel']){
            assert.equal((await change(action,revision===Number.MAX_SAFE_INTEGER?revision:0)).status,409);
            assert.ok(saved.updateTime.isEqual((await damaged.get()).updateTime));
          }
        }
        assert.equal((await change('cancel',Number.MAX_SAFE_INTEGER+1)).status,400);
        const {revision:unused,...legacy}=original;
        const customerHistory='customer-history?slug='+slug;
        await damaged.set({...legacy,revision:null});
        await request(customerHistory,customer.token,503);
        await damaged.set({...legacy,status:'cancelled',revision:null});
        await replayBooking(409);
        await damaged.set(legacy);
        assert.equal((await replayBooking(200)).id,damaged.id);
        await damaged.set({...legacy,status:'cancelled'});
        const savedLegacy=await damaged.get();
        await replayBooking(410);
        const records=(await request(customerHistory,customer.token,200)).appointments;
        assert.equal(records.find(row=>row.id===damaged.id).revision,0);
        const permission=business.collection('memberships').doc(employee.uid);
        const cancelLegacy={slug,id:damaged.id,action:'cancel',revision:0};
        await request('business-manage',employee.token,403,cancelLegacy);
        await permission.create({uid:employee.uid,business:slug,synthetic:true,active:true,role:'EMPLOYEE',grants:['CANCEL']});
        try{
          const replay=await request('business-manage',employee.token,200,cancelLegacy);
          assert.deepEqual(replay,{synthetic:true,acceptingBookings:false,revision:0,alreadyCancelled:true,slug,id:damaged.id});
          await request('business-manage',employee.token,409,{...cancelLegacy,revision:1});
          assert.deepEqual(await change('cancel',0),{status:200,revision:0});
          assert.equal((await change('cancel',1)).status,409);
          assert.ok(savedLegacy.updateTime.isEqual((await damaged.get()).updateTime));
          await damaged.set({...legacy,status:'cancelled',revision:3});
          const cancelled=await damaged.get();
          for(const revision of [2,3,4]){
            const expected=revision>3?409:200;
            await request('business-manage',employee.token,expected,{...cancelLegacy,revision});
            assert.equal((await change('cancel',revision)).status,expected);
          }
          assert.ok(cancelled.updateTime.isEqual((await damaged.get()).updateTime));
        }finally{await permission.delete();}
        await damaged.set({...legacy,status:'cancelled',revision:Number.MAX_SAFE_INTEGER});
        assert.deepEqual(await change('cancel',0),{status:200,revision:Number.MAX_SAFE_INTEGER});
        assert.ok(before.updateTime.isEqual((await lock.get()).updateTime));
      }finally{await damaged.delete();}
    }

    const calendar = 'business-calendar?slug=' + slug + '&date=' + date;
    const history = 'customer-history?slug=' + slug;
    assert.deepEqual((await request(history, customer.token, 200)).appointments.map(row => row.id), [booking.id]);
    assert.deepEqual((await request(history, employee.token, 200)).appointments, []);
    const customerRows=(await request(history,customer.token,200)).appointments;
    assert.deepEqual(Object.keys(customerRows[0]).sort(),
      ['date','end','id','revision','service','serviceId','staff','staffId','start','status']);
    try{
      await business.update({'business.published':false});
      await request(history,customer.token,404);
    }finally{await business.update({'business.published':true});}
    assert.deepEqual((await request(history,customer.token,200)).appointments,customerRows);
    assert.deepEqual((await appointment.get()).data(),original);
    await request(calendar, customer.token, 403);
    await request(calendar, employee.token, 403);

    const membership = business.collection('memberships').doc(employee.uid);
    const grant = { uid: employee.uid, business: slug, synthetic: true, active: true, role: 'EMPLOYEE', grants: ['READ_CALENDAR'] };
    for (const invalid of [
      { ...grant, business: 'demo-boustio' },
      { ...grant, uid: foreign.uid },
      { ...grant, synthetic: false },
      { ...grant, active: false },
      { ...grant, grants: ['READ_CUSTOMERS'] }
    ]) {
      await membership.set(invalid);
      await request(calendar, employee.token, 403);
    }

    await membership.set(grant);
    const onDate=value=>'business-calendar?slug='+slug+'&date='+value;
    for(const bad of ['2031-02-29','2032-02-30','2032-04-31','2032-13-01','2032-00-00']){
      await request(onDate(bad),employee.token,400);
    }
    assert.equal((await request(onDate('2032-02-29'),employee.token,200)).date,'2032-02-29');
    const visible = await request(calendar, employee.token, 200);
    assert.deepEqual(Object.keys(visible.appointments[0]).sort(),
      ['date','end','id','revision','service','serviceId','staff','staffId','start','status']);
    assert.deepEqual(visible.appointments.map(row => row.id), [booking.id]);
    assert.equal(visible.appointments[0].start, '09:00');
    assert.equal(visible.appointments[0].revision, 0);
    // Exercise both read limits with the same isolated day. The employee's
    // own customer history starts empty, independently of staff visibility.
    {
      const busyDay=new Date(+day+7*86400000).toISOString().slice(0,10);
      const visits=business.collection('appointments');
      const fixture=()=>visits.doc('synthetic-'+visits.doc().id);
      const rows=Array.from({length:500},fixture);
      const extra=fixture();
      const visit={synthetic:true,date:busyDay,start:'09:00',end:'09:30',revision:1,
        status:'cancelled',staffId:'kb-staff-001',serviceId:'kb-service-001'};
      const seed=db.batch();
      rows.forEach((ref,i)=>seed.create(ref,{...visit,owner:i<100?employee.uid:'synthetic-other'}));
      const checkIds=async(path,refs)=>{
        const data=await request(path,employee.token,200);
        assert.deepEqual(data.appointments.map(row=>row.id).sort(),refs.map(ref=>ref.id).sort());
      };
      const full=async()=>{
        await checkIds(onDate(busyDay),rows);
        await checkIds(history,rows.slice(0,100));
      };
      await seed.commit();
      try{
        await full();
        const {book,manage}=require('./transactions.cjs');
        const newVisit={...input,date:busyDay,key:'day-capacity'};
        const move={slug,id:booking.id,action:'reschedule',date:busyDay,start:'09:00',revision:0};
        const targetLock=business.collection('bookingLocks').doc(input.staff+'_'+busyDay);
        const sourceLock=business.collection('bookingLocks').doc(input.staff+'_'+date);
        const before=(await sourceLock.get()).data();
        assert.equal((await book(newVisit,customer.uid)).status,409);
        assert.equal((await manage(move,customer.uid)).status,409);
        assert.equal((await visits.doc('synthetic-day-capacity').get()).exists,false);
        assert.deepEqual((await appointment.get()).data(),original);
        assert.deepEqual((await sourceLock.get()).data(),before);
        assert.equal((await targetLock.get()).exists,false);
        await full();
        await extra.create({...visit,owner:employee.uid});
        try{
          await request(onDate(busyDay),employee.token,503);
          await request(history,employee.token,503);
          assert.deepEqual((await request(calendar,employee.token,200)).appointments,visible.appointments);
          assert.deepEqual((await request(history,customer.token,200)).appointments,customerRows);
        }finally{await extra.delete();}
        await full();
        // A different date has space but the customer's history is full.
        const historyVisit={...input,date:new Date(+day+14*86400000).toISOString().slice(0,10),key:'history-bound'};
        assert.equal((await book(historyVisit,employee.uid)).status,409);
        assert.equal((await visits.doc('synthetic-history-bound').get()).exists,false);
        await full();
        await rows.pop().delete();
        const last=await book(newVisit,customer.uid);
        assert.equal(last.status,201);
        rows.push(visits.doc(last.id));
        assert.equal((await book(newVisit,customer.uid)).status,200);
        assert.equal((await manage({...move,id:last.id,start:'14:00'},customer.uid)).status,200);
        await full();
        await rows[0].delete();
        const hundredth=await book(historyVisit,employee.uid);
        assert.equal(hundredth.status,201);
        rows[0]=visits.doc(hundredth.id);
        assert.equal((await book(historyVisit,employee.uid)).status,200);
        await checkIds(history,rows.slice(0,100));
        console.log('Customer history and owner calendar enforce capacity before booking and allow retries');
        console.log('Full day rejects new rows and preserves replay and same-day moves');
      }finally{
        const cleanup=db.batch();
        for(const ref of rows)cleanup.delete(ref);
        await cleanup.commit();
      }
      await checkIds(onDate(busyDay),[]);
      await checkIds(history,[]);
      console.log('Calendar 500/501 and customer history 100/101 overflow, isolation and recovery verified');
    }
    await business.collection('memberships').doc(foreign.uid).set({ ...grant, uid: foreign.uid });
    await request(calendar, foreign.token, 403);

    const directory = 'business-customers?slug=' + slug;
    await request(directory, employee.token, 403);
    await membership.update({grants:['READ_CALENDAR','READ_CUSTOMERS']});
    assert.ok((await request(directory, employee.token, 200)).customers.some(row=>row.id===customer.uid));
    await request(directory, foreign.token, 403);
    await membership.update({grants:['READ_CALENDAR']});
    await request(directory, employee.token, 403);
    for (const action of ['cancel','reschedule']) {
      const body={slug,id:booking.id,action,revision:0,...(action==='reschedule'?{date,start:'11:00'}:{})};
      const response=await fetch('http://127.0.0.1:5000/api/business-manage',{
        method:'POST',headers:{Authorization:'Bearer '+employee.token,'Content-Type':'application/json','X-Boustio-Synthetic':'emulator-test'},body:JSON.stringify(body)
      });
      assert.equal(response.status,403);
      assert.deepEqual((await appointment.get()).data(),original);
    }
    await membership.update({active:false});
    // Reuse the previously authorised token across simultaneous requests.
    await Promise.all(Array.from({length:12},(_,i)=>request(i%2===0?calendar:directory,employee.token,403)));
    await request(history, customer.token, 200);
    assert.deepEqual((await appointment.get()).data(),original);
    await membership.update({active:true,grants:['READ_CUSTOMERS']});
    await request(calendar,employee.token,403);
    assert.ok((await request(directory,employee.token,200)).customers.some(row=>row.id===customer.uid));
    await membership.update({active:false});
    await request(calendar, employee.token, 403);
    await request(directory, employee.token, 403);

    await membership.delete();
    await request(calendar, employee.token, 403);
    await membership.set(grant);
    await request(calendar, employee.token, 200);

    // Firebase compares revocation timestamps with the token's whole-second auth_time.
    const delay = (employee.authTime + 2) * 1000 - Date.now();
    if (delay > 0) await new Promise(resolve => setTimeout(resolve, delay));
    await auth.revokeRefreshTokens(employee.uid);
    await assert.rejects(() => auth.verifyIdToken(employee.token, true), { code: 'auth/id-token-revoked' });
    await request(calendar, employee.token, 401);
    await request(history, customer.token, 200);
    assert.deepEqual((await appointment.get()).data(), original);
    const reader=await createIdentity('directory-scale',slug);
    await business.collection('memberships').doc(reader.uid).set({...grant,uid:reader.uid,grants:['READ_CUSTOMERS']});
    const expected=new Set([customer.uid]);
    const batch=db.batch();
    for(let i=0;i<105;i++){
      const id='directory-scale-'+i;
      await auth.createUser({uid:id,email:id+'@example.test',disabled:i===0});
      if(i!==0)expected.add(id);
      batch.set(business.collection('appointments').doc(id),{synthetic:true,owner:id});
    }
    batch.set(business.collection('appointments').doc('directory-duplicate'),{synthetic:true,owner:'directory-scale-1'});
    batch.set(business.collection('appointments').doc('directory-missing'),{synthetic:true,owner:'directory-missing-user'});
    await batch.commit();
    const started=Date.now();
    const scaled=await request(directory,reader.token,200);
    assert.equal(scaled.customers.length,expected.size);
    assert.deepEqual(new Set(scaled.customers.map(row=>row.id)),expected);
    assert.ok(scaled.customers.every(row=>Object.keys(row).sort().join(',')==='id,label'));
    console.log('DIRECTORY_BATCH_VERIFIED '+scaled.customers.length+' customers '+(Date.now()-started)+'ms');
    // More than 500 appointment documents, including repeat customers.
    const extra=db.batch();
    for(let i=0;i<450;i++)extra.set(business.collection('appointments').doc('directory-repeat-'+i),{synthetic:true,owner:'directory-scale-'+(i%105)});
    await extra.commit();
    await request(directory,reader.token,503);
    const paged=directory+'&pageSize=17';
    // The disabled directory-scale-0 and missing auth user sort before visible scale customers.
    const firstVisible=await request(directory+'&pageSize=1&after=directory-missing',reader.token,200);
    assert.equal(firstVisible.customers.length,1);
    assert.equal(firstVisible.nextCursor,firstVisible.customers[0].id);
    assert.ok(expected.has(firstVisible.nextCursor));
    const seen=[];let cursor=null;let pages=0;
    do{
      const page=await request(paged+(cursor?'&after='+encodeURIComponent(cursor):''),reader.token,200);
      assert.ok(page.customers.length<=17);
      seen.push(...page.customers.map(row=>row.id));
      assert.ok(page.nextCursor===null||page.nextCursor!==cursor);
      cursor=page.nextCursor;
      assert.ok(++pages<20);
    }while(cursor!==null);
    assert.equal(seen.length,expected.size);
    assert.deepEqual(new Set(seen),expected);
    await request(directory+'&pageSize=101',reader.token,400);
    await request(directory+'&after=abc',reader.token,400);
    await request(paged,foreign.token,403);
    await business.collection('memberships').doc(reader.uid).update({active:false});
    await request(paged+'&after=directory-scale-1',reader.token,403);
    console.log('DIRECTORY_PAGINATION_VERIFIED '+seen.length+' customers '+pages+' pages');
    await request(directory,foreign.token,403);
    await business.collection('memberships').doc(reader.uid).update({active:true});
    const collection=business.collection('appointments');
    const initial=(await collection.count().get()).data().count;
    assert.ok(initial<5000);
    for(let offset=0;offset<5000-initial;offset+=400){
      const writes=db.batch();
      for(let i=offset;i<Math.min(offset+400,5000-initial);i++){
        writes.set(collection.doc('directory-capacity-'+i),{synthetic:true,owner:'directory-scale-'+(i%105)});
      }
      await writes.commit();
    }
    assert.equal((await collection.count().get()).data().count,5000);
    const all=[];let next=null;let count=0;
    const scaleStart=Date.now();
    do{
      const page=await request(directory+'&pageSize=100'+(next?'&after='+encodeURIComponent(next):''),reader.token,200);
      all.push(...page.customers.map(row=>row.id));
      next=page.nextCursor;
      assert.ok(++count<10);
    }while(next!==null);
    assert.equal(all.length,expected.size);
    assert.deepEqual(new Set(all),expected);
    assert.deepEqual((await appointment.get()).data(),original);
    console.log('DIRECTORY_5000_VERIFIED '+all.length+' customers '+count+' pages '+(Date.now()-scaleStart)+'ms');
    const overflow=collection.doc('directory-overflow');
    await overflow.set({synthetic:true,owner:customer.uid});
    await request(directory+'&pageSize=100',reader.token,503);
    await overflow.delete();
    await request(directory+'&pageSize=100',reader.token,200);
    // Replace repeat appointment fixtures with distinct synthetic customer identities.
    for(let offset=0;offset<895;offset+=25){
      const writes=db.batch();
      await Promise.all(Array.from({length:Math.min(25,895-offset)},async(_,j)=>{
        const i=offset+j,id='directory-unique-'+i;
        await auth.createUser({uid:id,email:id+'@example.test',displayName:'Synthetic customer '+i});
        expected.add(id);
        writes.set(collection.doc('directory-capacity-'+i),{synthetic:true,owner:id,
          notes:'Sentinel8472 appointment fixture',contact:'sentinel8472@example.test',label:'Never a directory label'});
      }));
      await writes.commit();
    }
    assert.equal(expected.size,1000);
    assert.equal((await collection.count().get()).data().count,5000);
    const unique=[];let uniqueCursor=null;let uniquePages=0;
    const uniqueStart=Date.now();
    do{
      const page=await request(directory+'&pageSize=100'+(uniqueCursor?'&after='+encodeURIComponent(uniqueCursor):''),reader.token,200);
      assert.ok(page.customers.length<=100);
      for(const row of page.customers){
        assert.deepEqual(Object.keys(row).sort(),['id','label']);
        assert.notEqual(row.label,'Never a directory label');
      }
      unique.push(...page.customers.map(row=>row.id));
      assert.ok(page.nextCursor===null||page.nextCursor!==uniqueCursor);
      assert.equal(page.nextCursor,unique.length<expected.size?page.customers.at(-1).id:null);
      uniqueCursor=page.nextCursor;
      assert.ok(++uniquePages<15);
    }while(uniqueCursor!==null);
    assert.equal(unique.length,1000);
    assert.deepEqual(new Set(unique),expected);
    assert.deepEqual((await appointment.get()).data(),original);
    console.log('DIRECTORY_1000_UNIQUE_VERIFIED '+unique.length+' customers '+uniquePages+' pages '+(Date.now()-uniqueStart)+'ms');
    const exact=id=>directory+'&customerId='+encodeURIComponent(id);
    const lookupStart=Date.now();
    const found=await request(exact('directory-unique-894'),reader.token,200);
    assert.deepEqual(found.customers,[{id:'directory-unique-894',label:'Synthetic customer 894'}]);
    console.log('DIRECTORY_EXACT_LOOKUP_VERIFIED '+(Date.now()-lookupStart)+'ms');
    for(const id of ['directory-scale-0','directory-missing-user',foreign.uid,'nonexistent-customer']){
      assert.deepEqual((await request(exact(id),reader.token,200)).customers,[]);
    }
    await request(exact(customer.uid),foreign.token,403);
    await request(exact(customer.uid)+'&pageSize=10',reader.token,400);
    await request(exact('a/b'),reader.token,400);
    for(const invalid of ['   ','a\nb','a\u0085b']){
      await request(exact(invalid),reader.token,400);
      await request(paged+'&after='+encodeURIComponent(invalid),reader.token,400);
    }
    await request(paged+'&search='+encodeURIComponent('ab\ncd'),reader.token,400);
    assert.deepEqual((await request(exact('client +&?=£💇'),reader.token,200)).customers,[]);
    await request(exact(customer.uid)+'&customerId=other',reader.token,400);
    const searchPath=directory+'&pageSize=3&search='+encodeURIComponent('  SYNTHETIC CUSTOMER 89 ');
    const searchStart=Date.now();
    const matches=[];let searchCursor=null;let searchPages=0;
    do{
      const page=await request(searchPath+(searchCursor?'&after='+encodeURIComponent(searchCursor):''),reader.token,200);
      assert.ok(page.customers.length<=3);
      matches.push(...page.customers.map(row=>row.id));
      searchCursor=page.nextCursor;
      assert.ok(++searchPages<10);
    }while(searchCursor!==null);
    assert.deepEqual(new Set(matches),new Set([89,890,891,892,893,894].map(i=>'directory-unique-'+i)));
    assert.equal(matches.length,6);
    assert.deepEqual((await request(directory+'&pageSize=10&search=nonexistent-label',reader.token,200)).customers,[]);
    await request(directory+'&search=synthetic',reader.token,400);
    await request(directory+'&pageSize=10&search=a',reader.token,400);
    for(const term of ['e\u0301','\uFB03'.repeat(27)]){
      await request(paged+'&search='+encodeURIComponent(term),reader.token,400);
    }
    const fullWidth=await request(paged+'&search='+encodeURIComponent('Ｓｙｎｔｈｅｔｉｃ customer 894'),reader.token,200);
    assert.deepEqual(fullWidth.customers,found.customers);
    await request(directory+'&pageSize=10&search=abc&search=def',reader.token,400);
    await request(searchPath,foreign.token,403);
    const privateSearch=await request(directory+'&pageSize=100&search=sentinel8472',reader.token,200);
    assert.deepEqual(privateSearch.customers,[]);
    assert.equal(privateSearch.nextCursor,null);
    console.log('DIRECTORY_NAME_SEARCH_VERIFIED '+matches.length+' matches '+searchPages+' pages '+(Date.now()-searchStart)+'ms');
    await business.collection('memberships').doc(reader.uid).update({active:false});
    await request(searchPath,reader.token,403);
    await request(exact(customer.uid),reader.token,403);
    assert.deepEqual((await appointment.get()).data(),original);
  } finally {
    await db.terminate();
    await deleteApp(app);
  }
});

test('booking work queues independently per business and releases after errors', async () => {
  const {forBusiness} = require('./business-queue.cjs');
  const events = [];
  let unblock;
  const pause = new Promise(resolve => { unblock = resolve; });
  const first = forBusiness('kody-blends', async () => {
    events.push('started');
    await pause;
    throw new Error('failed transaction');
  });
  const rejected = assert.rejects(first, /failed transaction/);
  const second = forBusiness('kody-blends', () => events.push('second'));
  const third = forBusiness('kody-blends', () => events.push('third'));
  await forBusiness('demo-boustio', () => events.push('independent'));
  assert.deepEqual(events, ['started', 'independent']);
  unblock();
  await Promise.all([rejected, second, third]);
  assert.deepEqual(events, ['started', 'independent', 'second', 'third']);
});

const {confirmConflict}=require('./confirm-conflict.cjs');
test('only confirmed conflicts replace an ambiguous transaction failure',async()=>{
  const error=new Error('unconfirmed');
  let writes=0;
  const db={runTransaction:async(fn,options)=>{
    assert.equal(options.readOnly,true);
    return fn({get:async key=>key,set:()=>writes++});
  }};
  assert.deepEqual(await confirmConflict(db,async(tx,checking)=>{
    assert.equal(checking,true);
    return {status:await tx.get(409)};
  },error),{status:409});
  for(const status of [200,201,403,404,503])
    await assert.rejects(confirmConflict(db,async()=>({status}),error),e=>e===error);
  await assert.rejects(confirmConflict(db,tx=>tx.set('x'),error),e=>e===error);
  assert.equal(writes,0);
});

test('Expense comparisons use civil years and include leap day in the short final interval',()=>{
  const {date,validRange,report}=require('./financial-report.cjs');
  assert.equal(date('0000-01-01'),false);
  assert.equal(validRange('','0000-12-31'),false);
  assert.equal(validRange('0001-01-01','9999-12-31'),true);
  assert.equal(date('2023-02-29'),false);
  const costs=['2024-02-20','2024-02-29','2024-03-01','2024-03-09','2024-03-10']
    .map((day,i)=>({day,category:'Rent',amount:(i+1)*100,input:0,voided:false}));
  const r=report([],[],'2024-03-01','2024-03-09',costs);
  assert.equal(r.summary.expenses,700);
  assert.equal(r.comparison.from,'2024-02-21');
  assert.equal(r.comparison.to,'2024-02-29');
  const trend=r.comparison.expenseTrend;
  assert.equal(trend.length,5);
  assert.deepEqual(trend.map(x=>[x.amount,x.prior]),[[300,0],[0,0],[0,0],[0,0],[400,200]]);
  assert.equal(trend[4].priorFrom,'2024-02-29');
  assert.equal(trend[4].priorTo,'2024-02-29');
});

test('London dates, voids, negative margins and receipts outside the fulfilment range',()=>{
  const {report}=require('./financial-report.cjs');
  const at=Date.parse('2026-07-01T23:30:00Z');
  const order={status:'fulfilled',resolvedAt:at,source:'id',total:150,
    lines:[{id:'x',name:'Test',price:150,quantity:1}],costs:{p_x:180}};
  const entries=[{active:true,source:'id',kind:'shop',at:at+86400000,amount:150,method:'cash'},
    {active:false,source:'old',kind:'appointment',at,amount:50,method:'cash'}];
  const r=report([order],entries,'2026-07-02','2026-07-02');
  assert.equal(r.sales,150);
  assert.equal(r.matched,150);
  assert.equal(r.receipts,0);
  assert.equal(r.profit,-30);
  assert.equal(report([order],entries,'2026-07-03','2026-07-03').receipts,150);
});

test('Expense categories compare equal periods without voids or duplicate profit deductions',()=>{
  const {report}=require('./financial-report.cjs');
  const costs=[
    {day:'2026-11-30',category:'Rent',amount:900,input:0},
    {day:'2026-11-30',category:'Marketing',amount:500,input:0},
    {day:'2026-12-01',category:'Rent',amount:700,input:0},
    {day:'2026-12-01',category:'Rent',amount:300,input:0},
    {day:'2026-12-01',category:'Fees',amount:500,input:0},
    {day:'2026-12-01',category:'Fees',amount:999,input:0,voided:true}];
  const read=(from,to)=>report([],[],from,to,costs,'none');
  const r=read('2026-12-01','2026-12-01');
  assert.deepEqual(r.expenseCategories,[
    {category:'Rent',amount:1000,count:2,share:66.7,prior:900,change:100},
    {category:'Fees',amount:500,count:1,share:33.3,prior:0,change:500},
    {category:'Marketing',amount:0,count:0,share:0,prior:500,change:-500}]);
  assert.equal(r.summary.net,-1500);
  assert.equal(read('','').expenseCategories[0].change,null);
  assert.equal(read('2026-12-02','2026-12-02').expenseCategories[0].share,null);
});

test('Financial reports and manual entries recheck subscription expiry after ledger reads',async t=>{
  assert.equal(process.env.GCLOUD_PROJECT,'demo-boustio-backend');
  assert.equal(process.env.FIRESTORE_EMULATOR_HOST,'127.0.0.1:8080');
  const previous=process.env.FUNCTIONS_EMULATOR;
  process.env.FUNCTIONS_EMULATOR='true';
  t.after(()=>{if(previous===undefined)delete process.env.FUNCTIONS_EMULATOR;else process.env.FUNCTIONS_EMULATOR=previous;});
  const {manual}=require('./manual-payments.cjs');
  const {startTrial}=require('../commercial/subscription-lifecycle.cjs');
  const {createHash}=require('node:crypto');
  const actor=uid=>({uid,firebase:{sign_in_provider:'password'}});
  const owner=actor('ledger-owner');
  const slug='test-'+createHash('sha256').update(owner.uid).digest('hex').slice(0,32);
  const trial=startTrial(null,slug,Date.now());
  let now=trial.endsAt-1,expireAt;
  t.mock.method(Date,'now',()=>now);
  const source=createHash('sha256').update(slug+':order:sale').digest('hex');
  const key=require('node:crypto').randomUUID();
  const range={from:'2026-12-01',to:'2026-12-01'};
  const expense={key,day:range.from,amount:1200,input:200,category:'Rent'};
  const profile={syntheticOwner:owner.uid,business:{slug,acceptingBookings:false},staff:[],services:[]};
  const ref=id=>({id,doc:ref,collection:ref,limit:()=>id});
  let writes,action,checkoutSource=source;
  function step(name){if(name===expireAt)now=trial.endsAt;}
  const write=()=>{writes++;};
  const db={collection:ref,runTransaction:fn=>fn({
    getAll(...refs){
      if(refs[0].id===slug)return [{data:()=>profile},{data:()=>trial}];
      step('settlements');
      return refs.map(({id})=>({id,data:()=>undefined}));
    },
    get(r){
      step(r.id??r);
      if(r.id==='staff')return {data:()=>({uid:'staff',business:slug,synthetic:true,active:true,role:'EMPLOYEE',grants:['PAYMENTS_READ']})};
      if(r.id===key)return {data:()=>action==='voidExpense'?
        {...expense,createdAt:trial.startedAt,actor:owner.uid,voided:false}:undefined};
      if(r.id==='deposit')return {exists:false,data:()=>undefined};
      const docs=[];
      if(r==='practiceOrders')docs.push({id:'sale',createTime:{toMillis:()=>trial.startedAt},
        data:()=>({checkoutSource,status:'fulfilled',total:1200,resolvedAt:trial.startedAt+1,lines:[]})});
      if(r==='manualReceipts'&&action==='void')docs.push({id:source,data:()=>({
        source,version:1,active:true,method:'cash',kind:'shop',at:trial.startedAt,amount:1200})});
      return {docs,size:docs.length};
    },
    create:write,set:write,update:write
  })};
  const staff={...actor('staff'),previewBusiness:slug};
  expireAt='staff';
  assert.deepEqual(await manual(db,staff,{slug,action:'read'}),{status:403});
  now=trial.endsAt-1;expireAt=null;
  assert.equal((await manual(db,staff,{slug,action:'read'})).status,200);
  for(const [body,stages,expectedWrites] of [
    [{action:'read'},['manualReceipts'],0],
    [{action:'record',source,version:0,amount:1200,method:'cash'},['practiceOrders'],2],
    [{action:'void',source,version:1,reason:'duplicate'},['manualReceipts'],2],
    [{action:'expense',...expense},[key,'practiceExpenses'],1],
    [{action:'voidExpense',key,reason:'incorrect'},[key],1],
    [{action:'expenseSummary',...range},['practiceExpenses'],0],
    [{action:'reconciliationSummary',...range},['practiceOrders','settlements'],0],
    [{action:'report',...range},['manualReceipts','settlements','practiceExpenses'],0],
    [{action:'depositPolicy'},['deposit'],0],
    [{action:'setDeposit',version:0,percent:20},['deposit'],2]
  ]){
    action=body.action;
    const run=()=>manual(db,owner,{slug,...body});
    for(const stage of stages){
      writes=0;now=trial.endsAt-1;expireAt=stage;
      assert.deepEqual(await run(),{status:403},action+' at '+stage);
      assert.equal(writes,0);
    }
    writes=0;now=trial.endsAt-1;expireAt=null;
    assert.equal((await run()).status,200,action);
    assert.equal(writes,expectedWrites,action);
    if(['record','report','reconciliationSummary'].includes(action)){
      checkoutSource='0'.repeat(64);
      writes=0;
      assert.deepEqual(await run(),{status:action==='record'?409:503});
      assert.equal(writes,0);
      checkoutSource=source;
    }
  }
});

test('Shop settlement checks the original checkout before consulting the simulator',async()=>{
  const {reviewOrder}=require('./shop-reconciliation.cjs');
  const {startTrial}=require('../commercial/subscription-lifecycle.cjs');
  const hash=value=>require('node:crypto').createHash('sha256').update(value).digest('hex');
  const uid='scope-owner',slug='test-'+hash(uid).slice(0,32),id='a'.repeat(64);
  const source=hash(slug+':order:'+id);
  const profile={syntheticOwner:uid,business:{slug,acceptingBookings:false}};
  const trial=startTrial(null,slug,Date.now()-1000);
  const resolvedAt=trial.startedAt+500;
  const order={resolvedAt,status:'fulfilled',total:1200,lines:[],checkoutSource:hash(slug+':order:'+'b'.repeat(64))};
  const auth={verifyIdToken:async()=>({uid,firebase:{sign_in_provider:'password'}})};
  const ref=id=>({id,doc:ref,collection:ref});
  let calls=0,writes=0;
  const db={collection:ref,runTransaction:fn=>fn({
    getAll:()=>[{data:()=>profile},{data:()=>trial},{id,exists:true,data:()=>order,createTime:{toMillis:()=>1}}],
    get:()=>({data:()=>undefined}),set:()=>{writes++}
  })};
  const simulation={reconcileShop(){calls++;return {source}}};
  const check=()=>reviewOrder(db,auth,simulation,'fixture',slug,id,{saveSnapshot:true});
  await assert.rejects(check,/Unavailable/);
  assert.equal(calls,0);
  assert.equal(writes,0);
  order.checkoutSource=source;
  await check();
  delete order.checkoutSource;
  await check();
  assert.equal(calls,2);
  assert.equal(writes,2);
});

test('Shop settlement checks expiry and clock rollback after the final statement read',async t=>{
  const {reviewOrder}=require('./shop-reconciliation.cjs');
  const {startTrial}=require('../commercial/subscription-lifecycle.cjs');
  const hash=value=>require('node:crypto').createHash('sha256').update(value).digest('hex');
  const uid='time-owner',slug='test-'+hash(uid).slice(0,32),id='c'.repeat(64);
  const source=hash(slug+':order:'+id);
  const profile={syntheticOwner:uid,business:{slug,acceptingBookings:false}};
  const trial=startTrial(null,slug,Date.now()-1000);
  const resolvedAt=trial.startedAt+500;
  const order={status:'fulfilled',resolvedAt,total:1200,lines:[],checkoutSource:source};
  const auth={verifyIdToken:async()=>({uid,firebase:{sign_in_provider:'password'}})};
  const ref=id=>({id,doc:ref,collection:ref});
  let now,afterRead,statement,writes=0;
  t.mock.method(Date,'now',()=>now);
  const db={collection:ref,runTransaction:fn=>fn({
    getAll:()=>[{data:()=>profile},{data:()=>trial},{id,exists:true,data:()=>order,createTime:{toMillis:()=>1}}],
    get(){now=afterRead;return {data:()=>statement};},
    set(ref,value){writes++;statement=value;}
  })};
  const simulation={reconcileShop:()=>({source,review:'paid'})};
  const check=at=>{
    now=trial.endsAt-1;
    afterRead=at;
    return reviewOrder(db,auth,simulation,'fixture',slug,id,{saveSnapshot:true});
  };
  await assert.rejects(check(trial.endsAt),/Unavailable/);
  await assert.rejects(check(resolvedAt-1),/Settlement time/);
  assert.equal(writes,0);
  await check(resolvedAt);
  assert.equal(statement.checkedAt,resolvedAt);
  statement={...statement,checkedAt:resolvedAt+50};
  await assert.rejects(check(resolvedAt+49),/Settlement time/);
  assert.equal(statement.checkedAt,resolvedAt+50);
  await assert.rejects(check(trial.endsAt),/Unavailable/);
  await check(resolvedAt+50);
  assert.equal(writes,1);
});

test('Expense reports and recovery agree on damaged records without losing unknown input VAT',async t=>{
  assert.equal(process.env.GCLOUD_PROJECT,'demo-boustio-backend');
  assert.equal(process.env.FIRESTORE_EMULATOR_HOST,'127.0.0.1:8080');
  const previous=process.env.FUNCTIONS_EMULATOR;
  process.env.FUNCTIONS_EMULATOR='true';
  t.after(()=>{if(previous===undefined)delete process.env.FUNCTIONS_EMULATOR;else process.env.FUNCTIONS_EMULATOR=previous;});
  const {manual}=require('./manual-payments.cjs');
  const {startTrial}=require('../commercial/subscription-lifecycle.cjs');
  const uid='expense-owner',slug='test-'+require('node:crypto').createHash('sha256').update(uid).digest('hex').slice(0,32);
  const actor={uid,firebase:{sign_in_provider:'password'}},key=require('node:crypto').randomUUID();
  const fields={day:'2026-12-02',category:'Rent',amount:1200,input:200};
  const original={...fields,actor:uid,createdAt:100,voided:false};
  let saved=original,writes=0;
  const additional=[];
  const doc={id:key,data:()=>structuredClone(saved)};
  const ref=id=>({id,doc:ref,collection:ref,limit:n=>({collectionId:id,n})});
  const db={collection:ref,runTransaction:fn=>fn({
    getAll:()=>[{data:()=>({syntheticOwner:uid,staff:[],services:[],business:{slug,acceptingBookings:false}})},
      {data:()=>startTrial(null,slug,Date.now()-1000)}],
    get:r=>{
      if(r.id===key)return doc;
      if(r.id)return {data:()=>undefined};
      const docs=r.collectionId==='practiceExpenses'?[doc,...additional].slice(0,r.n):[];
      return {size:docs.length,docs};
    },
    update:(_,patch)=>{writes++;saved={...saved,...patch};}
  })};
  const request=(action,body)=>manual(db,actor,{slug,action,...body});
  const range={from:fields.day,to:fields.day};
  const report=()=>request('report',{...range,vat:'20'});
  const summary=()=>request('expenseSummary',range);
  const record=()=>request('expense',{...fields,key});
  const cancel=()=>request('voidExpense',{key,reason:'incorrect'});
  for(const patch of [{amount:'1200'},{amount:-1},{day:'2026-02-30'},{category:'Unknown'},
      {actor:'other'},{createdAt:0},{voided:'false'},{reason:'duplicate'},{voidedBy:uid},{voidedAt:101},
      {voided:true,reason:'incorrect',voidedAt:101,voidedBy:'other'},
      {voided:true,reason:'incorrect',voidedAt:99,voidedBy:uid}]){
    saved={...original,...patch};
    assert.equal((await report()).status,503);
    assert.equal((await summary()).status,503);
    assert.equal((await record()).status,409);
    assert.equal((await cancel()).status,409);
    assert.equal(writes,0);
    assert.deepEqual(saved,{...original,...patch});
  }
  for(const input of [null,1500,undefined,-1,1.5,"200",{note:"synthetic-private"}]){
    saved={...original,input};
    const full=await report();
    assert.equal(full.body.summary.expenses,1200);
    assert.equal(full.body.summary.input,null);
    assert.equal(full.body.overheads[0].input,null);
    assert.deepEqual(saved.input,input);
    assert.equal((await summary()).body.amount,1200);
  }
  saved={...original,createdAt:Date.now()+60000};
  assert.equal((await cancel()).status,409);
  assert.equal(writes,0);
  saved=original;
  assert.equal((await record()).status,200);
  assert.equal((await report()).body.summary.input,200);
  assert.equal((await cancel()).status,200);
  assert.equal((await cancel()).status,200);
  assert.equal(writes,1);
  assert.equal((await summary()).body.amount,0);
  assert.equal((await report()).body.summary.expenses,0);

  // One corrected entry and 499 active expenses fill the ledger.
  for(let i=0;i<499;i++)additional.push({id:require('node:crypto').randomUUID(),
    data:()=>({...original,day:i<250?fields.day:'2026-12-01'})});
  const atLimit=await report(),mobile=await summary();
  assert.equal(atLimit.body.summary.expenses,250*1200);
  assert.equal(atLimit.body.summary.input,250*200);
  assert.equal(atLimit.body.overheads.length,250);
  assert.equal(mobile.body.amount,250*1200);
  assert.equal(mobile.body.prior,249*1200);
  assert.deepEqual(mobile.body.categories,atLimit.body.expenseCategories);
  const extra={...fields,key:require('node:crypto').randomUUID()};
  assert.equal((await request('expense',extra)).status,409);
  assert.equal((await cancel()).status,200);
  assert.equal(writes,1);
  additional.push({id:extra.key,data:()=>original});
  assert.equal((await report()).status,503);
  assert.equal((await summary()).status,503);
});

test('manual receipt capacity preserves corrections and rejects damaged versions',async t=>{
  // Exercise the actual transaction callback with private synthetic snapshots only.
  assert.equal(process.env.GCLOUD_PROJECT,'demo-boustio-backend');
  assert.equal(process.env.FIRESTORE_EMULATOR_HOST,'127.0.0.1:8080');
  const previous=process.env.FUNCTIONS_EMULATOR;
  process.env.FUNCTIONS_EMULATOR='true';
  t.after(()=>{if(previous===undefined)delete process.env.FUNCTIONS_EMULATOR;else process.env.FUNCTIONS_EMULATOR=previous;});
  const {manual}=require('./manual-payments.cjs');
  const {startTrial}=require('../commercial/subscription-lifecycle.cjs');
  const hash=s=>require('node:crypto').createHash('sha256').update(s).digest('hex');
  const uid='receipt-owner',slug='test-'+hash(uid).slice(0,32);
  const actor={uid,firebase:{sign_in_provider:'password'}};
  const source=hash(slug+':order:first'),other=hash(slug+':order:second');
  const receipts=new Map(Array.from({length:499},(_,i)=>{
    const source=hash('receipt-'+i);
    return [source,{source,version:2,active:false}];
  }));
  const orders=new Map(['first','second'].map(id=>[id,{status:'fulfilled',total:2500}]));
  const audit=[];
  const ref=id=>({id,doc:ref,collection:ref,limit:()=>id});
  const db={collection:ref,runTransaction:fn=>fn({
    getAll:()=>[{data:()=>({syntheticOwner:uid,business:{slug,acceptingBookings:false}})},
      {data:()=>startTrial(null,slug,Date.now()-1000)}],
    get:name=>{
      const rows={manualReceipts:receipts,practiceOrders:orders,appointments:new Map()}[name];
      return {size:rows.size,docs:[...rows].map(([id,row])=>({id,data:()=>row}))};
    },
    create:(ref,row)=>audit.push(row),set:(ref,row)=>receipts.set(ref.id,row)
  })};
  const record={slug,action:'record',source,version:0,method:'cash',amount:2500};
  const send=patch=>manual(db,actor,{...record,...patch});
  assert.equal((await send({})).status,200);
  assert.equal((await send({source:other})).status,409);
  assert.equal(receipts.size,500);
  const undo=version=>manual(db,actor,{slug,action:'void',source,version,reason:'wrong_method'});
  const original=receipts.get(source);
  for(const patch of [{reason:'duplicate'},{reason:null},{amount:'2500'},{amount:-1},{method:'later'},{kind:'other'},{at:0},
    {at:8640000000000001},{source:other},{active:'true'},{version:0}]){
    receipts.set(source,{...original,...patch});
    assert.deepEqual(await manual(db,actor,{slug,action:'read'}),{status:503});
    assert.deepEqual(await manual(db,actor,{slug,action:'report',from:'',to:''}),{status:503});
    assert.equal((await undo(1)).status,409);
  }
  receipts.set(source,original);
  assert.equal((await manual(db,actor,{slug,action:'read'})).body.total,2500);
  for(const version of [null,0,Number.MAX_SAFE_INTEGER]){
    receipts.set(source,{...original,version});
    assert.equal((await undo(version??0)).status,409);
  }
  for(const patch of [{source:other},{active:'yes'}]){
    receipts.set(source,{...original,...patch});
    assert.equal((await undo(1)).status,409);
  }
  assert.equal(audit.length,1);
  receipts.set(source,original);
  assert.equal((await undo(1)).status,200);
  assert.equal((await undo(1)).status,409);
  const corrected=await send({version:2,method:'bank'});
  assert.equal(corrected.body.total,2500);
  assert.deepEqual(corrected.body.byMethod,{bank:2500});
  assert.deepEqual(audit.map(x=>x.version),[1,2,3]);
  assert.equal(receipts.has(other),false);
});

test('monthly expenses, VAT assumptions and net estimates keep missing data distinct from zero',()=>{
  const {report}=require('./financial-report.cjs');
  const orders=[{status:'fulfilled',resolvedAt:Date.parse('2026-12-01T12:00Z'),total:12000,source:'a',
    lines:[{id:'x',price:12000,quantity:1}],costs:{p_x:3000}}];
  const entries=[{active:true,kind:'shop',amount:12000,source:'a',at:orders[0].resolvedAt},
    {active:true,kind:'appointment',amount:6000,source:'b',at:orders[0].resolvedAt}];
  const costs=[{day:'2026-12-13',amount:2400,input:400},{day:'2027-01-01',amount:1000,input:0}];
  const run=(vat,expenses=costs)=>report(orders,entries,'','',expenses,vat);
  assert.equal(run('unknown').summary.net,null);
  assert.equal(run('none').summary.net,11600);
  assert.equal(run('0').summary.net,12000);
  assert.equal(run('5').summary.output,857);
  assert.equal(run('20',[{...costs[0],input:null}]).summary.net,null);
  const result=run('20');
  assert.equal(result.summary.balance,2600);
  assert.equal(result.summary.net,9000);
  assert.deepEqual(result.monthly.map(m=>[m.month,m.net]),[['2026-12',10000],['2027-01',-1000]]);
  assert.equal(report(orders,entries,'2026-12-01','2026-12-31',costs,'20').summary.expenses,2400);
});

test('comparison uses adjacent UK days, includes quiet days and excludes duplicate shop receipts',()=>{
  const {report}=require('./financial-report.cjs');
  const order=(source,at,total)=>({source,status:'fulfilled',resolvedAt:Date.parse(at),total,
    lines:[{id:'x',quantity:1,price:total}],costs:{p_x:50}});
  const orders=[order('old','2026-03-28T12:00Z',100),order('new','2026-03-29T23:30Z',150)];
  const entries=[{source:'new',kind:'shop',amount:150,at:orders[1].resolvedAt,active:true},
    {source:'visit',kind:'appointment',amount:50,at:orders[1].resolvedAt,active:true}];
  const run=(from,to)=>report(orders,entries,from,to);
  const c=run('2026-03-30','2026-03-31').comparison;
  assert.equal(c.from,'2026-03-28');
  assert.equal(c.to,'2026-03-29');
  const metric=key=>c.changes.find(m=>m.key===key);
  assert.equal(metric('income').value,200);
  assert.equal(metric('sales').percent,50);
  assert.equal(metric('appointments').percent,null);
  assert.equal(metric('appointments').difference,50);
  assert.equal(metric('net').difference,null);
  assert.deepEqual(c.trend.map(t=>[t.sales,t.prior]),[[150,100],[0,0]]);
  assert.equal(run('','').comparison,undefined);
  assert.equal(run('2024-03-01','2024-03-01').comparison.from,'2024-02-29');
  const long=run('2026-01-01','2026-12-31').comparison;
  assert.ok(long.trend.length<=8);
  assert.equal(long.trend.at(-1).to,'2026-12-31');
  assert.equal(long.trend.reduce((n,t)=>n+t.sales,0),250);
  delete orders[0].costs;
  assert.equal(run('2026-03-30','2026-03-31').comparison.changes.find(m=>m.key==='profit').difference,null);
});

test('performance counts fulfilled orders once and separates appointment receipts, unknown margins and losses',()=>{
  const {report}=require('./financial-report.cjs');
  const at=Date.parse('2026-12-02T10:00Z');
  const order={status:'fulfilled',resolvedAt:at,total:1000,source:'o',
    lines:[{id:'a',quantity:2,price:300},{id:'b',quantity:1,price:400}],costs:{p_a:400,p_b:500}};
  const entries=[{source:'o',active:true,kind:'shop',amount:1000,at},
    {source:'visit',active:true,kind:'appointment',amount:501,at},
    {source:'void',active:false,kind:'appointment',amount:999,at}];
  const run=(sale,vat='none')=>report([sale,{...order,status:'cancelled'},{...order,status:'pending'}],
    entries,'2026-12-02','2026-12-02',[],vat);
  const result=run(order);
  assert.deepEqual(result.performance,{appointmentCount:1,orderCount:1,appointmentAverage:501,
    orderAverage:1000,average:751,appointmentShare:33.38,shopShare:66.62,shopMargin:-30,netMargin:13.39});
  assert.equal(result.comparison.changes.find(m=>m.key==='average').prior,null);
  assert.equal(run(order,'unknown').performance.netMargin,null);
  const missing=run({...order,costs:{p_a:0}}).performance;
  assert.equal(missing.shopMargin,null);
  assert.equal(missing.netMargin,null);
  const empty=report([],[],'','').performance;
  for(const key of ['average','appointmentAverage','orderAverage','shopMargin','shopShare','netMargin'])assert.equal(empty[key],null);
});

test('previous performance uses the preceding UK dates and preserves losses, zero and missing averages',()=>{
  const {report}=require('./financial-report.cjs');
  const order={status:'fulfilled',source:'a',resolvedAt:Date.parse('2026-10-24T23:30Z'),total:400,
    lines:[{id:'x',quantity:2,price:200}],costs:{p_x:250}};
  const entries=[{kind:'shop',source:'a',amount:400,active:true,at:order.resolvedAt},
    {kind:'appointment',source:'b',amount:100,active:true,at:Date.parse('2026-10-25T01:30Z')},
    {kind:'appointment',source:'c',amount:200,active:true,at:Date.parse('2026-10-26T01:30Z')}];
  const r=report([order],entries,'2026-10-26','2026-10-26',[],'none');
  const prior=r.comparison.previousPerformance;
  assert.equal(prior.orderCount,1);
  assert.equal(prior.appointmentCount,1);
  assert.equal(prior.orderAverage,400);
  assert.equal(prior.appointmentAverage,100);
  assert.equal(prior.shopMargin,-25);
  assert.equal(prior.netMargin,0);
  assert.equal(r.performance.orderCount,0);
  assert.equal(r.performance.orderAverage,null);
  assert.equal(r.performance.appointmentAverage,200);
  assert.equal(report([order],entries,'2026-10-26','').comparison,undefined);
  assert.equal(report([order],entries,'2026-10-26','2026-10-26').comparison.previousPerformance.netMargin,null);
});

test('appointment attribution keeps unknown costs and prior-only professionals distinct',()=>{
  const {report}=require('./financial-report.cjs');
  const at=Date.parse('2026-12-02T12:00Z');
  const service={id:'cut',name:'Cut'};
  const receipt=(source,professional,cost)=>({source,at,kind:'appointment',active:true,amount:500,
    attribution:{service,professional:{id:professional,name:professional},cost}});
  const entries=[receipt('a','Sam',0),receipt('b','Jo',700),{...receipt('c','Pat',10),at:at-86400000},
    {...receipt('d','Sam',50),active:false},{source:'old',at,kind:'appointment',amount:200,active:true}];
  const r=report([],entries,'2026-12-02','2026-12-02',[],'none');
  assert.equal(r.services[0].contribution,300);
  assert.equal(r.services[0].prior,500);
  assert.equal(r.services[1].name,'Unassigned');
  assert.equal(r.services[1].contribution,null);
  assert.equal(r.professionals.find(p=>p.name==='Jo').contribution,-200);
  assert.equal(r.professionals.find(p=>p.name==='Pat').amount,0);
  assert.equal(r.professionals.reduce((sum,p)=>sum+p.amount,0),r.appointments);
  assert.equal(r.summary.net,1200);
  entries[1].attribution.cost=null;
  assert.equal(report([],entries,'','').services[0].contribution,null);
});

test('utilisation merges bookings, excludes breaks and distinguishes unmarked visits',()=>{
  const {activity}=require('./appointment-activity.cjs');
  const date='2026-12-14';
  const profile={services:[],staff:[{id:'a',active:true,name:'Sam',
    weeklySchedule:{monday:{open:'09:00',close:'12:00'}},
    weeklyBreaks:[{day:'monday',start:'10:00',end:'10:30'}],
    timeOff:[{date,start:'10:15',end:'11:00'}]}]};
  const visit={staffId:'a',date,synthetic:true,status:'confirmed',start:'09:30',end:'10:30',key:'1',outcome:'attended'};
  const list=[visit,{...visit,key:'2',outcome:'missed'},{...visit,key:'3',outcome:'unknown',start:'11:00',end:'11:30'},
    {...visit,status:'cancelled',start:'09:00'}, {...visit,synthetic:false}];
  const run=(records,to=date)=>activity(profile,records,date,to).rows[0];
  const r=run(list);
  assert.deepEqual([r.booked,r.available,r.utilisation],[60,120,50]);
  assert.deepEqual([r.total,r.cancelled,r.cancellationRate,r.unknown,r.noShowRate],[4,1,25,1,50]);
  assert.equal(run([]).noShowRate,null);
  assert.equal(run(list,'').utilisation,undefined);
  assert.equal(run(list,'2028-01-01').utilisation,undefined);
});

test('customer cohorts deduplicate attendance, separate retention from rebooking and count shop sales once',()=>{
  const {customerInsights,report}=require('./financial-report.cjs');
  const at=day=>Date.parse(day+'T12:00Z');
  const visit=(owner,date,outcome='attended')=>({owner,date,source:owner+date,synthetic:true,status:'confirmed',outcome});
  const visits=[visit('a','2026-11-30'),visit('b','2026-11-30'),visit('a','2026-12-01'),
    visit('a','2026-12-01'),visit('c','2026-12-01'),visit('c','2026-12-02'),
    visit('a','2026-12-05','missed'),{...visit('a','2026-12-22'),status:'cancelled'},
    visit('d','2026-12-01'),visit('d','2026-12-20','unknown'),visit(null,'2026-12-02')];
  const payment=(source,day,amount)=>({source,at:at(day),kind:'appointment',active:true,amount});
  const entries=[payment('a2026-11-30','2026-11-30',900),payment('a2026-12-01','2026-12-01',1000),
    {...payment('x','2026-12-01',500),kind:'shop'},payment('lost','2026-12-02',80),
    {...payment('d2026-12-01','2026-12-01',400),active:false}];
  const order={customer:'a',status:'fulfilled',resolvedAt:at('2026-12-01'),total:500};
  const orders=[order,{...order,customer:'e',total:600},{...order,status:'cancelled'},
    {...order,resolvedAt:at('2026-12-03')},{...order,customer:'z',resolvedAt:at('2026-11-30')}];
  const range=report([],[],'2026-12-01','2026-12-02');
  const c=customerInsights(visits,entries,orders,range,'2026-12-13');
  assert.deepEqual(c,{visitors:3,firstTime:2,returning:1,unlinkedVisits:1,prior:2,retained:1,
    retention:50,rebooked:2,rebooking:66.7,paying:2,unlinkedAmount:80,averageLifetime:1500});
  const empty=customerInsights([],[],[],report([],[],'',''),'2026-12-13');
  assert.equal(empty.retention,null);
  assert.equal(empty.rebooking,null);
  assert.equal(empty.averageLifetime,null);
});

test('practice loyalty awards once per linked attended appointment and keeps VIP after redemption',()=>{
  const {balances}=require('./practice-loyalty.cjs');
  const visits=Array.from({length:10},(_,i)=>({key:String(i),date:'2026-01-01',synthetic:true,
    status:'confirmed',outcome:'attended',owner:'customer'}));
  const v=visits[0];
  const sample=[...visits,v,{...v,key:'m',outcome:'missed'},{...v,key:'c',status:'cancelled'},
    {...v,key:'n',owner:null},{...v,key:'real',synthetic:false}];
  const [member]=balances('one',sample,[]);
  assert.equal(member.earned,10);
  assert.equal(member.vip,true);
  assert.equal(balances('one',visits.slice(1),[])[0].vip,false);
  assert.notEqual(member.id,balances('two',visits,[])[0].id);
  const [after]=balances('one',sample,[{member:member.id,points:5}]);
  assert.equal(after.balance,5);
  assert.equal(after.vip,true);
});

test('Payment comparisons withhold unmatched periods and changes with missing fees',()=>{
  const {paymentChanges}=require('./financial-report.cjs');
  const prior={status:'complete',sales:10000,tips:0,refunds:1000,fees:250,net:9750};
  const current={status:'complete',sales:12500,tips:200,refunds:500,fees:300,net:12400};
  const result=paymentChanges(current,prior);
  assert.deepEqual(result.map(r=>r.difference),[2500,-500,200,50,2650]);
  assert.deepEqual(result.map(r=>r.percent),[25,-50,null,20,27.2]);
  assert.equal(paymentChanges(current,{...prior,net:-50}).at(-1).percent,null);
  assert.deepEqual(paymentChanges(current,{...prior,status:'fees_pending',fees:null,net:null}),result.slice(0,3));
  assert.deepEqual(paymentChanges({status:'review'},prior),[]);
  assert.deepEqual(paymentChanges(current,{status:'empty'}),[]);
});

test('Combined receipts separate net tips, sales, refunds and verified fees',()=>{
  const {combinedPayments}=require('./financial-report.cjs');
  const a={bookings:1,matched:1,review:0,netService:3000,refunds:500,tips:300,fees:82};
  const s={orders:1,matched:1,netSales:1200,refunds:800,fees:55};
  const result=combinedPayments(a,s);
  assert.deepEqual(result,{status:'complete',service:3000,shop:1200,refunds:1300,sales:4200,tips:300,
    received:4500,appointmentFees:82,shopFees:55,fees:137,net:4363});
  const pending=combinedPayments({...a,fees:null},s);
  assert.equal(pending.status,'fees_pending');
  assert.equal(pending.net,null);
  assert.equal(pending.received,4500);
  assert.deepEqual(combinedPayments({...a,review:1},s),{status:'review'});
  assert.deepEqual(combinedPayments(a,{...s,matched:0}),{status:'review'});
  const empty={orders:0,bookings:0,matched:0};
  assert.equal(combinedPayments(empty,s).net,1145);
  assert.equal(combinedPayments(a,empty).net,3218);
  assert.equal(combinedPayments(empty,empty).status,'empty');
});

test('Shop net sales exclude refunds and keep unmatched order values separate from payouts',()=>{
  const {settlements}=require('./financial-report.cjs');
  const day=Date.parse('2026-06-01T23:15Z');
  const order=(source,total)=>({source,reference:source,total,status:'fulfilled',orderCreated:1,resolvedAt:day});
  const paid=order('a',2000),refunded=order('b',1000),pending=order('c',700);
  const statement=(o,review,refunds)=>({...o,simulation:true,orderMinor:o.total,review,checkedAt:day+1,
    paidMinor:o.total,refundedMinor:refunds,feeMinor:50,netSettlementMinor:o.total-refunds-50});
  const snapshots=new Map([['a',statement(paid,'partially_refunded',500)],['b',statement(refunded,'refunded',1000)],
    ['c',statement(pending,'refund_pending',0)]]);
  const read=orders=>settlements(orders,snapshots,'2026-06-02','2026-06-02');
  const copied=read([{...paid,checkoutSource:'another-order'}]);
  assert.equal(copied.matched,0);
  assert.equal(copied.details[0].status,'invalid');
  assert.equal(copied.net,null);
  assert.deepEqual(copied.outstanding,[{status:'invalid',count:1,orderValue:2000}]);
  const complete=read([paid,refunded]);
  assert.equal(complete.netSales,1500);
  assert.equal(complete.net,1400);
  assert.deepEqual(complete.outstanding,[]);
  const mixed=read([paid,pending,order('d',350),order('e',400),{...order('f',900),status:'cancelled'},
    {...order('g',800),resolvedAt:day-86400000}]);
  assert.deepEqual(mixed.outstanding,[{status:'missing',count:2,orderValue:750},
    {status:'refund_pending',count:1,orderValue:700}]);
  for(const key of ['gross','refunds','fees','netSales','net'])assert.equal(mixed[key],null);
  assert.equal(read([]).netSales,null);
  assert.equal(read([order('d',null)]).outstanding[0].orderValue,null);
});

test('Settlement totals require complete snapshots and UK fulfilment dates',()=>{
  const {settlements}=require('./financial-report.cjs');
  const order={source:'a',reference:'ab120000',status:'fulfilled',orderCreated:10,resolvedAt:Date.parse('2026-06-01T23:15Z'),total:1500};
  const snapshot={...order,review:'refunded',simulation:true,paidMinor:1500,orderMinor:1500,feeMinor:50,
    refundedMinor:1500,netSettlementMinor:-50,checkedAt:order.resolvedAt+1};
  const read=(patch={},orders=[order])=>settlements(orders,new Map([['a',{...snapshot,...patch}]]),'2026-06-02','2026-06-02');
  assert.equal(read().net,-50);
  const conflict=read({review:'intent_mismatch'});
  assert.equal(conflict.net,null);
  assert.equal(conflict.matched,0);
  assert.equal(conflict.details[0].status,'intent_mismatch');
  assert.deepEqual(conflict.outstanding,[{status:'intent_mismatch',count:1,orderValue:1500}]);
  const mixed=read({privateId:'secret'},[order,{...order,source:'b',reference:'bc123456'}]);
  assert.equal(mixed.net,null);
  assert.deepEqual(mixed.details,[
    {day:'2026-06-02',ref:'bc123456',status:'missing'},
    {day:'2026-06-02',ref:'ab120000',status:'refunded',gross:1500,refunds:1500,fees:50,net:-50}
  ]);
  for(const [patch,status] of [[{orderCreated:11},'stale'],[{source:'other'},'invalid'],
    [{netSettlementMinor:100},'invalid'],[{review:'refund_pending'},'refund_pending'],
    [{review:'amount_mismatch'},'amount_mismatch'],[{review:'fulfilled_without_payment'},'fulfilled_without_payment']])
    assert.deepEqual(read(patch).details,[{day:'2026-06-02',ref:'ab120000',status}]);
  assert.deepEqual(read({},[{...order,status:'cancelled'}]).details,[]);
  assert.equal(read({review:'paid',refundedMinor:0,netSettlementMinor:1450}).net,1450);
  assert.equal(read({review:'partially_refunded',refundedMinor:500,netSettlementMinor:950}).net,950);
  for(const review of ['paid','partially_refunded'])assert.equal(read({review}).net,null);
  assert.equal(read({refundedMinor:500,netSettlementMinor:950}).net,null);
  for(const patch of [{orderCreated:11},{source:'b'},{netSettlementMinor:0},{feeMinor:null},{review:'refund_pending'}])
    assert.equal(read(patch).net,null);
  assert.equal(read({},[order,{...order,source:'b'}]).fees,null);
  assert.equal(read({},[{...order,status:'cancelled'}]).orders,0);
  assert.equal(read({},[{...order,resolvedAt:order.resolvedAt-3600000}]).orders,0);
});

test('Shop preparation and resolution retain the validated reservation time',async t=>{
  assert.equal(process.env.GCLOUD_PROJECT,'demo-boustio-backend');
  assert.equal(process.env.FIRESTORE_EMULATOR_HOST,'127.0.0.1:8080');
  const previous=process.env.FUNCTIONS_EMULATOR;
  process.env.FUNCTIONS_EMULATOR='true';
  t.after(()=>{if(previous===undefined)delete process.env.FUNCTIONS_EMULATOR;else process.env.FUNCTIONS_EMULATOR=previous;});
  const {access}=require('./subscriber-shop.cjs');
  const {startTrial}=require('../commercial/subscription-lifecycle.cjs');
  const {createHash}=require('node:crypto');
  const actor=uid=>({uid,firebase:{sign_in_provider:'password'}});
  const owner=actor('shop-clock'),slug='test-'+createHash('sha256').update(owner.uid).digest('hex').slice(0,32);
  const id='b'.repeat(64),createdAt=Date.now();
  let now=createdAt;
  t.mock.method(Date,'now',()=>now);
  const order={customer:'buyer',status:'pending',createdAt,total:975,
    lines:[{id:'care',name:'Care',price:975,quantity:1}]};
  const products=[{id:'care',name:'Care',description:'',price:975,visible:true,stock:2}];
  const rows=new Map([[slug,{syntheticOwner:owner.uid,business:{slug,published:true,acceptingBookings:false}}],
    ['subscription',startTrial(null,slug,createdAt-10000)],
    ['shop',{owner:owner.uid,business:slug,synthetic:true,revision:1,listed:true,products}],[id,order]]);
  const ref=id=>({id,doc:ref,collection:ref,orderBy:()=>({limit:()=>({id:'movements'})}),
    create:async()=>({writeTime:1}),delete:async()=>{}});
  const get=r=>{
    if(r.id==='movements')return {docs:[]};
    // Step the wall clock backwards after the transaction samples the reservation time.
    if(r.id==='practiceOrders')return {docs:[{id,data:()=>{now--;return structuredClone(order);}}]};
    return {data:()=>structuredClone(rows.get(r.id))};
  };
  const db={collection:ref,runTransaction:fn=>fn({get,getAll:(...refs)=>refs.map(get),
    create:(r,value)=>{assert.ok(!rows.has(r.id));rows.set(r.id,value);},
    update:(r,patch)=>Object.assign(rows.get(r.id),patch)
  })};
  for(const [stage,revision] of [['preparing',1],['ready',2]]){
    now=createdAt;
    assert.equal((await access(db,{slug,id,action:'advanceOrder',revision,stage},owner)).status,200);
    assert.equal(order[stage+'At'],createdAt);
    assert.equal(rows.get(stage).at,createdAt);
  }
  now=createdAt;
  assert.equal((await access(db,{slug,id,action:'resolve',revision:3,status:'fulfilled'},owner)).status,200);
  assert.equal(order.resolvedAt,createdAt);
  assert.equal(rows.get('4').at,order.resolvedAt);
});

test('Shop returns survive a clock rollback before request and review',async t=>{
  assert.equal(process.env.GCLOUD_PROJECT,'demo-boustio-backend');
  assert.equal(process.env.FIRESTORE_EMULATOR_HOST,'127.0.0.1:8080');
  const previous=process.env.FUNCTIONS_EMULATOR;
  process.env.FUNCTIONS_EMULATOR='true';
  t.after(()=>{if(previous===undefined)delete process.env.FUNCTIONS_EMULATOR;else process.env.FUNCTIONS_EMULATOR=previous;});
  const {access}=require('./subscriber-shop.cjs');
  const {startTrial}=require('../commercial/subscription-lifecycle.cjs');
  const {createHash}=require('node:crypto');
  const actor=uid=>({uid,firebase:{sign_in_provider:'password'}});
  const owner=actor('return-owner'),buyer=actor('return-buyer');
  const slug='test-'+createHash('sha256').update(owner.uid).digest('hex').slice(0,32);
  const id='a'.repeat(64),resolvedAt=Date.now();
  let now=resolvedAt-1;
  t.mock.method(Date,'now',()=>now);
  const order={customer:buyer.uid,status:'fulfilled',createdAt:resolvedAt-100,resolvedAt,
    lines:[{id:'care',name:'Care',price:975,quantity:2}],total:1950};
  const rows=new Map([[slug,{syntheticOwner:owner.uid,business:{slug,published:true,acceptingBookings:false}}],
    ['subscription',startTrial(null,slug,resolvedAt-1000)],
    ['shop',{owner:owner.uid,business:slug,synthetic:true,revision:1,listed:true,products:[]}],[id,order]]);
  const ref=id=>({id,collection:ref,doc:ref});
  const get=r=>({data:()=>structuredClone(rows.get(r.id))});
  const db={collection:ref,runTransaction:fn=>fn({get,getAll:(...refs)=>refs.map(get),
    create:(r,event)=>{assert.ok(!rows.has(r.id));rows.set(r.id,event);},
    update:(r,patch)=>Object.assign(rows.get(r.id),patch)
  })};
  const request={slug,id,action:'requestReturn',kind:'return',reason:'Changed mind',quantities:[1]};
  const lookup=()=>access(db,{...request,action:'checkReturn'},buyer);
  const review={slug,id,action:'reviewReturn',decision:'approved'};
  assert.equal((await access(db,request,buyer)).status,409);
  assert.equal(rows.has('request'),false);
  assert.equal((await lookup()).body.found,false);
  now=resolvedAt;
  assert.equal((await access(db,request,buyer)).status,200);
  now--;
  assert.equal((await access(db,review,owner)).status,409);
  assert.equal(rows.has('decision'),false);
  assert.equal((await lookup()).body.returnCase.status,'requested');
  now=resolvedAt;
  assert.equal((await access(db,review,owner)).status,200);
  assert.equal((await lookup()).body.returnCase.status,'approved');
  assert.equal(rows.get('request').at,rows.get('decision').at);
});

test('Shop return history reconciles only matching confirmed refunds and separates stock from cash',()=>{
  const {settlements}=require('./financial-report.cjs');
  const order={source:'a',reference:'abc',status:'fulfilled',orderCreated:1,resolvedAt:Date.parse('2026-06-02T12:00Z'),
    total:2000,lines:[{name:'Oil',price:1000,quantity:2,cost:99}]};
  const stamp=order.resolvedAt+5000;
  const item={kind:'return',status:'approved',requestedAt:stamp-4000,queuedAt:stamp-2000,restockedAt:stamp-1000,
    quantities:[1],amount:1000,refundStatus:'confirmed',refundAt:stamp,actor:'private'};
  const s={...order,simulation:true,review:'partially_refunded',paidMinor:2000,orderMinor:2000,refundedMinor:1000,
    checkedAt:stamp+100,netSettlementMinor:950,feeMinor:50,refundHistory:[{at:stamp,amountMinor:1000}]};
  const report=(patch={},statement={},from='')=>settlements([{...order,returnCase:{...item,...patch}}],
    new Map([['a',{...s,...statement}]]),from,'');
  const result=report();
  assert.equal(result.net,950);
  assert.equal(result.returns.reconciled,1000);
  // A valid settlement is independent of a contradictory return timeline.
  for(const patch of [{requestedAt:order.resolvedAt-1},{reviewedAt:stamp-4500},
    {reviewedAt:stamp-3000,restockedAt:stamp-3001},{restockedAt:stamp-4001}]){
    const bad=report(patch);
    assert.equal(bad.net,950);
    assert.equal(bad.returns.restocked,0);
    assert.equal(bad.returns.reconciled,0);
    assert.equal(bad.returns.unresolved,1);
  }
  for(const patch of [{queuedAt:stamp+1},{queuedAt:stamp-4001},{reviewedAt:stamp-1500}]){
    const bad=report(patch);
    assert.equal(bad.returns.restocked,1);
    assert.equal(bad.returns.reconciled,0);
    assert.equal(bad.returns.unresolved,1);
  }
  const bounded=restockedAt=>settlements([{...order,returnCase:{...item,restockedAt}}],
    new Map([['a',s]]),'','',s.checkedAt).returns;
  assert.equal(bounded(s.checkedAt).restocked,1);
  assert.equal(bounded(s.checkedAt+1).restocked,0);
  // Older snapshots can lack an attempt trace, but supplied refunds cannot exceed the total.
  for(const refundHistory of [null,[null],[{at:stamp,amountMinor:'1000'}],
    [{at:0,amountMinor:1000}],[{at:stamp,amountMinor:1001}],
    [{at:stamp,amountMinor:1100},{at:stamp,amountMinor:-100}],
    [{at:stamp,amountMinor:500},{at:stamp-1,amountMinor:500}]]){
    const bad=report({},{refundHistory});
    assert.equal(bad.matched,0);
    assert.equal(bad.net,null);
    assert.equal(bad.returns.restocked,1);
    assert.equal(bad.returns.reconciled,0);
  }
  const partial=report({},{refundHistory:[{at:stamp,amountMinor:999}]});
  assert.equal(partial.net,950);
  assert.equal(partial.returns.reconciled,0);
  assert.equal(report({},{refundHistory:[{at:stamp,amountMinor:400},{at:stamp,amountMinor:600}]}).net,950);
  const attempt={requestedAt:stamp-500,resolvedAt:stamp,amountMinor:1000,status:'succeeded'};
  const failed={...attempt,status:'failed',requestedAt:stamp-900,resolvedAt:stamp-750};
  assert.equal(report({},{refundAttempts:[failed,attempt]}).net,950);
  assert.equal(report({},{refundAttempts:[failed,{...attempt,requestedAt:failed.resolvedAt}]}).net,950);
  assert.equal(report({},{refundAttempts:[failed,{...attempt,requestedAt:failed.resolvedAt-1}]}).net,null);
  for(const checkedAt of [0,1.5,8640000000000001,Number.MAX_SAFE_INTEGER]){
    const invalid=report({},{checkedAt});
    assert.equal(invalid.matched,0);
    assert.equal(invalid.net,null);
    assert.equal(invalid.oldest,null);
    assert.equal(invalid.details[0].status,'invalid');
  }
  for(const refundAttempts of [null,[],[failed],[attempt,attempt],[{...attempt,amountMinor:1}],
    [{...attempt,status:'pending',resolvedAt:null}],[{...attempt,resolvedAt:stamp+1}],
    [{...attempt,requestedAt:stamp+1}],[{...attempt,status:'other'}]]){
    const inconsistent=report({},{refundAttempts});
    assert.equal(inconsistent.matched,0);
    assert.equal(inconsistent.net,null);
    assert.equal(inconsistent.returns.reconciled,0);
    assert.equal(inconsistent.returns.restocked,1);
  }
  assert.equal(result.returns.restocked,1);
  assert.equal(result.returns.unresolved,0);
  assert.deepEqual(result.returns.details[0].lines,[{name:'Oil',quantity:1}]);
  assert.equal(result.returns.details[0].actor,undefined);
  assert.deepEqual(report({}, {},'2026-06-03').returns.details,[]);
  for(const patch of [{refundStatus:'failed'},{refundStatus:undefined},{refundAt:stamp+1},{amount:1},{quantities:[3]}]){
    const r=report(patch).returns;
    assert.equal(r.reconciled,0);
    assert.equal(r.unresolved,1);
  }
  for(const patch of [{source:'another'},{refundHistory:[]},{refundHistory:[...s.refundHistory,...s.refundHistory]}]){
    const r=report({},patch).returns;
    assert.equal(r.reconciled,0);
    assert.equal(r.restocked,1);
  }
});

test('Product margins use historical costs and separate refund allocation from restocking',()=>{
  const {settlements}=require('./financial-report.cjs');
  const day=Date.parse('2026-06-01T12:00Z');
  const order={source:'a',reference:'short',status:'fulfilled',orderCreated:1,resolvedAt:day,total:3000,
    lines:[{id:'a',name:'Oil',quantity:2,price:1000},{id:'b',name:'Care',quantity:1,price:1000}],
    costs:{p_a:400,p_b:0}};
  const c={kind:'return',status:'approved',requestedAt:day+1,queuedAt:day+2,restockedAt:day+3,
    refundStatus:'confirmed',refundAt:day+4,amount:1000,quantities:[1,0]};
  const s={source:'a',simulation:true,orderCreated:1,resolvedAt:day,orderMinor:3000,paidMinor:3000,
    checkedAt:day+5,feeMinor:50,refundedMinor:1000,netSettlementMinor:1950,review:'partially_refunded',
    refundHistory:[{at:day+4,amountMinor:1000}]};
  const read=(patch={},snapshot=s)=>settlements([{...order,returnCase:c,...patch}],new Map([['a',snapshot]]),'','').products;
  const [oil,care]=read();
  assert.deepEqual(oil,{name:'Oil',refunds:1000,revenue:1000,recovered:400,cost:400,profit:600,margin:60});
  assert.equal(care.margin,100);
  assert.equal(read({returnCase:{...c,restockedAt:undefined}})[0].profit,200);
  assert.equal(read({costs:{}})[0].profit,null);
  assert.equal(read({returnCase:null})[1].revenue,null);
  assert.equal(read({},null)[0].margin,null);
  const full=read({returnCase:null},{...s,review:'refunded',refundedMinor:3000,netSettlementMinor:-50});
  assert.equal(full[0].profit,-800);
  assert.equal(full[0].margin,null);
  assert.deepEqual(read({status:'cancelled'}),[]);
});

test('Appointment reviews exclude changed bookings and separate tips, refunds and outstanding service amounts',()=>{
  const {appointmentPayments}=require('./financial-report.cjs');
  const visit={synthetic:true,status:'confirmed',date:'2026-12-02',source:'a',version:{isEqual:v=>v===1}};
  const r={simulation:true,source:'a',version:1,checkedAt:1,total:6500,deposit:1500,balance:5000,
    refunds:500,tips:200,outstanding:0,review:true};
  const read=(patch={},v=visit)=>appointmentPayments([v],new Map([['a',{...r,...patch}]]),'2026-12-02','2026-12-02');
  assert.equal(read().tips,200);
  for(const checkedAt of [0,1.5,8640000000000001,Number.MAX_SAFE_INTEGER]){
    const invalid=read({checkedAt});
    assert.equal(invalid.matched,0);
    assert.equal(invalid.oldest,null);
    assert.equal(invalid.exceptions[0].reason,'invalid');
  }
  const event=(kind,amountMinor)=>({kind,amountMinor,at:1000});
  const history=[event('deposit',1500),event('balance',5000),event('balance',-500),event('tip',300),event('tip',-100)];
  assert.equal(read({transactions:history}).matched,1);
  const completed=(kind,amountMinor)=>({kind,amountMinor,status:'succeeded',requestedAt:999,resolvedAt:1000});
  const tip=completed('tip',100),balance=completed('balance',500);
  const retry={...balance,status:'failed',requestedAt:990,resolvedAt:995};
  const pending={...balance,status:'pending',resolvedAt:null,requestedAt:1001};
  const trace=(refundAttempts,review=true)=>read({transactions:history,refundAttempts,review});
  // Independent components may complete in a different order.
  assert.equal(trace([tip,retry,balance]).matched,1);
  assert.equal(trace([tip,retry,{...balance,requestedAt:retry.resolvedAt}]).matched,1);
  assert.equal(trace([tip,retry,{...balance,requestedAt:retry.resolvedAt-1}]).matched,0);
  assert.equal(trace([tip,balance,{...pending,requestedAt:balance.resolvedAt-1}]).matched,0);
  assert.equal(trace([tip,balance,pending]).matched,1);
  assert.equal(trace([tip,balance,pending],false).matched,0);
  for(const attempts of [null,[],[tip],[tip,tip],[tip,retry],[tip,balance,pending,pending],
    [tip,{...balance,kind:'deposit'}],[tip,{...balance,resolvedAt:1001}],
    [tip,balance,{...retry,amountMinor:4600}],[tip,balance,{...pending,resolvedAt:1002}]]){
    assert.equal(trace(attempts).invalid,1);
  }
  const detail=read({transactions:history});
  assert.deepEqual([detail.depositRefunds,detail.balanceRefunds,detail.tipRefunds],[0,500,100]);
  assert.equal(detail.netService,6000);
  assert.deepEqual(detail.feeChecks,[{date:visit.date,time:null,ref:'a'}]);
  assert.equal(read({transactions:history,appointmentFeeMinor:6801}).fees,null);
  assert.equal(read({transactions:history,appointmentFeeMinor:0}).fees,0);
  assert.deepEqual(read({transactions:history,appointmentFeeMinor:135}).feeChecks,[]);
  const source='abcdef0123456789'.repeat(4);
  const mixed=appointmentPayments([{...visit,source,start:'09:30',email:'private'},visit,
    {...visit,synthetic:false},{...visit,date:'2026-11-30'}],
    new Map([[source,{...r,source,transactions:history,privateId:'secret'}]]),'2026-12-01','2026-12-31');
  assert.deepEqual(mixed.feeChecks,[{date:visit.date,time:'09:30',ref:source.slice(0,16)}]);
  assert.deepEqual(mixed.exceptions,[
    {date:visit.date,ref:'a',time:null,reason:'missing'},
    {date:visit.date,ref:source.slice(0,16),time:'09:30',reason:'flagged',net:6200,refunds:500,outstanding:0}
  ].sort((a,b)=>(a.date+(a.time??'')+a.ref).localeCompare(b.date+(b.time??'')+b.ref)));
  assert.deepEqual(read({review:false}).exceptions,[]);
  assert.equal(read({}, {...visit,status:'cancelled'}).exceptions[0].reason,'cancelled');
  for(const [patch,reason] of [[{transactions:[]},'invalid'],[{version:2},'stale']])
    assert.deepEqual(read(patch).exceptions,[{date:visit.date,ref:'a',time:null,reason}]);
  assert.equal(detail.netReceived,6200);
  assert.equal(read().depositRefunds,null);
  assert.equal(read().netReceived,6200);
  assert.equal(read({version:2}).stale,1);
  assert.equal(read({transactions:[]}).invalid,1);
  assert.equal(read({transactions:[]}).netReceived,null);
  assert.equal(appointmentPayments([visit],new Map(),'','').missing,1);
  for(const transactions of [null,[],[null],history.slice().reverse(),
    [event('balance',6500),...history.slice(2)],
    [...history.slice(0,2),event('balance',-300),event('deposit',-200),event('tip',200),event('tip',1),event('tip',-1)],
    [...history.slice(0,2),event('balance',-400),event('tip',100)]])
    assert.equal(read({transactions}).matched,0);
  assert.equal(read().refunds,500);
  assert.equal(read().outstanding,0);
  assert.equal(read().review,1);
  for(const patch of [{version:2},{source:'other'},{outstanding:500},{refunds:6600}])
    assert.equal(read(patch).deposit,null);
  assert.equal(read({}, {...visit,date:'2026-12-03'}).bookings,0);
});

test('Deposit overrides prioritise services, cap fixed amounts and preserve zero rates',()=>{
  const {validRules,selectDeposit}=require('./shop-reconciliation.cjs');
  const rules=[{scope:'default',mode:'fixed',value:990},{scope:'returning',mode:'percent',value:0},
    {scope:'service:cut',mode:'percent',value:50}];
  assert.ok(validRules(rules));
  const amount=(price,service,known)=>selectDeposit({percent:25,rules},price,service,known).depositMinor;
  assert.equal(amount(500,'other',false),500);
  assert.equal(amount(6500,'other',false),990);
  assert.equal(amount(6500,'other',true),0);
  assert.equal(amount(6501,'cut',true),3251);
});

test('Shop stock and financial reports agree on partial returns and inconsistent evidence',()=>{
  const {stockPerformance}=require('./subscriber-shop.cjs');
  const {settlements}=require('./financial-report.cjs');
  const start=1800000000000,now=start+10;
  const state={products:[{id:'care',name:'Care',visible:true,stock:2}]};
  const order={status:'fulfilled',resolvedAt:start,source:'one',total:1500,
    lines:[{id:'care',name:'Care',quantity:3,price:500}]};
  function compare(patch,expected){
    const returnCase={kind:'return',status:'approved',requestedAt:start+1,reviewedAt:start+2,
      restockedAt:start+3,quantities:[1],amount:500,...patch};
    const sales=[{...order,returnCase}];
    const row=stockPerformance(state,sales,new Map(),now)[0];
    assert.equal(row.sold,3-expected);
    assert.equal(row.available,2);
    assert.equal(settlements(sales,new Map(),'','',now).returns.restocked,expected);
  }
  compare({},1);
  compare({restockedAt:now},1);
  compare({requestedAt:start,reviewedAt:start,restockedAt:start},1);
  compare({queuedAt:start+4,refundAt:start+3,refundStatus:'failed'},1);
  for(const patch of [{requestedAt:undefined},{requestedAt:start-1},{reviewedAt:start},{restockedAt:start+1},
    {restockedAt:now+1},{restockedAt:String(start+3)},{amount:200},{quantities:[4]},
    {quantities:[-1]},{quantities:['1']},{quantities:[]},{quantities:[1,0]}])compare(patch,0);
});

test('Shop performance ranks net sales and respects reservations, thresholds and the rolling window',()=>{
  const {stockPerformance}=require('./subscriber-shop.cjs');
  const now=1800000000000;
  const product=(id,stock,visible=true)=>({id,name:id,stock,visible});
  const state={products:[product('slow',20),product('care',2),product('new',0),product('hidden',0,false)],
    thresholds:{p_slow:0}};
  const sale=(id,quantity,resolvedAt=now)=>({resolvedAt,lines:[{id,quantity}]});
  const orders=[sale('care',14),sale('care',40,now-30*86400000),sale('care',40,now+1),
    sale('slow',1),sale('hidden',2)];
  orders[0].returnCase={kind:'return',status:'approved',restockedAt:now,quantities:[2]};
  const run=()=>stockPerformance(state,orders,new Map([['care',1]]),now);
  const rows=run();
  assert.deepEqual(rows[0],{id:'care',name:'care',sold:12,available:2,held:1,rate:80,suggest:4,slow:false});
  assert.equal(rows.find(p=>p.id==='new').rate,null);
  assert.equal(rows.find(p=>p.id==='slow').slow,true);
  assert.equal(rows.find(p=>p.id==='hidden').suggest,0);
  state.thresholds.p_care=9;
  assert.equal(run()[0].suggest,8);
  delete orders[0].returnCase.restockedAt;
  assert.equal(run()[0].sold,14);
  assert.equal(stockPerformance(state,[],new Map(),now).every(p=>!p.suggest),true);
});

test('Shop analytics use checkout costs, fulfilled dates and valid elapsed times',()=>{
  const {shopAnalytics}=require('./subscriber-shop.cjs');
  const now=1800000000000;
  const sale={status:'fulfilled',resolvedAt:now,createdAt:now-600000,
    costs:{p_a:125,p_b:0},lines:[{id:'a',name:'Oil',quantity:2,price:100},{id:'b',name:'Gel',quantity:1,price:50}]};
  const run=orders=>shopAnalytics(orders,now);
  assert.deepEqual(run([sale,{...sale,status:'cancelled'},{...sale,status:'pending'},
    {...sale,resolvedAt:now-30*86400000},{...sale,resolvedAt:now+1}]),
    {count:1,sales:250,timed:1,minutes:10,rows:[{id:'a',name:'Oil',sales:200,profit:-50},{id:'b',name:'Gel',sales:50,profit:50}]});
  const mixed=run([sale,{...sale,costs:{p_b:20},createdAt:now+1}]);
  assert.equal(mixed.rows[0].profit,null);
  assert.equal(mixed.rows[1].profit,80);
  assert.equal(mixed.timed,1);
  assert.equal(run([]).minutes,null);
});

test('Shop comparisons reconcile refunds and recovered stock once across adjacent periods',()=>{
  const {shopComparison}=require('./subscriber-shop.cjs');
  const day=1800000000000,span=30*86400000,now=day+10;
  const order={source:'a',reference:'short',status:'fulfilled',orderCreated:1,resolvedAt:day,total:3000,
    lines:[{id:'a',name:'Oil',quantity:2,price:1000},{id:'b',name:'Care',quantity:1,price:1000}],
    costs:{p_a:400,p_b:0}};
  const c={kind:'return',status:'approved',requestedAt:day+1,queuedAt:day+2,restockedAt:day+3,
    refundStatus:'confirmed',refundAt:day+4,amount:1000,quantities:[1,0]};
  const s={source:'a',simulation:true,orderCreated:1,resolvedAt:day,orderMinor:3000,paidMinor:3000,
    checkedAt:day+5,feeMinor:50,refundedMinor:1000,netSettlementMinor:1950,review:'partially_refunded',
    refundHistory:[{at:day+4,amountMinor:1000}]};
  const prior={...order,source:'b',resolvedAt:now-span};
  const read=(patch={},statement=s)=>shopComparison([{...order,returnCase:c,...patch},prior,
    {...prior,resolvedAt:now-2*span},{...order,status:'pending'},{...order,resolvedAt:now+1}],
    new Map([['a',statement]]),now);
  assert.deepEqual(read().current,{orders:1,matched:1,gross:3000,refunds:1000,net:2000,profit:1600});
  assert.deepEqual(read().previous,{orders:1,matched:0,gross:3000,refunds:null,net:null,profit:null});
  assert.equal(read({costs:{}}).current.profit,null);
  assert.equal(read({},{...s,review:'refund_pending'}).current.net,null);
  assert.equal(read({returnCase:{...c,restockedAt:undefined}}).current.profit,1200);
  assert.equal(shopComparison([],new Map(),now).current.profit,null);
});

test('Shop trend buckets include each fulfilled order once and agree with both totals',()=>{
  const {shopComparison}=require('./subscriber-shop.cjs');
  const now=1800000000000,step=5*86400000;
  const orders=Array.from({length:13},(_,i)=>({status:'fulfilled',resolvedAt:now-i*step,total:i+1}));
  const {buckets,current,previous}=shopComparison([...orders,{...orders[0],resolvedAt:now+1},
    {...orders[0],status:'cancelled'},{...orders[0],status:'pending'}],new Map(),now);
  assert.deepEqual(buckets.map(b=>b.gross),[12,11,10,9,8,7,6,5,4,3,2,1]);
  assert.equal(buckets[11].end,now);
  assert.equal(current.gross,21);
  assert.equal(previous.gross,57);
  assert.ok(buckets.every(b=>b.orders===1));
  const empty=shopComparison([],new Map(),now);
  assert.deepEqual(empty.buckets,[]);
  assert.deepEqual(shopComparison([],new Map(),now+27),empty);
  const sparse=shopComparison([orders[0]],new Map(),now);
  assert.equal(sparse.buckets.length,12);
  assert.ok(sparse.buckets.slice(0,11).every(b=>!b.orders&&!b.gross));
});

test('shop timings retain a slow storefront and reject incomplete or invalid samples',()=>{
  const {shopTimings}=require('./shop-history-capacity.cjs');
  const groups=new Map(Array.from({length:20},(_,i)=>['private-'+i,Array(50).fill(10)]));
  const last=groups.get('private-19');
  last.splice(0,3,200,100,100);
  const rows=shopTimings(groups);
  assert.deepEqual(rows[0],{count:50,p50Ms:10,p95Ms:10,maxMs:10});
  assert.deepEqual(rows[19],{count:50,p50Ms:10,p95Ms:100,maxMs:200});
  assert.equal(JSON.stringify(rows).includes('private-'),false);
  last[0]=NaN;
  assert.throws(()=>shopTimings(groups));
  last.shift();
  assert.throws(()=>shopTimings(groups));
  groups.delete('private-19');
  assert.throws(()=>shopTimings(groups));
});

test('shop timings retain only aggregate numbers in the Actions summary',()=>{
  const {historySummary}=require('./shop-history-capacity.cjs');
  const route={count:50,p95Ms:88,tail:{count:3,dispatchToHandler:72,handler:6},idToken:'private'};
  const wave={requests:100,p95Ms:95,slowestFivePercent:{count:5,dispatchToHandler:81,handler:8}};
  const routes={earlyRoutes:Array(2).fill({hosting:route,functions:{...route,p95Ms:17}}),
    sustained:{waves:Array(10).fill(wave)}};
  const report=historySummary(routes);
  assert.ok(report.includes('| Direct Functions 2 | 50 | 17 | 3 | 72 | 6 |'));
  assert.ok(report.includes('| Sustained 10 | 100 | 95 | 5 | 81 | 8 |'));
  assert.doesNotMatch(report,/private|idToken/);
  for(const invalid of ['7|private',NaN,-1,Infinity]){
    wave.p95Ms=invalid;
    assert.throws(()=>historySummary(routes));
  }
  wave.p95Ms=95;
  routes.sustained.waves.pop();
  assert.throws(()=>historySummary(routes));
});

test('isolated history reads for 1000 synthetic shoppers across 20 businesses',async()=>{
  // Separate process keeps the Functions emulator marker out of other suites.
  const {execFile}=require('node:child_process');
  const {promisify}=require('node:util');
  const {stdout}=await promisify(execFile)(process.execPath,[require.resolve('./shop-history-capacity.cjs')],{
    env:{...process.env,FUNCTIONS_EMULATOR:'true'},timeout:180000
  });
  assert.match(stdout,/SHOP_HISTORY_EMULATOR/);
  const line=stdout.split('\n').find(s=>s.startsWith('SHOP_HISTORY_EMULATOR '));
  const metrics=JSON.parse(line.slice('SHOP_HISTORY_EMULATOR '.length));
  assert.deepEqual(metrics.routes.resumedPages,{orders:52,pages:3,requests:6});
  assert.equal(metrics.routes.afterLoad.sessions,20);
  assert.equal(metrics.routes.afterLoad.requests,40);
  assert.ok(metrics.routes.afterLoad.elapsedMs>0);
  const single=metrics.routes.singleShop;
  assert.equal(single.sessions,50);
  assert.equal(single.requests,100);
  assert.equal(single.missing,50);
  assert.ok(single.elapsedMs>0);
  for(const paced of [metrics.routes.pagedPaced,metrics.routes.pacedRepeat]){
    assert.equal(paced.requests,1000);
    assert.equal(paced.sessions,1000);
    assert.equal(paced.clientPeak,100);
    assert.equal(paced.waveCount,10);
    assert.equal(paced.slowestFivePercent.count,50);
    assert.ok(paced.elapsedMs>0&&paced.p50Ms>=0&&paced.p50Ms<=paced.p95Ms&&
      paced.p95Ms<=paced.p99Ms&&paced.p99Ms<=paced.maxMs&&Number.isFinite(paced.maxMs));
  }
  const surge=metrics.routes.surge;
  assert.equal(surge.sessions,100);
  assert.equal(surge.requests,100);
  assert.equal(surge.businesses,20);
  assert.equal(surge.clientPeak,100);
  assert.ok(surge.elapsedMs>0&&surge.p50Ms>=0&&surge.p50Ms<=surge.p95Ms&&
    surge.p95Ms<=surge.p99Ms&&surge.p99Ms<=surge.maxMs&&Number.isFinite(surge.maxMs));
  assert.notStrictEqual(metrics.routes.ramp,metrics.routes.functionsRamp);
  for(const [path,sizes] of [['ramp',[200,500,1000]],['functionsRamp',[200,500,1000]],
    ['functionsRepeat',[1000]],['hostingRepeat',[1000]],['pagedHosting',[1000]],['burstRepeat',[1000]],
    ['pagedFunctions',[1000]],['pagedFunctionsRepeat',[1000]]]){
    const ramp=metrics.routes[path];
    assert.equal(ramp.requests,sizes.reduce((total,n)=>total+n,0));
    assert.deepEqual(ramp.steps.map(s=>s.sessions),sizes);
    for(const step of ramp.steps){
      assert.equal(step.sessions,step.clientPeak);
      assert.equal(step.timing.count,step.sessions);
      const tail=step.timing.slowestFivePercent;
      assert.equal(tail.count,step.sessions/20);
      assert.ok(tail.meanMs>0&&Number.isFinite(tail.meanMs));
      const phases=[tail.clientDispatch,tail.dispatchToHandler,tail.handler,tail.afterHandlerToHeaders,tail.body];
      assert.ok(phases.every(n=>Number.isFinite(n)&&n>=0));
      assert.ok(Math.abs(phases.reduce((sum,n)=>sum+n,0)-tail.meanMs)<0.04);
      for(const field of ['handler','shop','outside','beforeHandler','clientDispatch','dispatchToHandler','afterHandlerToHeaders','body']){
        const times=step.timing[field];
        assert.ok(times.p50Ms>=0&&times.p50Ms<=times.p95Ms&&times.p95Ms<=times.p99Ms&&times.p99Ms<=times.maxMs);
      }
      assert.equal(step.sessions,step.requests);
      assert.equal(step.businesses,20);
      assert.ok(step.elapsedMs>0&&step.p50Ms>=0&&step.p50Ms<=step.p95Ms&&
        step.p95Ms<=step.p99Ms&&step.p99Ms<=step.maxMs&&Number.isFinite(step.maxMs));
    }
  }
  assert.equal(metrics.routes.earlyRoutes.length,2);
  for(const wave of metrics.routes.earlyRoutes){
    assert.equal(wave.clientPeak,100);
    assert.equal(wave.requests,100);
    for(const route of [wave.hosting,wave.functions]){
      assert.equal(route.count,50);
      assert.equal(route.tail.count,3);
      assert.ok(route.p50Ms<=route.p95Ms&&route.p95Ms<=route.maxMs);
    }
  }
  const sustained=metrics.routes.sustained;
  assert.equal(sustained.sessions,1000);
  assert.equal(sustained.requests,1000);
  assert.equal(sustained.waves.length,10);
  assert.equal(sustained.clientPeak,100);
  assert.ok(sustained.elapsedMs>0&&sustained.p50Ms<=sustained.p95Ms&&sustained.p95Ms<=sustained.p99Ms);
  for(const wave of sustained.waves){
    assert.equal(wave.slowestFivePercent.count,5);
    assert.equal(wave.sessions,100);
    assert.equal(wave.businesses,20);
    assert.equal(wave.clientPeak,100);
    assert.ok(wave.p99Ms<=sustained.maxMs);
  }
  const traffic=metrics.routes.authenticated;
  assert.equal(traffic.sessions,1000);
  assert.equal(traffic.requests,1000);
  assert.equal(traffic.batchSize,20);
  assert.equal(traffic.byShop.length,20);
  for(const row of traffic.byShop){
    assert.equal(row.count,50);
    assert.ok(row.p50Ms>=0&&row.p50Ms<=row.p95Ms&&row.p95Ms<=row.maxMs&&Number.isFinite(row.maxMs));
  }
  assert.ok(traffic.elapsedMs>0&&traffic.setupMs>=0);
  assert.ok(traffic.p50Ms>=0&&traffic.p50Ms<=traffic.p95Ms&&traffic.p95Ms<=traffic.p99Ms&&Number.isFinite(traffic.p99Ms));
  assert.equal(metrics.routes.recovery.sessions,20);
  assert.equal(metrics.routes.recovery.requests,100);
  assert.ok(metrics.routes.recovery.elapsedMs>0);
  assert.equal(metrics.burst.peak,1000);
  assert.equal(metrics.afterBurst.peak,20);
  for(const pass of [metrics.burst,metrics.afterBurst]){
    assert.equal(pass.users,1000);
    assert.ok(pass.elapsedMs>0&&pass.readsPerSecond>0);
    assert.ok(pass.p50Ms>=0&&pass.p50Ms<=pass.p95Ms&&pass.p95Ms<=pass.p99Ms&&Number.isFinite(pass.p99Ms));
  }
  assert.equal(metrics.burst.initialWaveP95Ms,metrics.burst.p95Ms);
  assert.equal(metrics.recovery.users,1000);
  assert.equal(metrics.recovery.peak,20);
  assert.ok(metrics.recovery.elapsedMs>0);
  for(const mode of ['lookup','retry','changed','foreign']){
    const op=metrics.recovery.operations[mode];
    assert.equal(op.count,1000);
    assert.ok(op.p50Ms>=0&&op.p50Ms<=op.p95Ms&&op.p95Ms<=op.p99Ms&&Number.isFinite(op.p99Ms));
  }
  assert.equal(metrics.repeats.length,2);
  for(const pass of [metrics,...metrics.repeats]){
    assert.equal(pass.users,1000);
    assert.equal(pass.peak,20);
    assert.ok(Number.isFinite(pass.initialWaveP95Ms)&&pass.initialWaveP95Ms>=0);
    assert.ok(pass.p50Ms>=0&&pass.p50Ms<=pass.p95Ms&&pass.p95Ms<=pass.p99Ms);
    assert.ok(pass.elapsedMs>0&&pass.readsPerSecond>0);
  }
  const summary=require('./shop-history-capacity.cjs').historySummary(metrics.routes);
  if(process.env.GITHUB_ACTIONS==='true'&&process.env.GITHUB_STEP_SUMMARY){
    require('node:fs').appendFileSync(process.env.GITHUB_STEP_SUMMARY,summary);
  }
  console.log(stdout.trim());
});

test('calendar day revisions reject a damaged move before either day is written',()=>{
  const {advanceDays,readableRevision}=require('./booking-revisions.cjs');
  assert.equal(readableRevision({}),0);
  assert.equal(readableRevision({revision:4}),4);
  for(const revision of [null,undefined,'0',false,-1,1.25,Number.MAX_SAFE_INTEGER+1])
    assert.throws(()=>readableRevision({revision}),/Invalid appointment revision/);
  const writes=[],tx={set:(...args)=>writes.push(args)};
  const day=(ref,data)=>({ref,data:()=>data});
  const start=day('old',{revision:9});
  for(const revision of [undefined,null,'2',false,1.5,-1,Number.MAX_SAFE_INTEGER]){
    assert.equal(advanceDays(tx,[start,day('new',{revision})]),false);
    assert.equal(writes.length,0);
  }
  assert.ok(advanceDays(tx,[start,day('new',undefined)]));
  assert.deepEqual(writes,[['old',{revision:10},{merge:true}],['new',{revision:1},{merge:true}]]);
});

test('import recovery requires a valid unexpired preview or a completed receipt',async()=>{
  const {restore}=require('./import-management.cjs');
  const now=1800000000000,session='01234567-89ab-4def-abcd-123456789012';
  const business={id:'test',collection:name=>({doc:id=>({name,id})})};
  const row={uid:'sample',digest:'matched',summary:{slug:'test',customers:1}};
  const check=async(pointer=session)=>restore({get:async ref=>({data:()=>ref.name==='importRecovery'?
    {session:pointer}:row})},business,'sample','matched',now);
  for(const expiresAt of [undefined,null,NaN,Infinity,'1800000000001',now,now-1,now+600001]){
    row.expiresAt=expiresAt;
    assert.equal((await check()).status,409);
  }
  row.expiresAt=now+600000;
  assert.equal((await check()).body.token,session);
  assert.equal((await check('bad/path/token')).status,409);
  row.expiresAt=now-1;
  row.approvedAt=now-10;
  row.result={approved:true,slug:'test',customers:1};
  assert.equal((await check()).body.approved,true);
  row.undoneAt=now;
  assert.equal((await check()).status,409);
});

test('approval recovery rejects changed counts, foreign receipts and incomplete saves',async()=>{
  const {restore}=require('./import-management.cjs');
  const now=1800000000000,session='01234567-89ab-4def-abcd-123456789012';
  const business={id:'test',collection:name=>({doc:id=>({name,id})})};
  for(const counts of [{customers:1,appointments:2,skipped:[4],synthetic:true},{staff:1,services:2}]){
    const summary={slug:'test',...counts,issues:[]};
    const result={approved:true,...summary};
    const check=async changes=>{
      const row={uid:'sample',digest:'matched',summary,approvedAt:now-1,result,...changes};
      return restore({get:async ref=>({data:()=>ref.name==='importRecovery'?{session}:row})},
        business,'sample','matched',now);
    };
    for(const changes of [{result:null},{result:{...result,approved:false}},{summary:null},
      {result:{...result,slug:'other'}},{result:{...result,issues:[{row:2}]}},
      {result:{...result,[Object.keys(counts)[0]]:7}},{result:{...result,token:'unexpected'}},
      {approvedAt:'invalid'},{approvedAt:0,expiresAt:now+1000},
      {approvedAt:undefined,expiresAt:now+1000},{uid:'other'},{digest:'unexpected'}]){
      assert.deepEqual(await check(changes),{status:409});
    }
    assert.deepEqual((await check({})).body,{synthetic:true,...result,recovered:true});
  }
});

test('import receipts match submitted rows even after the live catalogue changes',()=>{
  const {matchesSource}=require('./import-management.cjs');
  const rows=[{email:'one'},{email:'one',date:'2027-01-01'},{email:'two'}];
  const source={rows,skipExact:true},summary={customers:1,appointments:1,skipped:[4]};
  assert.ok(matchesSource(summary,source));
  for(const patch of [{customers:0},{appointments:2},{skipped:[3]},{skipped:[5]},{customers:3}])
    assert.equal(matchesSource({...summary,...patch},source),false);
  assert.equal(matchesSource(summary,{rows}),false);
  const catalogue={catalogue:true,rows:[{staff:'Ali',service:'Cut'},{staff:'Ali',service:'Colour'}]};
  assert.ok(matchesSource({staff:1,services:0},catalogue));
  assert.ok(matchesSource({staff:1,services:2},catalogue));
  assert.equal(matchesSource({staff:2,services:2},catalogue),false);
  assert.equal(matchesSource({staff:1,services:3},catalogue),false);
});

test('import previews cannot impersonate receipts or return unexpected fields',async()=>{
  const {restore}=require('./import-management.cjs');
  const session='01234567-89ab-4def-abcd-123456789012',now=1800000000000;
  const business={id:'test',collection:name=>({doc:id=>({name,id})})};
  async function read(summary,approved){
    const row={uid:'owner',digest:'batch',summary,expiresAt:now+60000};
    if(approved)Object.assign(row,{approvedAt:now-1,result:{...summary,approved:true}});
    return restore({get:async ref=>({data:()=>ref.name==='importRecovery'?{session}:row})},
      business,'owner','batch',now);
  }
  for(const approved of [false,true]){
    const summary={slug:'test',synthetic:true,customers:1,appointments:0,skipped:[2,401]};
    assert.equal((await read({...summary,customers:398},approved)).status,200);
    for(const patch of [{customers:399},{skipped:[3,2]},{skipped:[4]},{skipped:[402]},
      {appointments:150,skipped:Array.from({length:251},(_,i)=>i+2)}]){
      assert.deepEqual(await read({...summary,...patch},approved),{status:409});
    }
  }
  for(const counts of [{services:0,staff:1},{customers:0,appointments:1,synthetic:true,skipped:[2]}]){
    const summary={slug:'test',issues:[],...counts};
    for(const approved of [false,true]){
      assert.equal((await read(summary,approved)).status,200);
      for(const patch of [{approved:true},{slug:'other'},{synthetic:false},{token:'other'},
        {rows:['private']},{issues:[{row:2}]},{staff:0},{customers:-1},{skipped:[2,2]}]){
        assert.deepEqual(await read({...summary,...patch},approved),{status:409});
      }
    }
  }
});

test('import history and undo require owner-scoped approval and matching batch evidence',()=>{
  const {historyEntry,snapshot}=require('./import-management.cjs');
  const token='01234567-89ab-4def-abcd-123456789012',now=1800000000000;
  for(const [kind,counts,manifest,field] of [
    ['diary',{customers:1,appointments:0,synthetic:true},{contacts:[snapshot({id:'a'.repeat(64)})],visits:[]},'contacts'],
    ['catalogue',{services:0,staff:1},{services:[],staff:[snapshot({id:'staff-'+'a'.repeat(32)})]},'staff']
  ]){
    const summary={slug:'test',issues:[],...counts};
    const result={...summary,approved:true};
    const row={kind,uid:'owner',approvedAt:now-10,summary,result,manifest};
    const read=(patch={},id=token)=>historyEntry(id,{...row,...patch},'test','owner',now);
    assert.equal(read().canUndo,true);
    assert.equal(read({manifest:undefined}).canUndo,false);
    assert.equal(read({undoneAt:now,undoneBy:'owner'}).canUndo,false);
    assert.equal(read({},'other'),null);
    for(const patch of [{uid:'other'},{approvedAt:now+1},{undoneAt:now-20},{undoneAt:now,undoneBy:'other'},
      {result:{...result,extra:'private'}},{result:{...result,approved:false}},{summary:{...summary,slug:'other'}},
      {kind:'unknown'},{manifest:{...manifest,[field]:[]}},{manifest:{...manifest,[field]:[...manifest[field],...manifest[field]]}},
      {manifest:{...manifest,[field]:[{id:'bad',signature:'bad'}]}}]){
      assert.equal(read(patch),null);
    }
  }
});

test('neither preview nor approval can replay incomplete undo evidence or future approval',async()=>{
  const {restore,replayApproval}=require('./import-management.cjs');
  const session='01234567-89ab-4def-abcd-123456789012',now=1800000000000;
  const business={id:'test',collection:name=>({doc:id=>({name,id})})};
  for(const totals of [{customers:1,appointments:1},{staff:1,services:1}]){
    const summary={slug:'test',issues:[],...totals};
    const preview={uid:'sample',digest:'matched',summary,expiresAt:now+1000};
    const approved={...preview,approvedAt:now,result:{...summary,approved:true}};
    const recover=row=>restore({get:async ref=>({data:()=>ref.name==='importRecovery'?{session}:row})},
      business,'sample','matched',now);
    assert.equal((await recover(approved)).body.approved,true);
    assert.equal(replayApproval(approved,'test',false,now).status,200);
    for(const row of [preview,approved]){
      for(const patch of [{undoneAt:null},{undoneAt:0},{undoneBy:'sample'},{undoneBy:null},
        {undoneAt:now,undoneBy:'sample'},{approvedAt:now+1,result:approved.result}]){
        const broken={...row,...patch};
        assert.deepEqual(await recover(broken),{status:409});
        assert.deepEqual(replayApproval(broken,'test',false,now),{status:409});
      }
    }
  }
});

test('approval binds exact reviewed skips and counts independently of map ordering',()=>{
  const {matchesPreview}=require('./import-management.cjs');
  const summary={slug:'test',customers:1,appointments:0,issues:[],skipped:[2,4]};
  const prior={summary,fingerprint:'same'};
  assert.equal(matchesPreview(prior,'same',Object.fromEntries(Object.entries(summary).reverse())),true);
  assert.equal(matchesPreview(prior,'changed',summary),false);
  for(const patch of [{skipped:[2,3]},{customers:2},{appointments:1},{slug:'other'}]){
    assert.equal(matchesPreview(prior,'same',{...summary,...patch}),false);
  }
});

test('import approvals must fall inside the recorded preview window even on late recovery',async()=>{
  const {restore,historyEntry,replayApproval}=require('./import-management.cjs');
  const session='01234567-89ab-4def-abcd-123456789012',approvedAt=1800000000000,now=approvedAt+86400000;
  const business={id:'test',collection:name=>({doc:id=>({name,id})})};
  for(const kind of ['catalogue','diary']){
    const counts=kind==='diary'?{customers:1,appointments:0,synthetic:true}:{staff:1,services:0};
    const summary={slug:'test',issues:[],...counts};
    const row={kind,uid:'owner',digest:'batch',approvedAt,summary,result:{...summary,approved:true}};
    const tx={get:async ref=>({data:()=>ref.name==='importRecovery'?{session}:row})};
    for(const expiresAt of [approvedAt+1,approvedAt+600000,approvedAt,approvedAt-1,approvedAt+600001,null,'later']){
      row.expiresAt=expiresAt;
      const valid=expiresAt===approvedAt+1||expiresAt===approvedAt+600000;
      assert.equal(replayApproval(row,'test',false,now).status,valid?200:409);
      assert.equal((await restore(tx,business,'owner','batch',now)).status,valid?200:409);
      assert.equal(historyEntry(session,row,'test','owner',now)!==null,valid);
    }
  }
});

test('recovery and approval replay reject contradictory import manifests before returning a receipt',async()=>{
  const {restore,replayApproval,snapshot}=require('./import-management.cjs');
  const session='01234567-89ab-4def-abcd-123456789012',now=1800000000000;
  const business={id:'test',collection:name=>({doc:id=>({name,id})})};
  for(const [kind,counts,manifest,field] of [
    ['diary',{customers:1,appointments:0,synthetic:true},{contacts:[snapshot({id:'a'.repeat(64)})],visits:[]},'contacts'],
    ['catalogue',{services:0,staff:1},{services:[],staff:[snapshot({id:'staff-'+'a'.repeat(32)})]},'staff']
  ]){
    const summary={slug:'test',issues:[],...counts};
    const preview={uid:'owner',digest:'batch',summary,expiresAt:now+5000};
    const approved={...preview,kind,approvedAt:now,result:{...summary,approved:true},manifest};
    const recover=row=>restore({get:async ref=>({data:()=>ref.name==='importRecovery'?{session}:row})},
      business,'owner','batch',now);
    assert.equal((await recover(approved)).body.approved,true);
    for(const broken of [{...preview,manifest},{...preview,kind},{...approved,kind:'unknown'},
      {...approved,manifest:null},{...approved,manifest:{...manifest,[field]:[]}},
      {...approved,manifest:{...manifest,unknown:[]}},
      {...approved,manifest:{...manifest,[field]:[{...manifest[field][0],signature:'invalid'}]}}]){
      assert.deepEqual(replayApproval(broken,'test',false,now),{status:409});
      assert.deepEqual(await recover(broken),{status:409});
    }
  }
});

test('simultaneous history requests require distinct users and scoped private responses',async()=>{
  const {historySurge}=require('./shop-history-capacity.cjs');
  const sessions=Array.from({length:100},(_,i)=>({slug:'site-'+i%20,id:'receipt-'+i,
    uid:'buyer-'+i,idToken:'private-'+i,total:100+i}));
  const read=async(token,slug)=>{
    const {id,total}=sessions.find(s=>s.idToken===token);
    return {slug,history:[{id,total,status:'pending'}]};
  };
  const result=await historySurge(sessions,read);
  assert.equal(result.clientPeak,100);
  assert.equal(result.businesses,20);
  assert.equal(result.sessions,100);
  assert.doesNotMatch(JSON.stringify(result),/site-|private-|receipt-|buyer-/);
  await assert.rejects(historySurge(sessions,async(token,slug)=>{
    if(token==='private-0')assert.equal(503,200);
    if(token==='private-1')throw new TypeError(token,{cause:{code:'ECONNRESET'}});
    if(token==='private-2')throw new TypeError(token,{cause:{code:token}});
    if(token==='private-3')throw Object.assign(new Error(token),{code:'INVALID_TIMING'});
    return read(token,slug);
  }),error=>{
    assert.equal(error.code,'HISTORY_READS_100_FAILED_4_TIMEOUTS_0_HTTP_503_1_ECONNRESET_1_TRANSPORT_OR_TYPE_1_TIMING_1');
    assert.doesNotMatch(error.stack,/private-|receipt-|buyer-/);
    return true;
  });
  const {dispatchPhases,historyPhases}=require('./shop-history-capacity.cjs');
  await assert.rejects(historySurge(sessions,async(token,slug)=>{
    if(token==='private-0')dispatchPhases(0,3,2);
    if(token==='private-1')historyPhases(token,token,0,1,2);
    if(token==='private-2')throw Object.assign(new Error(token),{code:'INVALID_TIMING',phase:token});
    return read(token,slug);
  }),error=>{
    assert.equal(error.code,'HISTORY_READS_100_FAILED_3_TIMEOUTS_0_TIMING_ARRIVAL_1_TIMING_HEADER_1_TIMING_1');
    assert.doesNotMatch(error.stack,/private-|receipt-|buyer-/);
    return true;
  });
  await assert.rejects(historySurge(sessions.slice(1),read));
  await assert.rejects(historySurge([...sessions.slice(0,99),sessions[0]],read));
  await assert.rejects(historySurge(sessions.map(s=>({...s,slug:'one'})),read));
  for(const patch of [{customer:'private'},{costs:{}},{id:'other'},{total:0},{status:'cancelled'}]){
    await assert.rejects(historySurge(sessions,async(...args)=>{
      const body=await read(...args);
      Object.assign(body.history[0],patch);
      return body;
    }));
  }
});

test('profit trends reconcile UK days, prior losses, missing costs and overhead-only dates',()=>{
  const {report}=require('./financial-report.cjs');
  const order={source:'one',total:1500,status:'fulfilled',resolvedAt:Date.parse('2026-03-29T23:30Z'),
    lines:[{id:'care',price:750,quantity:2}],costs:{p_care:200}};
  const entries=[{source:'one',active:true,kind:'shop',at:order.resolvedAt,amount:1500},
    {source:'visit',active:true,kind:'appointment',at:order.resolvedAt,amount:1000,attribution:{cost:200}}];
  const expenses=[{day:'2026-03-28',amount:600},{day:'2026-03-31',amount:300},
    {day:'2026-03-30',amount:1234,voided:true}];
  const run=()=>report([order],entries,'2026-03-30','2026-03-31',expenses);
  const current=run(),series=current.comparison.profitTrend;
  assert.deepEqual(series.map(r=>[r.from,r.priorFrom,r.amount,r.prior,r.difference]),[
    ['2026-03-30','2026-03-28',2100,-600,2700],['2026-03-31','2026-03-29',-300,0,-300]]);
  assert.equal(series.reduce((n,r)=>n+r.amount,0),current.summary.beforeVat);
  assert.equal(series.reduce((n,r)=>n+r.difference,0),current.comparison.profitDrivers.beforeVat);
  delete order.costs;
  const incomplete=run().comparison.profitTrend;
  assert.equal(incomplete[0].amount,null);
  assert.equal(incomplete[0].difference,null);
  assert.equal(incomplete[1].amount,-300);
  const grouped=report([order],entries,'2026-03-30','2026-04-14',expenses).comparison.profitTrend;
  assert.equal(grouped.length,8);
  assert.equal(grouped[0].amount,null);
  assert.equal(grouped[1].amount,0);
  assert.equal(grouped.at(-1).to,'2026-04-14');
});

test('sustained Shop traffic uses 1000 distinct sessions and stops after an incomplete wave',async()=>{
  const {sustainedHistory}=require('./shop-history-capacity.cjs');
  const sessions=Array.from({length:1000},(_,i)=>({uid:'u'+i,idToken:'token-'+i,id:'order-'+i,
    slug:'site-'+i%20,total:1000+i}));
  const calls=new Set();
  let active=0,peak=0;
  async function read(token,slug){
    assert.ok(!calls.has(token));
    calls.add(token);
    peak=Math.max(peak,++active);
    await new Promise(resolve=>setImmediate(resolve));
    active--;
    const {id,total}=sessions[Number(token.slice(6))];
    return {slug,history:[{id,total,status:'pending'}]};
  }
  const metrics=await sustainedHistory(sessions,read);
  assert.equal(calls.size,1000);
  assert.equal(peak,100);
  assert.equal(metrics.waves.length,10);
  assert.doesNotMatch(JSON.stringify(metrics),/site-|token-|order-/);
  calls.clear();
  await assert.rejects(sustainedHistory([...sessions.slice(0,999),sessions[99]],read));
  assert.equal(calls.size,0);
  await assert.rejects(sustainedHistory(sessions,async(token,slug)=>{
    const body=await read(token,slug);
    if(token==='token-103')throw Error('Lost response');
    return body;
  }),/History surge failures/);
  assert.equal(active,0);
  assert.equal(calls.size,200);
});

test('paced Shop batches report completion from the common start separately from request duration',async t=>{
  const {sustainedHistory}=require('./shop-history-capacity.cjs');
  const {performance}=require('node:perf_hooks');
  let clock=0;
  t.mock.method(performance,'now',()=>clock);
  const sessions=Array.from({length:1000},(_,i)=>({uid:'buyer-'+i,idToken:'token-'+i,
    id:'order-'+i,slug:'shop-'+i%20,total:500}));
  const report=await sustainedHistory(sessions,async(token,slug)=>{
    const index=Number(token.slice(6));
    await Promise.resolve();
    // Each wave's first completion advances the synthetic clock by 20ms.
    if(index%100===0)clock+=20;
    return {slug,history:[{id:sessions[index].id,total:500,status:'pending'}]};
  });
  assert.equal(report.clientPeak,100);
  assert.equal(report.p95Ms,20);
  assert.deepEqual(report.batchCompletion,{p50Ms:100,p95Ms:200,p99Ms:200,maxMs:200});
  assert.equal(report.elapsedMs,200);
  assert.doesNotMatch(JSON.stringify(report),/buyer-|order-|token-|shop-/);
});

test('subscriber first page validates the full practice receipt during a 1000-session wave',async()=>{
  const {firstPageRead,historyRamp,sustainedHistory}=require('./shop-history-capacity.cjs');
  const sessions=Array.from({length:1000},(_,i)=>({uid:'user-'+i,idToken:'private-'+i,
    id:'row-'+i,slug:'tenant-'+i%20,total:2000+i}));
  let patch=()=>{},calls=0;
  const read=firstPageRead(async(token,slug,status,request)=>{
    calls++;
    assert.deepEqual(request,{action:'history',cursor:null});
    assert.equal(status,200);
    const {id,total}=sessions[Number(token.slice(8))];
    const page={slug,name:slug,synthetic:true,acceptingOrders:false,nextCursor:null,
      history:[{id,total,status:'pending',method:'collection',createdAt:1800000000000,resolvedAt:null,
        lines:[{id:'sample',name:'Sample',price:total,quantity:1}]}]};
    patch(page);
    return page;
  });
  const result=await historyRamp(sessions,read,false,true);
  assert.equal(calls,1000);
  assert.equal(result.steps[0].clientPeak,1000);
  const paced=await sustainedHistory(sessions,read);
  assert.equal(calls,2000);
  assert.equal(paced.clientPeak,100);
  assert.equal(paced.waves.length,10);
  // A malformed page must prevent the next wave from starting.
  patch=page=>{if(page.history[0].id==='row-247')page.nextCursor='unexpected';};
  await assert.rejects(sustainedHistory(sessions,read),/History surge failures/);
  assert.equal(calls,2300);
  for(patch of [p=>delete p.nextCursor,p=>p.nextCursor='private',p=>p.acceptingOrders=true,
    p=>p.history[0].lines[0].cost=1,p=>p.history[0].lines[0].price++,p=>p.customer='private']){
    await assert.rejects(read('private-0','tenant-0',200));
  }
});

test('early routes switch each shopper once and stop after a mismatched reply',async()=>{
  const {compareEarlyRoutes}=require('./shop-history-capacity.cjs');
  const sessions=Array.from({length:100},(_,i)=>({uid:'buyer-'+i,idToken:'token-'+i,
    slug:'shop-'+i%20,id:'order-'+i,total:500}));
  const calls=new Map();
  const request=async(token,slug,status,capture,direct)=>{
    const prior=calls.get(token)??[];
    calls.set(token,[...prior,direct]);
    const wait=direct?5:95;
    capture({clientDispatch:1,dispatchToHandler:wait,beforeHandler:1+wait,
      handler:2,shop:1,afterHandlerToHeaders:1,body:1,outside:wait+3});
    return {slug,history:[{id:'order-'+token.slice(6),total:500,status:'pending'}]};
  };
  const waves=await compareEarlyRoutes(sessions,request);
  assert.equal(waves.length,2);
  for(const wave of waves){
    assert.equal(wave.hosting.p95Ms,100);
    assert.equal(wave.functions.p95Ms,10);
    assert.equal(wave.hosting.tail.dispatchToHandler,95);
  }
  for(const {idToken} of sessions)assert.deepEqual(calls.get(idToken).sort(),[false,true]);
  assert.doesNotMatch(JSON.stringify(waves),/buyer-|order-|token-|shop-/);
  let count=0;
  await assert.rejects(compareEarlyRoutes(sessions,async(...args)=>{
    count++;
    const receipt=await request(...args);
    if(args[0]==='token-2')receipt.history[0].id='wrong';
    return receipt;
  }),/History surge failures/);
  assert.equal(count,100);
});

test('history tail measures the same slow requests across phases without leaking samples',async()=>{
  const {historyRamp,sustainedHistory}=require('./shop-history-capacity.cjs');
  const sessions=Array.from({length:1000},(_,i)=>({uid:'user-'+i,idToken:'private-'+i,
    id:'row-'+i,slug:'tenant-'+i%20,total:2000+i}));
  const read=async(token,slug,status,capture)=>{
    const i=Number(token.slice(8)),{id,total}=sessions[i];
    // The largest handler times belong to quicker requests outside the tail.
    const slow=i%20===0,handler=slow?10:80,dispatchToHandler=slow?85:5;
    capture({handler,shop:handler/2,clientDispatch:2,dispatchToHandler,
      beforeHandler:2+dispatchToHandler,afterHandlerToHeaders:2,body:1,
      outside:dispatchToHandler+5,privateLabel:token});
    return {slug,history:[{id,total,status:'pending'}]};
  };
  const ramp=await historyRamp(sessions,read,true);
  for(const step of ramp.steps){
    assert.deepEqual(step.timing.slowestFivePercent,{count:step.sessions/20,meanMs:100,
      clientDispatch:2,dispatchToHandler:85,handler:10,afterHandlerToHeaders:2,body:1});
    assert.equal(step.timing.handler.p95Ms,80);
  }
  assert.ok(!JSON.stringify(ramp).includes('private-'));
  const paced=await sustainedHistory(sessions,read,true);
  assert.deepEqual(paced.slowestFivePercent,ramp.steps.at(-1).timing.slowestFivePercent);
  assert.ok(!JSON.stringify(paced).includes('private-'));
  // Keep the same five slow requests for each group's phase breakdown.
  const separated=await sustainedHistory(sessions,async(token,slug,status,capture)=>
    read(token,slug,status,sample=>{
      const extra=Math.floor(Number(token.slice(8))/100)*10;
      capture({...sample,outside:sample.outside+extra,beforeHandler:sample.beforeHandler+extra,
        dispatchToHandler:sample.dispatchToHandler+extra});
    }),true);
  for(const [i,wave] of separated.waves.entries()){
    assert.deepEqual(wave.slowestFivePercent,{count:5,meanMs:100+i*10,
      clientDispatch:2,dispatchToHandler:85+i*10,handler:10,afterHandlerToHeaders:2,body:1});
  }
  assert.ok(!JSON.stringify(separated).includes('private-'));
  // Two samples for one shopper must not compensate for a missing neighbour.
  for(const [measure,firstSize] of [[historyRamp,200],[sustainedHistory,100]])for(const broken of ['duplicate','invalid']){
    let calls=0;
    await assert.rejects(measure(sessions,async(token,slug,status,capture)=>{
      calls++;
      return read(token,slug,status,sample=>{
        if(broken==='duplicate'){
          if(token==='private-1')return;
          if(token==='private-0')capture(sample);
        }else if(token==='private-1')sample.body=-1;
        capture(sample);
      });
    },true),error=>{
      assert.ok(error.code.includes(broken==='duplicate'?'TIMING_COUNT_2':'TIMING_SAMPLE_1'));
      assert.ok(!error.code.includes('private-'));
      return true;
    });
    assert.equal(calls,firstSize);
  }
});

test('authenticated history ramp stops at the first failed step and drains in-flight reads',async()=>{
  const {historyRamp}=require('./shop-history-capacity.cjs');
  const sessions=Array.from({length:1000},(_,i)=>({uid:'user-'+i,idToken:'private-'+i,id:'row-'+i,
    slug:'tenant-'+i%20,total:2000+i}));
  let calls=0,active=0,peak=0;
  async function read(token,slug){
    calls++;
    peak=Math.max(peak,++active);
    await new Promise(resolve=>setImmediate(resolve));
    active--;
    const {id,total}=sessions[Number(token.slice(8))];
    return {slug,history:[{id,total,status:'pending'}]};
  }
  const ramp=await historyRamp(sessions,read);
  assert.deepEqual(ramp.steps.map(s=>s.clientPeak),[200,500,1000]);
  assert.equal(calls,1700);
  assert.equal(peak,1000);
  assert.doesNotMatch(JSON.stringify(ramp),/private-|user-|row-|tenant-/);
  calls=peak=0;
  const repeat=await historyRamp(sessions,read,false,true);
  assert.deepEqual(repeat.steps.map(s=>s.clientPeak),[1000]);
  assert.equal(calls,1000);
  assert.equal(active,0);
  calls=peak=0;
  await assert.rejects(historyRamp(sessions,async(token,slug)=>{
    const result=await read(token,slug);
    if(token==='private-270')throw Error('private-270');
    return result;
  }),error=>error.message.includes('History surge failures')&&!error.message.includes('private-270'));
  assert.equal(peak,500);
  assert.equal(calls,700);
  assert.equal(active,0);
});

test('history timing separates handler work from elapsed time and rejects incomplete evidence',()=>{
  const {historyTiming}=require('./shop-history-capacity.cjs');
  assert.deepEqual(historyTiming('handler;dur=12.25, shop;dur=10.75',18.5),
    {handler:12.25,shop:10.75,outside:6.25});
  for(const header of [null,'handler;dur=1','handler;dur=2, shop;dur=3',
    'handler;dur=20, shop;dur=10','handler;dur=NaN, shop;dur=0','handler;dur=2, shop;dur=-1']){
    assert.throws(()=>historyTiming(header,18.5));
  }
});

test('same-host latency split rejects absent clocks and impossible phase ordering',()=>{
  const {historyPhases}=require('./shop-history-capacity.cjs');
  const origin=1800000000000;
  const split=(stamp,headers=30,end=32)=>historyPhases('handler;dur=10, shop;dur=4',
    stamp,origin,origin+headers,origin+end);
  assert.deepEqual(split('1800000000012.000'),{
    handler:10,shop:4,outside:22,beforeHandler:12,afterHandlerToHeaders:8,body:2
  });
  for(const stamp of [null,'','invalid','1799999999999.000','1800000000021.000']){
    assert.throws(()=>split(stamp));
  }
  assert.throws(()=>split('1800000000012.000',33));
  const {entryStamp}=require('./history-clock.cjs');
  // A newly started host can have just a few milliseconds of uptime.
  const phases=historyPhases('handler;dur=5, shop;dur=3',entryStamp(14.125),10,20,21);
  assert.equal(phases.beforeHandler,4.125);
  assert.equal(phases.afterHandlerToHeaders,0.875);
});

test('dispatch clock pairs overlapping requests and rejects missing or ambiguous sends',async()=>{
  const {dispatchPhases,withDispatchClock}=require('./shop-history-capacity.cjs');
  const {channel}=require('node:diagnostics_channel');
  const create=channel('undici:request:create'),send=channel('undici:client:sendHeaders');
  assert.deepEqual(dispatchPhases(10,14,25),{clientDispatch:4,dispatchToHandler:11});
  for(const stamp of [undefined,NaN,Infinity,9,26])assert.throws(()=>dispatchPhases(10,stamp,25));
  // Emulator client and handler must use the same host monotonic clock.
  // Different process epoch estimates can invert two adjacent phases.
  const beforeDispatch=Number(process.hrtime.bigint())/1e6;
  const results=await withDispatchClock(async clock=>{
    const first={},second={};
    let finish;
    const slow=clock(()=>new Promise(resolve=>{
      create.publish({request:first});
      finish=resolve;
    }));
    const fast=await clock(()=>{
      create.publish({request:second});
      send.publish({request:second});
      return 2;
    });
    send.publish({request:first});
    finish(1);
    return [await slow,fast];
  });
  assert.deepEqual(results.map(r=>r.response),[1,2]);
  const afterDispatch=Number(process.hrtime.bigint())/1e6;
  assert.ok(results[0].dispatch>=results[1].dispatch);
  for(const {dispatch} of results)assert.ok(dispatch>=beforeDispatch&&dispatch<=afterDispatch);
  for(const count of [0,2]){
    await assert.rejects(withDispatchClock(clock=>clock(()=>{
      const request={};
      create.publish({request});
      for(let i=0;i<count;i++)send.publish({request});
    })),/Expected one HTTP dispatch/);
  }
});

test('Refund approval and queue must follow the original request even when both audit copies agree',async()=>{
  const {approvedAmount,ReturnEvidenceError}=require('./return-evidence.cjs');
  const read=(requestedAt,reviewedAt,queuedAt,timeline={})=>{
    const returnCase={kind:'return',status:'approved',requestedAt,reviewedAt,queuedAt};
    const doc={data:()=>({...timeline,customer:'buyer',lines:[{price:500,quantity:2}],total:1000,returnCase}),
      ref:{collection:()=>({doc:id=>id})}};
    const audit={
      request:{actor:'buyer',at:requestedAt,kind:'return',status:'requested'},
      decision:{actor:'owner',at:reviewedAt,kind:'return',status:'approved'},
      queueRefund:{actor:'owner',at:queuedAt,amount:1000,action:'queueRefund'}
    };
    return approvedAmount({getAll:(...ids)=>ids.map(id=>({data:()=>audit[id]}))},doc,'owner');
  };
  assert.equal(await read(1,2,3),1000);
  assert.equal(await read(2,2,2),1000);
  assert.equal(await read(4,5,6,{createdAt:1,preparingAt:2,readyAt:3,resolvedAt:4}),1000);
  for(const timeline of [{resolvedAt:5},{createdAt:5},{readyAt:5},{preparingAt:5},
    {createdAt:2,resolvedAt:1},{preparingAt:3,readyAt:2},{readyAt:4,resolvedAt:3},
    {createdAt:0},{resolvedAt:'3'}]){
    await assert.rejects(read(4,5,6,timeline),ReturnEvidenceError);
  }
  const invalid=8640000000000001;
  for(const times of [[3,2,4],[1,3,2],[1,2,invalid],[1,invalid,invalid],[invalid,invalid,invalid]]){
    await assert.rejects(read(...times),ReturnEvidenceError);
  }
});

test('attendance and deposit revisions stop before unsafe audit writes',async t=>{
  // Exercise the actual transaction callback with private synthetic snapshots only.
  assert.equal(process.env.GCLOUD_PROJECT,'demo-boustio-backend');
  assert.equal(process.env.FIRESTORE_EMULATOR_HOST,'127.0.0.1:8080');
  const previous=process.env.FUNCTIONS_EMULATOR;
  process.env.FUNCTIONS_EMULATOR='true';
  t.after(()=>{if(previous===undefined)delete process.env.FUNCTIONS_EMULATOR;else process.env.FUNCTIONS_EMULATOR=previous;});
  const {manual}=require('./manual-payments.cjs');
  const {startTrial}=require('../commercial/subscription-lifecycle.cjs');
  const hash=s=>require('node:crypto').createHash('sha256').update(s).digest('hex');
  const uid='receipt-owner',slug='test-'+hash(uid).slice(0,32);
  const actor={uid,firebase:{sign_in_provider:'password'}};
  const {attendanceKey}=require('./manual-payments.cjs');
  const visit={id:'past',createTime:{toMillis:()=>1000},data:()=>({
    date:'2020-01-02',start:'10:00',end:'10:30',status:'confirmed',synthetic:true
  })};
  const key=attendanceKey(slug,visit);
  const writes=[];
  let stored;
  const ref=id=>({id,doc:ref,collection:ref,limit:()=>id});
  const db={collection:ref,runTransaction:fn=>fn({
    getAll:()=>[{data:()=>({syntheticOwner:uid,business:{slug,acceptingBookings:false}})},
      {data:()=>startTrial(null,slug,Date.now()-1000)}],
    get:r=>typeof r==='string'?(r==='appointments'?{size:1,docs:[visit]}:{size:0,docs:[]}):
      {exists:stored!==undefined,data:()=>stored},
    create:(r,row)=>writes.push(['audit',r.id,row.version]),
    set:(r,row)=>writes.push(['current',r.id,row.version])
  })};
  const limit=Number.MAX_SAFE_INTEGER;
  for(const change of [{action:'setDeposit',percent:30},{action:'attendance',key,outcome:'missed'}]){
    const send=version=>manual(db,actor,{slug,...change,version});
    const row=change.key?{outcome:'attended'}:{percent:25};
    writes.length=0;
    stored={...row,version:limit};
    assert.equal((await send(limit)).status,409);
    if(change.key){
      for(const version of [null,undefined,0]){
        stored={...row,version};
        assert.equal((await send(0)).status,409);
      }
    }
    assert.equal(writes.length,0);
    for(const version of [0,limit-1]){
      writes.length=0;
      stored=version?{...row,version}:undefined;
      assert.equal((await send(version)).status,200);
      assert.deepEqual(writes.sort(),[['audit',String(version+1),version+1],
        ['current',change.key??'deposit',version+1]]);
    }
  }
});

test('unusable input VAT stays unknown without losing expense and pre-VAT comparisons',()=>{
  const {report}=require('./financial-report.cjs');
  const prior={day:'2026-11-30',amount:600,input:100};
  const expense={day:'2026-12-01',amount:900};
  const run=(row,vat='20')=>report([],[],'2026-12-01','2026-12-01',
    [prior,row,{...expense,input:0,amount:100}],vat);
  for(const row of [expense,...[null,'100',-1,901,0.5,NaN].map(input=>({...expense,input}))]){
    const r=run(row);
    assert.equal(r.summary.input,null);
    assert.equal(r.summary.balance,null);
    assert.equal(r.summary.net,null);
    assert.equal(r.monthly[0].net,null);
    assert.equal(r.summary.beforeVat,-1000);
    assert.equal(r.comparison.profitDrivers.beforeVat,-400);
    const change=r.comparison.changes.find(c=>c.key==='net');
    assert.deepEqual([change.prior,change.value,change.difference,change.percent],[-500,null,null,null]);
    assert.equal(run(row,'none').summary.net,-1000);
  }
  assert.equal(run({...expense,input:0}).summary.net,-1000);
  assert.equal(run({...expense,input:150}).summary.net,-850);
});

test('import recovery counts only first occurrences that can create a contact',async()=>{
  const {matchesSource,restore}=require('./import-management.cjs');
  const contact={email:'one@example.test'},visit={...contact,date:'2027-02-01'};
  const other={...visit,email:'two@example.test'};
  const source={rows:[contact,visit,other,{...other,date:'2027-02-02'}],skipExact:true};
  const summary={slug:'test',customers:1,appointments:3,skipped:[2]};
  assert.ok(matchesSource(summary,source));
  assert.ok(matchesSource({...summary,customers:0},source));
  assert.equal(matchesSource({...summary,customers:2},source),false);
  assert.equal(matchesSource({customers:1,appointments:1},{rows:[visit,contact]}),false);
  assert.ok(matchesSource({customers:1,appointments:1,skipped:[3]},
    {rows:[visit,contact],skipExact:true}));
  assert.ok(matchesSource({customers:1,appointments:1,skipped:[4]},
    {rows:[contact,visit,contact],skipExact:true}));
  const session='01234567-89ab-4def-abcd-123456789012',now=1800000000000;
  const business={id:'test',collection:name=>({doc:id=>({name,id})})};
  const row={uid:'sample',digest:'matched',summary:{...summary,customers:2},expiresAt:now+5000};
  const check=()=>restore({get:async ref=>({data:()=>ref.name==='importRecovery'?
    {session}:row})},business,'sample','matched',now,source);
  assert.equal((await check()).status,409);
  row.summary=summary;
  assert.equal((await check()).body.token,session);
});

test('Shop retains checkout recovery at the final safe inventory revision',async t=>{
  // Exercise the actual transaction callback with private synthetic snapshots only.
  assert.equal(process.env.GCLOUD_PROJECT,'demo-boustio-backend');
  assert.equal(process.env.FIRESTORE_EMULATOR_HOST,'127.0.0.1:8080');
  const previous=process.env.FUNCTIONS_EMULATOR;
  process.env.FUNCTIONS_EMULATOR='true';
  t.after(()=>{if(previous===undefined)delete process.env.FUNCTIONS_EMULATOR;else process.env.FUNCTIONS_EMULATOR=previous;});
  const {access}=require('./subscriber-shop.cjs');
  const {startTrial}=require('../commercial/subscription-lifecycle.cjs');
  const hash=s=>require('node:crypto').createHash('sha256').update(s).digest('hex');
  const uid='shop-owner',slug='test-'+hash(uid).slice(0,32);
  const actor={uid,firebase:{sign_in_provider:'password'}};
  const buyer={...actor,uid:'buyer'};
  const limit=Number.MAX_SAFE_INTEGER;
  const product={id:'care',name:'Conditioner',description:'Care',price:2500,stock:3,visible:true};
  const shop={synthetic:true,business:slug,owner:uid,revision:limit-1,listed:true,products:[product]};
  const rows=new Map([[slug,{syntheticOwner:uid,business:{slug,acceptingBookings:false,published:true}}],
    ['subscription',startTrial(null,slug,Date.now()-1000)],['shop',shop]]);
  const ref=id=>({id,collection:ref,doc:ref});
  const get=r=>({data:()=>structuredClone(rows.get(r.id))});
  const writes=[];
  const db={collection:ref,runTransaction:fn=>fn({get,getAll:(...refs)=>refs.map(get),
    create:(r,value)=>{writes.push(r.id);rows.set(r.id,value);},
    update:(r,value)=>{writes.push(r.id);Object.assign(rows.get(r.id),value);}
  })};
  const checkout={slug,action:'checkout',key:require('node:crypto').randomUUID(),
    items:[{id:'care',quantity:1,price:2500}]};
  const send=patch=>access(db,{...checkout,...patch},buyer);
  const saved=await send({});
  assert.equal(saved.status,200);
  const original=rows.get(saved.body.id);
  // A restored copy of an identical basket under another key must not
  // confirm that second checkout or consume another unit of stock.
  const secondKey=require('node:crypto').randomUUID();
  const secondId=hash(JSON.stringify([buyer.uid,secondKey]));
  const recorded=writes.slice();
  rows.set(secondId,structuredClone(original));
  for(const action of ['checkOrder','checkout']){
    assert.equal((await send({key:secondKey,action})).status,409);
  }
  rows.delete(secondId);
  assert.equal(original.checkoutSource,hash(slug+':order:'+saved.body.id));
  assert.equal(Object.hasOwn(saved.body,'checkoutSource'),false);
  const foreign={...original,checkoutSource:hash('another-shop:order:'+saved.body.id)};
  rows.set(saved.body.id,foreign);
  assert.equal((await send({action:'checkOrder'})).status,409);
  assert.equal((await send({})).status,409);
  const legacy={...original};
  delete legacy.checkoutSource;
  rows.set(saved.body.id,legacy);
  assert.deepEqual(await send({action:'checkOrder'}),saved);
  rows.set(saved.body.id,original);
  assert.equal((await send({key:secondKey,action:'checkOrder'})).body.found,false);
  assert.deepEqual(writes,recorded);
  assert.equal(shop.products[0].stock,2);
  assert.deepEqual(await send({action:'checkOrder'}),saved);
  for(const patch of [{createdAt:0},{readyAt:original.createdAt},{resolvedAt:original.createdAt},
    {returnCase:{status:'requested'}},{lines:[{...original.lines[0],name:''}]}]){
    rows.set(saved.body.id,{...original,...patch});
    assert.equal((await send({})).status,409);
    assert.equal((await send({action:'checkOrder'})).status,409);
  }
  const at=original.createdAt;
  const approved={kind:'return',status:'approved',requestedAt:at,reviewedAt:at,queuedAt:at};
  const confirmed={...approved,refundAt:at,refundStatus:'confirmed'};
  const replay=async(returnCase,status)=>{
    rows.set(saved.body.id,{...original,status:'fulfilled',resolvedAt:at,returnCase});
    assert.equal((await send({action:'checkOrder'})).status,status);
    assert.equal((await send({})).status,status);
  };
  for(const change of [{requestedAt:at-1},{reviewedAt:at+1},{status:'declined'},
    {status:'requested'},{queuedAt:at+1},{refundAt:0},{refundAttempt:-1},
    {refundStatus:'unknown'},{retryRequestedAt:at},{kind:'refund',restockedAt:at}]){
    await replay({...confirmed,...change},409);
  }
  await replay({...approved,refundStatus:'confirmed'},409);
  await replay({...approved,refundAt:at},409);
  await replay(confirmed,200);
  await replay({...approved,refundAttempt:2},200);
  await replay({...confirmed,refundStatus:'failed',retryRequestedAt:at},200);
  rows.set(saved.body.id,original);
  assert.equal(shop.revision,limit);
  assert.equal(rows.get(String(limit)).revision,limit);
  assert.deepEqual(await send({}),saved);
  assert.deepEqual(await send({action:'checkOrder'}),saved);
  const key=require('node:crypto').randomUUID();
  assert.equal((await send({key,action:'checkOrder'})).body.found,false);
  assert.equal((await send({key})).status,409);
  assert.equal(shop.products[0].stock,2);
  assert.deepEqual(writes,[String(limit),saved.body.id,'shop']);
});


test('catalogue recovery and undo eligibility require the reviewed manifest when its fingerprint exists',async()=>{
  const {restore,replayApproval,historyEntry,snapshot}=require('./import-management.cjs');
  const session='01234567-89ab-4def-abcd-123456789012',now=1800000000000;
  const business={id:'test',collection:name=>({doc:id=>({name,id})})};
  const summary={slug:'test',issues:[],services:1,staff:1};
  const manifest={services:[snapshot({id:'service-'+'a'.repeat(32)})],
    staff:[snapshot({id:'staff-'+'b'.repeat(32)})]};
  const row={uid:'owner',digest:'batch',summary,kind:'catalogue',approvedAt:now,
    result:{...summary,approved:true},manifest,fingerprint:snapshot(manifest).signature};
  const recover=value=>restore({get:async ref=>({data:()=>ref.name==='importRecovery'?{session}:value})},
    business,'owner','batch',now);
  assert.equal((await recover(row)).body.approved,true);
  assert.equal(historyEntry(session,row,'test','owner',now).canUndo,true);
  const missing={...row};
  delete missing.manifest;
  assert.deepEqual(await recover(missing),{status:409});
  assert.deepEqual(replayApproval(missing,'test',false,now,session),{status:409});
  assert.equal(historyEntry(session,missing,'test','owner',now),null);
  // Older entries without snapshot evidence remain readable but cannot be undone.
  const legacy={...missing};
  delete legacy.fingerprint;
  assert.equal((await recover(legacy)).body.approved,true);
  assert.equal(historyEntry(session,legacy,'test','owner',now).canUndo,false);
  for(const patch of [{fingerprint:null},{fingerprint:'0'.repeat(64)},
    {manifest:{...manifest,staff:[snapshot({id:'staff-'+'d'.repeat(32)})]}},
    {manifest:{...manifest,services:[{...manifest.services[0],signature:'e'.repeat(64)}]}}]){
    const changed={...row,...patch};
    assert.deepEqual(await recover(changed),{status:409});
    assert.deepEqual(replayApproval(changed,'test',false,now),{status:409});
    assert.equal(historyEntry(session,changed,'test','owner',now),null);
  }
});

test('diary recovery checks saved contact identity, details and batch against the mapped file',async()=>{
  const {snapshot,restore,matchesSource}=require('./import-management.cjs');
  const session='01234567-89ab-4def-abcd-123456789012',now=1800000000000;
  const business={id:'test',collection:name=>({doc:id=>({name,id})})};
  const person={name:'Sample',email:'one@example.test',phone:'07700900001',notes:'Test',preferredName:'Sam'};
  const rows=[person,{...person,email:'two@example.test',phone:'07700900002',date:'2027-02-02'}];
  const summary={slug:'test',synthetic:true,issues:[],customers:1,appointments:1};
  const contact=(row,batch=session)=>snapshot({...row,synthetic:true,batch,
    id:require('node:crypto').createHash('sha256').update('test:contact:'+row.email).digest('hex')});
  const visit=snapshot({id:'synthetic-'+'a'.repeat(64)});
  const check=async(saved,expected)=>{
    const manifest={contacts:[saved],visits:[visit]};
    const row={uid:'owner',digest:'batch',kind:'diary',approvedAt:now,summary,result:{...summary,approved:true},manifest};
    assert.equal(matchesSource(summary,{rows,session,manifest}),expected===200);
    const response=await restore({get:async ref=>({data:()=>ref.name==='importRecovery'?{session}:row})},
      business,'owner','batch',now,{rows});
    assert.equal(response.status,expected);
  };
  await check(contact(person),200);
  await check(contact({...person,notes:'Different'}),409);
  await check(contact(person,'other-batch'),409);
  const {date,...other}=rows[1];
  await check(contact(other),409);
  await check(contact({...person,email:'foreign@example.test'}),409);
});

test('Diary receipt recovery and undo require the exact ordered visits reviewed for this session',async()=>{
  const {snapshot,restore,historyEntry,replayApproval}=require('./import-management.cjs');
  const session='01234567-89ab-4def-abcd-123456789012',now=1800000000000;
  const business={id:'test',collection:name=>({doc:id=>({name,id})})};
  const rows=['2027-02-02','2027-02-03'].map(date=>({date,email:'one@example.test'}));
  const summary={slug:'test',synthetic:true,issues:[],customers:0,appointments:2};
  const visits=['a','b'].map(c=>snapshot({id:'synthetic-'+c.repeat(64),batch:session}));
  const manifest={contacts:[],visits};
  const fingerprint='diary-v2:'+snapshot([session,'owner','batch',summary,manifest]).signature;
  const approved={manifestVersion:2,uid:'owner',digest:'batch',kind:'diary',approvedAt:now,summary,
    result:{...summary,approved:true},manifest,fingerprint};
  const check=async(patch,status,token=session)=>{
    const row={...approved,...patch};
    const response=await restore({get:async ref=>({data:()=>ref.name==='importRecovery'?{session:token}:row})},
      business,'owner','batch',now,{rows});
    assert.equal(response.status,status);
    assert.equal(replayApproval(row,'test',false,now,token).status,status);
    assert.equal(!!historyEntry(token,row,'test','owner',now)?.canUndo,status===200);
  };
  await check({manifest:{visits,contacts:[]}},200);
  await check({manifest:{contacts:[],visits:[...visits].reverse()}},409);
  await check({manifest:{contacts:[],visits:[visits[0],{...visits[1],signature:'c'.repeat(64)}]}},409);
  await check({manifest:undefined},409);
  await check({},409,'01234567-89ab-4def-abcd-123456789013');
  await check({fingerprint:'a'.repeat(64)},409);
  await check({manifestVersion:3},409);
  delete approved.fingerprint;
  await check({},409);
  delete approved.manifestVersion;
  await check({fingerprint:'a'.repeat(64)},200); // Legacy preview hash.
});

test('Recovery rejects a copied staged preview or changed totals before returning a token',async()=>{
  const {restore,snapshot,replayApproval}=require('./import-management.cjs');
  const token='01234567-89ab-4def-abcd-123456789012',now=1800000000000;
  const business={id:'test',collection:name=>({doc:id=>({name,id})})};
  const rows=[{email:'sample@example.test',date:'2027-02-02'}];
  const summary={slug:'test',synthetic:true,issues:[],customers:1,appointments:1};
  const preview={uid:'owner',digest:'stage-one',fingerprint:'diary-v2:'+'1'.repeat(64),summary,expiresAt:now+1000};
  const row={...preview,previewDigest:snapshot([token,preview]).signature};
  const read=async(patch,session=token)=>{
    const value={...row,...patch};
    return restore({get:async ref=>({data:()=>ref.name==='importRecovery'?{session}:value})},
      business,'owner',value.digest,now,{rows});
  };
  assert.equal((await read({})).body.token,token);
  assert.equal((await read({},'01234567-89ab-4def-abcd-123456789013')).status,409);
  for(const patch of [{summary:{...summary,customers:0}},{digest:'stage-two'},
    {fingerprint:'diary-v2:'+'2'.repeat(64)},{expiresAt:now+2000},{previewDigest:null}]){
    assert.equal((await read(patch)).status,409);
    assert.equal(replayApproval({...row,...patch},'test',false,now,token).status,409);
  }
});

test('A refund must match the checkout method and ordered basket even when totals agree',async()=>{
  const {approvedAmount,ReturnEvidenceError}=require('./return-evidence.cjs');
  const lines=[{id:'care',price:500,quantity:2},{id:'oil',price:1000,quantity:1}];
  const order={customer:'buyer',method:'collection',lines,total:2000,
    signature:JSON.stringify(['collection',[['care',2,500],['oil',1,1000]]]),
    returnCase:{kind:'refund',status:'approved',requestedAt:1,reviewedAt:2,queuedAt:3}};
  const audit={request:{actor:'buyer',kind:'refund',status:'requested',at:1},
    decision:{actor:'owner',kind:'refund',status:'approved',at:2},
    queueRefund:{actor:'owner',action:'queueRefund',amount:2000,at:3}};
  const read=patch=>approvedAmount({getAll:(...ids)=>ids.map(id=>({data:()=>audit[id]}))},
    {data:()=>({...order,...patch}),ref:{collection:()=>({doc:id=>id})}},'owner');
  assert.equal(await read({}),2000);
  for(const patch of [{signature:null},{method:'delivery'},{lines:[...lines].reverse()},
    {lines:[{...lines[0],quantity:1,price:1000},lines[1]]},{lines:[lines[1],lines[1]]}]){
    await assert.rejects(read(patch),ReturnEvidenceError);
  }
});

test('A late failure for a different operation cannot authorise another Shop refund',async()=>{
  const {processQueuedRefund,retryShopRefund}=require('./shop-reconciliation.cjs');
  const {startTrial}=require('../commercial/subscription-lifecycle.cjs');
  const hash=s=>require('node:crypto').createHash('sha256').update(s).digest('hex');
  const uid='retry-owner',slug='test-'+hash(uid).slice(0,32),id='a'.repeat(64);
  const source=hash(slug+':order:'+id),at=Date.now()-1000;
  const key=hash(JSON.stringify(['refund',hash(JSON.stringify([slug,'connect',source])),'shop-return-2']));
  const item={status:'approved',kind:'refund',requestedAt:at,reviewedAt:at,queuedAt:at,
    refundStatus:'failed',refundAt:at,retryRequestedAt:at};
  const data={
    [slug]:{syntheticOwner:uid,business:{slug,acceptingBookings:false}},
    subscription:startTrial(null,slug,at),
    [id]:{customer:'buyer',total:500,lines:[{id:'care',quantity:1,price:500}],status:'fulfilled',returnCase:item},
    request:{actor:'buyer',at,kind:'refund',status:'requested'},
    decision:{actor:uid,at,kind:'refund',status:'approved'},
    queueRefund:{actor:uid,at,action:'queueRefund',amount:500},
    refundResult:{actor:uid,at,amount:500,requestKey:key,refundStatus:'failed'},
    'requestRetry-1':{actor:uid,at,amount:500}
  };
  const ref=id=>({id,collection:ref,doc:ref});
  const get=r=>({ref:r,exists:!!data[r.id],data:()=>data[r.id]});
  let writes=0;
  const tx={get,getAll:(...refs)=>refs.map(get),create:()=>writes++,update:()=>writes++};
  const db={collection:ref,runTransaction:callback=>callback(tx)};
  const auth={verifyIdToken:()=>({uid,firebase:{sign_in_provider:'password'}})};
  const simulation={
    reconcileShop:()=>({source,review:'paid',paidMinor:500,refundedMinor:0}),
    report:()=>({history:[{id:source,requestKey:key,at,status:'refund_failed',amountMinor:500}]}),
    refund:()=>assert.fail('Unexpected refund')
  };
  const args=[db,auth,simulation,'fixture',slug,id];
  await assert.rejects(retryShopRefund(...args,1),/Refund outcome/);
  await assert.rejects(processQueuedRefund(...args),/Refund outcome/);
  assert.equal(writes,0);
});

test('Shop catalogue limits and maximum baskets survive 1000 isolated checkouts, cancellations and replays',async t=>{
  assert.equal(process.env.GCLOUD_PROJECT,'demo-boustio-backend');
  assert.equal(process.env.FIRESTORE_EMULATOR_HOST,'127.0.0.1:8080');
  const previous=process.env.FUNCTIONS_EMULATOR;
  process.env.FUNCTIONS_EMULATOR='true';
  t.after(()=>{if(previous===undefined)delete process.env.FUNCTIONS_EMULATOR;else process.env.FUNCTIONS_EMULATOR=previous;});
  const {access}=require('./subscriber-shop.cjs');
  const {startTrial}=require('../commercial/subscription-lifecycle.cjs');
  const {createHash,randomUUID}=require('node:crypto');
  const actor=uid=>({uid,firebase:{sign_in_provider:'password'}});
  // Exercise the actual handler sequentially against private in-memory snapshots.
  // This checks arithmetic and idempotency, not concurrent Firestore throughput.
  const orders=new Set();
  for(let n=0;n<20;n++){
    const owner=actor('capacity-owner-'+n);
    const slug='test-'+createHash('sha256').update(owner.uid).digest('hex').slice(0,32);
    const products=Array.from({length:200},(_,i)=>({id:'sku-'+i,name:'Item '+i,description:'',
      price:99999999,visible:true,stock:i<180?9999:4950}));
    const shop={owner:owner.uid,business:slug,synthetic:true,revision:0,listed:true,products};
    const rows=new Map([[slug,{syntheticOwner:owner.uid,business:{slug,published:true,acceptingBookings:false}}],
      ['subscription',startTrial(null,slug,Date.now()-1000)],['shop',shop]]);
    const ref=id=>({id,collection:ref,doc:ref,where:()=>({pending:true}),
      orderBy:()=>({limit:()=>({movements:true})}),create:async()=>({writeTime:1}),delete:async()=>{}});
    const snapshot=id=>({id,data:()=>structuredClone(rows.get(id))});
    const get=r=>{
      if(r.movements)return {docs:[...rows].filter(([,o])=>o.changes).slice(-50).reverse().map(([id])=>snapshot(id))};
      if(r.pending||r.id==='practiceOrders')return {docs:[...rows].filter(([,o])=>
        o.status==='pending'||(!r.pending&&o.status==='cancelled')).map(([id])=>snapshot(id))};
      return snapshot(r.id);
    };
    let writes=0;
    const db={collection:ref,runTransaction:fn=>fn({get,getAll:(...refs)=>refs.map(get),
      create:(r,value)=>{assert.ok(!rows.has(r.id));rows.set(r.id,value);writes++;},
      update:(r,value)=>{Object.assign(rows.get(r.id),value);writes++;}
    })};
    const items=products.slice(-20).map(({id,price})=>({id,price,quantity:99}));
    const basket={slug,action:'checkout',key:randomUUID(),items};
    if(n===0){
      for(const invalid of [[...products.slice(0,-1),products[180]],[...products,{...products[0],id:'extra'}]]){
        shop.products=invalid;
        assert.equal((await access(db,{slug,action:'public'})).status,404);
        assert.equal((await access(db,{slug,action:'inventory'},owner)).status,403);
        assert.equal((await access(db,basket,actor('invalid'))).status,403);
        assert.equal(writes,0);
      }
      shop.products=products;
    }
    const receipts=[];
    for(let i=0;i<50;i++){
      const buyer=actor('capacity-buyer-'+n+'-'+i);
      const result=await access(db,basket,buyer);
      assert.equal(result.status,200);
      assert.equal(result.body.total,20*99*99999999);
      orders.add(result.body.id);
      receipts.push({buyer,id:result.body.id});
      assert.deepEqual(await access(db,basket,buyer),result);
      assert.equal(writes,(i+1)*3);
      assert.equal(rows.get(String(i+1)).changes.length,20);
    }
    assert.equal((await access(db,basket,actor('sold-out'))).status,409);
    const inventory=await access(db,{slug,action:'inventory'},owner);
    assert.equal(inventory.status,200);
    assert.equal(inventory.body.revision,50);
    assert.equal(inventory.body.products.length,200);
    assert.ok(inventory.body.products.slice(0,180).every(p=>p.stock===9999));
    for(const p of inventory.body.products.slice(180)){
      assert.equal(p.stock,0);
      assert.equal(inventory.body.reserved[p.id],4950);
    }
    assert.equal(writes,150);
    // Lose the response, then retry cancellation and a conflicting fulfilment.
    // Each order must restore its own 20 lines exactly once.
    for(const [i,{buyer,id}] of receipts.reverse().entries()){
      const cancel={slug,action:'resolve',id,status:'cancelled',revision:50+i};
      assert.equal((await access(db,cancel,owner)).status,200);
      assert.equal((await access(db,cancel,owner)).status,409);
      assert.equal((await access(db,{...cancel,status:'fulfilled',revision:51+i},owner)).status,409);
      for(const action of ['checkOrder','checkout']){
        const replay=await access(db,{...basket,action},buyer);
        assert.equal(replay.status,200);
        assert.equal(replay.body.id,id);
        assert.equal(replay.body.status,'cancelled');
        assert.equal(replay.body.total,20*99*99999999);
      }
      const movement=rows.get(String(51+i));
      assert.equal(movement.reason,'Restocked');
      assert.equal(movement.orderId,id);
      assert.equal(movement.actor,owner.uid);
      assert.deepEqual(movement.changes.map(c=>[c.id,c.before,c.after,c.quantity]),
        items.map(item=>[item.id,99*i,99*(i+1),99]));
      assert.equal(writes,150+3*(i+1));
    }
    const restored=await access(db,{slug,action:'inventory'},owner);
    assert.equal(restored.body.revision,100);
    assert.deepEqual(restored.body.products.map(p=>p.stock),Array.from({length:200},(_,i)=>i<180?9999:4950));
    assert.equal(Object.keys(restored.body.reserved??{}).length,0);
  }
  assert.equal(orders.size,1000);
});

test('Appointment reconciliation validates saved checkout before using fallback terms or simulation',async()=>{
  const {reviewAppointment,provisionTerms}=require('./shop-reconciliation.cjs');
  const {startTrial}=require('../commercial/subscription-lifecycle.cjs');
  const uid='checkout-owner',id='synthetic-review';
  const slug='test-'+require('node:crypto').createHash('sha256').update(uid).digest('hex').slice(0,32);
  const auth={verifyIdToken:async()=>({uid,firebase:{sign_in_provider:'password'}})};
  const profile={syntheticOwner:uid,business:{slug,acceptingBookings:false}};
  const plan=startTrial(null,slug,Date.now());
  const booking={synthetic:true,status:'confirmed'};
  const version={isEqual:value=>value===version};
  const ref={collection:()=>ref,doc:()=>ref};
  let reads=0,calls=0;
  const tx={
    getAll:async()=>[profile,plan,booking].map(data=>({data:()=>data,exists:true,updateTime:version})),
    get:async()=>{
      reads++;
      return {exists:true,data:()=>({businessId:slug,appointment:id,version,totalMinor:6500,depositMinor:1625})};
    }
  };
  const db={collection:()=>ref,runTransaction:fn=>fn(tx)};
  const simulation={reconcileAppointment:(_,terms)=>{calls++;return terms;}};
  const inspect=()=>reviewAppointment(db,auth,simulation,'test',slug,id,true);
  const terms={version:0,totalMinor:6500,depositMinor:1625,choice:'required:0:6500:1625',selectedMinor:1625};
  for(const checkout of [null,false,{}, {...terms,selectedMinor:6500},{...terms,version:1},
      {...terms,totalMinor:6499},{...terms,depositMinor:1000},{...terms,choice:'full:0:6500:1625'}]){
    booking.checkout=checkout;
    await assert.rejects(inspect(),/Current test terms required/);
    await assert.rejects(provisionTerms(db,auth,'test',slug,id,6500),/Checkout terms already agreed/);
  }
  assert.equal(reads,0);
  assert.equal(calls,0);
  for(const checkout of [terms,{...terms,choice:'full:0:6500:1625',selectedMinor:6500}]){
    booking.checkout=checkout;
    assert.equal((await inspect()).depositMinor,1625);
  }
  assert.equal(reads,0);
  delete booking.checkout;
  assert.equal((await inspect()).totalMinor,6500);
  assert.equal(reads,1);
  assert.equal(calls,3);
});

test('Customer receipt and tip selection recheck access after attendance audit reads',async t=>{
  const {customerSummary}=require('./shop-reconciliation.cjs');
  const {startTrial}=require('../commercial/subscription-lifecycle.cjs');
  const hash=value=>require('node:crypto').createHash('sha256').update(value).digest('hex');
  const uid='customer',owner='receipt-owner',id='synthetic-paid',slug='test-'+hash(owner).slice(0,32);
  const source=hash(slug+':appointment:'+id);
  const actor={uid,firebase:{sign_in_provider:'password'}};
  const plan=startTrial(null,slug,Date.now()-1000);
  const profile={syntheticOwner:owner,business:{slug,published:true,acceptingBookings:false}};
  const visit={synthetic:true,owner:uid,date:'2025-01-02',start:'10:00',end:'10:30',status:'confirmed'};
  const stamp={seconds:1,nanoseconds:0,isEqual:x=>x===stamp,toMillis:()=>1000};
  const review={simulation:true,source,version:stamp,checkedAt:plan.startedAt+1,review:false,
    total:1000,deposit:0,balance:1000,refunds:0,tips:0,outstanding:0,tipStatus:'absent'};
  const mark={outcome:'attended',version:1,at:plan.startedAt,actor:owner};
  const ref={id:slug,collection:()=>ref,doc:()=>ref,orderBy:()=>ref,limit:()=>1};
  let now,afterAudit,choice;
  t.mock.method(Date,'now',()=>now);
  const db={collection:()=>ref,runTransaction:fn=>fn({
    getAll:()=>[profile,plan,visit,review,choice].map(data=>({id,data:()=>data,updateTime:stamp,createTime:stamp})),
    get:r=>{
      if(r!==1)return {data:()=>mark};
      now=afterAudit;
      return {docs:[{id:'1',data:()=>mark}]};
    },
    create:(_,value)=>{assert.equal(choice,undefined);choice=value;}
  })};
  const run=(end,fields={})=>{
    now=plan.endsAt-2;
    afterAudit=end;
    return customerSummary(db,actor,{slug,id,...fields});
  };
  const valid=plan.endsAt-1;
  const initial=await run(valid);
  assert.equal(initial.body.eligible,true);
  const selection={version:initial.body.version,tipMinor:50};
  for(const fields of [{},selection]){
    assert.deepEqual(await run(plan.endsAt,fields),{status:403});
    assert.deepEqual(await run(review.checkedAt-1,fields),{status:409});
    assert.equal(choice,undefined);
  }
  assert.equal((await run(valid,selection)).body.selected,50);
  assert.equal(choice.at,valid);
  assert.deepEqual(await run(plan.endsAt,selection),{status:403});
  assert.equal((await run(valid,selection)).body.selected,50);
});

test('Appointment review retries repair damaged evidence and preserve unchanged timestamps',async t=>{
  const {reviewAppointment}=require('./shop-reconciliation.cjs');
  const {startTrial}=require('../commercial/subscription-lifecycle.cjs');
  const uid='checkout-owner',id='synthetic-review';
  const slug='test-'+require('node:crypto').createHash('sha256').update(uid).digest('hex').slice(0,32);
  const auth={verifyIdToken:async()=>({uid,firebase:{sign_in_provider:'password'}})};
  const profile={syntheticOwner:uid,business:{slug,acceptingBookings:false}};
  const plan=startTrial(null,slug,Date.now());
  const booking={synthetic:true,status:'confirmed'};
  const version={isEqual:value=>value===version};
  const ref={collection:()=>ref,doc:()=>ref};
  let previous,writes=0,afterRead;
  let now=plan.startedAt+10;
  t.mock.method(Date,'now',()=>now);
  const tx={
    getAll:async()=>[profile,plan,booking].map(data=>({data:()=>data,exists:true,updateTime:version})),
    get:async()=>{if(afterRead!==undefined)now=afterRead;return {data:()=>previous};},
    set:(_,data)=>{previous=data;writes++;}
  };
  const db={collection:()=>ref,runTransaction:fn=>fn(tx)};
  booking.checkout={version:0,totalMinor:6500,depositMinor:1625,choice:'required:0:6500:1625',selectedMinor:1625};
  const part={paidMinor:0,pendingRefundMinor:0,status:'absent'};
  const simulation={reconcileAppointment:()=>({
    source:'review',transactions:[{kind:'deposit',amountMinor:1625,at:1000}],refundAttempts:[],
    appointmentFeeMinor:null,totalMinor:6500,serviceRefundMinor:0,tipNetMinor:0,outstandingMinor:4875,
    reviewRequired:false,parts:{deposit:{...part,paidMinor:1625,status:'paid'},balance:part,tip:part}
  })};
  const review=()=>reviewAppointment(db,auth,simulation,'test',slug,id);
  await review();
  assert.equal(writes,1);
  const original=previous;
  // Simulate a clock correction or subscription expiry while the previous
  // snapshot is being read. Neither may replace the check or acknowledge it.
  for(const changed of [false,true]){
    previous=changed?{...original,review:true}:original;
    const saved=previous;
    now=original.checkedAt;
    afterRead=original.checkedAt-1;
    await assert.rejects(review(),/Appointment review time/);
    assert.equal(previous,saved);
    now=original.checkedAt;
    afterRead=plan.endsAt;
    await assert.rejects(review(),/Unavailable/);
    assert.equal(previous,saved);
    assert.equal(writes,1);
  }
  afterRead=undefined;
  now=original.checkedAt;
  previous=original;
  await review();
  assert.equal(writes,1);
  previous={...original,checkedAt:1001,transactions:[{at:1000,amountMinor:1625,kind:'deposit'}]};
  await review();
  assert.equal(writes,1);
  assert.equal(previous.checkedAt,1001);
  for(const patch of [{checkedAt:0},{checkedAt:Number.MAX_SAFE_INTEGER},{transactions:{}},
      {transactions:[null]},{transactions:[{...original.transactions[0],extra:true}]},{refundAttempts:false}]){
    const before=writes;
    previous={...original,...patch};
    await review();
    assert.equal(writes,before+1);
    assert.ok(previous.checkedAt>=original.checkedAt&&previous.checkedAt<=Date.now());
    assert.deepEqual(previous,{...original,checkedAt:previous.checkedAt});
    await review();
    assert.equal(writes,before+1);
  }
});

test('Appointment reports exclude payment evidence inconsistent with agreed checkout',()=>{
  const {appointmentPayments,combinedPayments}=require('./financial-report.cjs');
  const checkout={version:0,totalMinor:6500,depositMinor:1625,choice:'required:0:6500:1625',selectedMinor:1625};
  const visit={synthetic:true,status:'confirmed',date:'2026-12-02',source:'a',version:{isEqual:v=>v===1},checkout};
  const review={simulation:true,source:'a',version:1,checkedAt:1,total:6500,deposit:1625,balance:0,
    refunds:0,tips:0,outstanding:4875,review:false};
  const read=(patch={},terms=checkout)=>appointmentPayments([{...visit,checkout:terms}],
    new Map([['a',{...review,...patch}]]),'','');
  assert.equal(read().netReceived,1625);
  assert.equal(read({deposit:0,outstanding:6500}).matched,1);
  assert.equal(read({balance:4875,outstanding:0}).netReceived,6500);
  assert.equal(read({deposit:0,balance:6500,outstanding:0},
    {...checkout,choice:'full:0:6500:1625',selectedMinor:6500}).matched,1);
  for(const result of [read({total:6400,outstanding:4775}),read({deposit:1500,outstanding:5000}),
    read({balance:1000,outstanding:3875}),read({},null),read({},{...checkout,selectedMinor:1})]){
    assert.equal(result.invalid,1);
    assert.equal(result.matched,0);
    assert.equal(result.netReceived,null);
    assert.deepEqual(result.exceptions,[{date:visit.date,time:null,ref:'a',reason:'invalid'}]);
    assert.deepEqual(combinedPayments(result,{orders:0,matched:0}),{status:'review'});
  }
});

test('Shop resolution serialises competing workers and never replays an uncertain commit',async t=>{
  assert.equal(process.env.GCLOUD_PROJECT,'demo-boustio-backend');
  assert.equal(process.env.FIRESTORE_EMULATOR_HOST,'127.0.0.1:8080');
  const previous=process.env.FUNCTIONS_EMULATOR;
  process.env.FUNCTIONS_EMULATOR='true';
  t.after(()=>{if(previous===undefined)delete process.env.FUNCTIONS_EMULATOR;else process.env.FUNCTIONS_EMULATOR=previous;});
  const {access}=require('./subscriber-shop.cjs');
  const uid='resolution-owner',slug='test-'+require('node:crypto').createHash('sha256').update(uid).digest('hex').slice(0,32);
  const actor={uid,firebase:{sign_in_provider:'password'}};
  let held=false,entries=0,active=0,peak=0;
  const lease={
    async create(){
      if(held)throw Object.assign(Error('busy'),{code:6});
      held=true;
      return {writeTime:1};
    },
    async get(){return {exists:held,data:()=>({expiresAt:Date.now()+30000})};},
    async delete(condition){assert.equal(condition.lastUpdateTime,1);held=false;}
  };
  const ref={collection:name=>name==='syntheticBookingLeases'?{doc:()=>lease}:ref,doc:()=>ref};
  const db={collection:ref.collection,runTransaction:async()=>{
    const first=++entries===1;
    peak=Math.max(peak,++active);
    await new Promise(resolve=>setImmediate(resolve));
    active--;
    return {status:first?200:409};
  }};
  const resolve=status=>access(db,{slug,action:'resolve',revision:4,id:'a'.repeat(64),status},actor);
  const results=await Promise.all([resolve('fulfilled'),resolve('cancelled')]);
  assert.equal(peak,1);
  assert.deepEqual(results.map(r=>r.status).sort(),[200,409]);
  assert.equal(held,false);
  db.runTransaction=async()=>{entries++;throw Error('unknown outcome');};
  await assert.rejects(resolve('cancelled'),/unknown outcome/);
  assert.equal(entries,3);
  assert.equal(held,false);
});

test('Reconciliation excludes reviews dated after the report and Shop checks before fulfilment',()=>{
  const {settlements,appointmentPayments}=require('./financial-report.cjs');
  const {shopComparison}=require('./subscriber-shop.cjs');
  const now=Date.parse('2026-06-01T12:00Z');
  const order={source:'a',reference:'short',status:'fulfilled',orderCreated:1,resolvedAt:now-10,total:1000};
  const statement={...order,simulation:true,orderMinor:1000,paidMinor:1000,refundedMinor:0,
    review:'paid',feeMinor:50,netSettlementMinor:950};
  const statements=checkedAt=>new Map([['a',{...statement,checkedAt}]]);
  const shop=checkedAt=>settlements([order],statements(checkedAt),'','',now);
  for(const checkedAt of [now-11,now+1]){
    const result=shop(checkedAt);
    assert.equal(result.details[0].status,'invalid');
    assert.deepEqual([result.matched,result.oldest,result.net],[0,null,null]);
    assert.equal(shopComparison([order],statements(checkedAt),now).current.matched,0);
  }
  assert.equal(shop(now-10).net,950);
  assert.equal(shop(now).net,950);
  const refunded=(at,trace=true)=>{
    const entry={...statement,checkedAt:now,review:'refunded',refundedMinor:1000,netSettlementMinor:-50,
      refundHistory:[{at,amountMinor:1000}]};
    if(trace)entry.refundAttempts=[{status:'succeeded',requestedAt:now-1,resolvedAt:at,amountMinor:1000}];
    return settlements([order],new Map([['a',entry]]),'','',now);
  };
  for(const trace of [false,true]){
    assert.equal(refunded(now,trace).net,-50);
    assert.equal(refunded(now+1,trace).details[0].status,'invalid');
    assert.equal(refunded(now+1,trace).net,null);
  }
  const visit={synthetic:true,status:'confirmed',date:'2026-06-01',source:'a',version:{isEqual:v=>v===1}};
  const review={simulation:true,source:'a',version:1,total:1000,deposit:0,balance:1000,
    refunds:0,tips:0,outstanding:0,review:false};
  const read=checkedAt=>appointmentPayments([visit],new Map([['a',{...review,checkedAt}]]),'','',now);
  assert.equal(read(now).matched,1);
  const audited=(at,refundAttempts=[])=>appointmentPayments([visit],new Map([['a',{...review,
    checkedAt:now,review:true,transactions:[{kind:'balance',at,amountMinor:1000}],refundAttempts}]]),'','',now);
  const pending={kind:'balance',status:'pending',requestedAt:now,resolvedAt:null,amountMinor:100};
  assert.equal(audited(now,[pending]).matched,1);
  for(const invalid of [audited(now+1),audited(now,[{...pending,requestedAt:now+1}]),
    audited(now,[{...pending,status:'failed',resolvedAt:now+1}])]){
    assert.equal(invalid.exceptions[0].reason,'invalid');
    assert.equal(invalid.netReceived,null);
    assert.equal(invalid.feeChecks.length,0);
  }
  const future=read(now+1);
  assert.equal(future.exceptions[0].reason,'invalid');
  assert.deepEqual([future.matched,future.oldest,future.netReceived],[0,null,null]);
});

test('Appointment refunds cannot be recorded before their own payment or earlier refund',()=>{
  const {appointmentPayments}=require('./financial-report.cjs');
  const visit={synthetic:true,status:'confirmed',date:'2026-12-02',source:'a',version:{isEqual:v=>v===1}};
  const review={simulation:true,source:'a',version:1,checkedAt:500,total:2000,deposit:500,balance:1500,
    refunds:300,tips:100,outstanding:0,review:false};
  const read=(first,second,tip)=>appointmentPayments([visit],new Map([['a',{...review,transactions:[
    {kind:'deposit',amountMinor:500,at:50},{kind:'balance',amountMinor:1500,at:100},
    {kind:'balance',amountMinor:-100,at:first},{kind:'balance',amountMinor:-200,at:second},
    {kind:'tip',amountMinor:200,at:150},{kind:'tip',amountMinor:-100,at:tip}
  ]}]]),'','');
  assert.equal(read(100,100,150).netReceived,1800);
  assert.equal(read(200,300,175).matched,1);
  for(const result of [read(99,300,175),read(200,199,175),read(200,300,149)]){
    assert.equal(result.invalid,1);
    assert.equal(result.netReceived,null);
    assert.equal(result.exceptions[0].reason,'invalid');
  }
});

test('Rewards recheck the subscriber term after the last policy or enrolment read',async t=>{
  assert.equal(process.env.GCLOUD_PROJECT,'demo-boustio-backend');
  assert.equal(process.env.FIRESTORE_EMULATOR_HOST,'127.0.0.1:8080');
  const previous=process.env.FUNCTIONS_EMULATOR;
  process.env.FUNCTIONS_EMULATOR='true';
  t.after(()=>{if(previous===undefined)delete process.env.FUNCTIONS_EMULATOR;else process.env.FUNCTIONS_EMULATOR=previous;});
  const {access}=require('./subscriber-shop.cjs');
  const {manual}=require('./manual-payments.cjs');
  const {startTrial}=require('../commercial/subscription-lifecycle.cjs');
  const {createHash}=require('node:crypto');
  const actor=uid=>({uid,firebase:{sign_in_provider:'password'}});
  const owner=actor('ledger-owner');
  const slug='test-'+createHash('sha256').update(owner.uid).digest('hex').slice(0,32);
  const buyer=actor('reward-buyer');
  const trial=startTrial(null,slug,Date.now());
  let now=trial.endsAt-1,expire=false,writes=0,active=false;
  t.mock.method(Date,'now',()=>now);
  const profile={syntheticOwner:owner.uid,business:{slug,published:true,acceptingBookings:false}};
  const shop={synthetic:true,owner:owner.uid,business:slug,listed:true,revision:0,products:[]};
  const ref=path=>({path,id:path.split('/').pop(),collection:k=>ref(path+'/'+k),doc:k=>ref(path+'/'+k),
    where:()=>ref(path),orderBy:()=>ref(path),limit:()=>ref(path)});
  const get=({id,path})=>{
    if(id===slug||id==='subscription'||id==='shop')return {data:()=>id===slug?profile:id==='shop'?shop:trial};
    if(path.includes('/practiceEnrolments/')){
      const stored=active?{active:true,revision:1,at:trial.startedAt}:undefined;
      if(id!=='audit')return {data:()=>stored};
      if(expire==='enrolment')now=trial.endsAt;
      return {docs:active?[{id:'1',data:()=>stored}]:[]};
    }
    if(id==='audit'&&expire==='policy')now=trial.endsAt;
    return {exists:false,size:0,docs:[]};
  };
  const write=()=>{writes++;};
  const db={collection:ref,runTransaction:fn=>fn({get,getAll:(...refs)=>refs.map(get),set:write,create:write})};
  for(const [body,stage,count,enrolled=false] of [
    [{action:'loyalty'},'policy',0],
    [{action:'setRewards',reward:8,vipAt:12,revision:0},'policy',2],
    [{action:'myRewards'},'enrolment',0],
    [{action:'joinRewards',revision:0},'policy',2],
    [{action:'myRewards'},'policy',0,true],
    [{action:'joinRewards',revision:0},'policy',0,true],
    [{action:'leaveRewards',revision:1},'enrolment',2,true]
  ]){
    active=enrolled;
    const run=()=>['loyalty','setRewards'].includes(body.action)?
      manual(db,owner,{slug,...body}):access(db,{slug,...body},buyer);
    now=trial.endsAt-1;expire=stage;writes=0;
    assert.deepEqual(await run(),{status:403},body.action);
    assert.equal(writes,0);
    now=trial.endsAt-1;expire=false;
    assert.equal((await run()).status,200,body.action);
    assert.equal(writes,count);
  }
});

test('customer rewards reuse transaction reads while checking every attendance audit at the history limit',async()=>{
  const {customer}=require('./practice-loyalty.cjs');
  const ref=path=>({path,id:path.split('/').pop(),collection:k=>ref(path+'/'+k),doc:k=>ref(path+'/'+k),
    where:()=>ref(path),orderBy:()=>ref(path),limit:()=>ref(path)});
  const shop=ref('synthetic');
  const visits=Array.from({length:500},(_,i)=>({id:String(i),createTime:{toMillis:()=>1},
    data:()=>({owner:'buyer',status:'confirmed',synthetic:true,date:'2020-01-02',start:'10:00',end:'10:30'})}));
  const enrolment={active:true,at:1,revision:1};
  const mark={outcome:'attended',actor:'owner',version:1,at:1};
  const audit=value=>({docs:[{id:'1',data:()=>value}]});
  let batched=0,direct=0,broken=false,active=0,peak=0;
  const checked=new Set();
  const tx={
    async getAll(...refs){
      batched+=refs.length;
      return refs.map(r=>({id:r.id,data:()=>mark})).reverse();
    },
    async get({path}){
      if(path.endsWith('/appointments'))return {size:visits.length,docs:visits};
      if(path.includes('/practiceEnrolments/'))return path.endsWith('/audit')?audit(enrolment):{data:()=>enrolment};
      if(path.includes('/practiceAttendance/')){
        if(!path.endsWith('/audit')){direct++;return {data:()=>mark};}
        checked.add(path);
        peak=Math.max(peak,++active);
        await new Promise(resolve=>setImmediate(resolve));
        active--;
        return audit(broken?{...mark,actor:'different'}:mark);
      }
      return {exists:false,docs:[],size:0};
    }
  };
  const read=()=>customer(tx,shop,'buyer',{action:'myRewards'},{},()=>true);
  assert.equal((await read()).body.earned,500);
  assert.equal(checked.size,500);
  assert.ok(peak<=16);
  assert.equal(batched,500);
  assert.equal(direct,0);
  broken=true;
  assert.equal((await read()).status,409);
  visits.push(visits[0]);
  assert.equal((await read()).status,503);
  assert.equal(batched,1000);
});

test('attendance reuse cannot cross transactions, shop paths or copied visits',async()=>{
  const {customerVisits,verifiedAttendance}=require('./manual-payments.cjs');
  const mark={outcome:'attended',actor:'owner',version:1,at:1};
  const attendance=path=>({path,collection:()=>({orderBy:()=>({limit:()=> 'audit'})})});
  const shop={id:'test',collection:()=>({where:()=>({limit:()=> 'visits'}),doc:id=>attendance('test/'+id)})};
  const doc={id:'visit',createTime:{toMillis:()=>1},data:()=>({
    owner:'buyer',status:'confirmed',synthetic:true,date:'2020-01-02',start:'10:00',end:'10:30'})};
  const tx={getAll:async ref=>[{id:ref.path.split('/').pop(),data:()=>mark}],
    get:async ref=>ref==='visits'?{docs:[doc],size:1}:ref==='audit'
      ?{docs:[{id:'1',data:()=>mark}]}:{data:()=>undefined}};
  const [visit]=await customerVisits(tx,shop,'buyer');
  const correct=attendance('test/'+visit.key);
  assert.equal(await verifiedAttendance(tx,correct,visit),true);
  assert.equal(await verifiedAttendance({...tx},correct,visit),false);
  assert.equal(await verifiedAttendance(tx,attendance('other/'+visit.key),visit),false);
  assert.equal(await verifiedAttendance(tx,correct,{...visit}),false);
});

test('1000 synthetic rewards customers recover independently from missing attendance audits',async()=>{
  const {customer}=require('./practice-loyalty.cjs');
  const {attendanceKey}=require('./manual-payments.cjs');
  const {createHash}=require('node:crypto');
  const ref=(path,filter)=>({path,id:path.split('/').pop(),
    doc:id=>ref(path+'/'+id),collection:name=>ref(path+'/'+name),
    where:(field,op,id)=>{assert.equal(op,'==');return ref(path,{field,id});},
    limit:()=>ref(path,filter),orderBy:()=>ref(path,filter),filter});
  const enrolments=new Map(),appointments=new Map(),marks=new Map(),missing=new Set();
  const actors=Array.from({length:1000},(_,i)=>{
    const slug='shop-'+Math.floor(i/50),uid='buyer-'+i,count=1+(i+Math.floor(i/50))%10;
    const member=createHash('sha256').update(JSON.stringify([slug,'practice-loyalty',uid])).digest('hex');
    const root=slug+'/practiceEnrolments/'+member;
    enrolments.set(root,{active:true,revision:1,at:i+1});
    const docs=Array.from({length:count},(_,j)=>{
      const doc={id:'visit-'+i+'-'+j,createTime:{toMillis:()=>1},data:()=>({
        owner:uid,status:'confirmed',synthetic:true,date:'2020-01-02',start:'10:00',end:'10:30'})};
      const path=slug+'/practiceAttendance/'+attendanceKey(slug,doc);
      marks.set(path,{outcome:'attended',actor:'owner-'+slug,version:1,at:i+1});
      if(i%50===0&&j===0)missing.add(path);
      return doc;
    });
    appointments.set(slug+'/'+uid,docs);
    return {shop:ref(slug),uid,count,member,affected:i%50===0};
  });
  assert.equal(enrolments.size,1000);
  assert.equal(missing.size,20);
  let audits=0;
  async function read({shop,uid,count,member,affected},repair){
    const tx={
      async getAll(...refs){
        assert.equal(refs.length,count);
        return refs.map(({path,id})=>({id,data:()=>marks.get(path)}));
      },
      async get({path,filter}){
        assert.ok(path.startsWith(shop.id+'/'));
        if(path.endsWith('/appointments')){
          assert.deepEqual(filter,{field:'owner',id:uid});
          return {size:count,docs:appointments.get(shop.id+'/'+filter.id)};
        }
        if(path.endsWith('/practiceRewards')){
          assert.deepEqual(filter,{field:'member',id:member});
          return {docs:[],size:0};
        }
        if(path.includes('/practiceSettings/'))return {exists:false,docs:[]};
        if(enrolments.has(path))return {data:()=>enrolments.get(path)};
        assert.ok(path.endsWith('/audit'));
        const parent=path.slice(0,-6);
        if(marks.has(parent))audits++;
        if(missing.has(parent))return {docs:[]};
        const value=enrolments.get(parent)??marks.get(parent);
        assert.ok(value);
        return {docs:[{id:'1',data:()=>value}]};
      }
    };
    const result=await customer(tx,shop,uid,{action:'myRewards'},{},()=>true);
    if(affected&&!repair)assert.deepEqual(result,{status:409});
    else assert.deepEqual(result,{status:200,body:{active:true,revision:1,reward:5,vipAt:10,
      balance:count,earned:count,vip:count>=10}});
  }
  await Promise.all(actors.map(actor=>read(actor,false)));
  assert.equal(audits,5500);
  missing.clear();
  await Promise.all(actors.map(actor=>read(actor,true)));
  assert.equal(audits,11000);
});

test('Smart Import rechecks expiry after reads and preserves committed receipts',async t=>{
  assert.equal(process.env.GCLOUD_PROJECT,'demo-boustio-backend');
  assert.equal(process.env.FIRESTORE_EMULATOR_HOST,'127.0.0.1:8080');
  const previous=process.env.FUNCTIONS_EMULATOR;
  process.env.FUNCTIONS_EMULATOR='true';
  t.after(()=>{if(previous===undefined)delete process.env.FUNCTIONS_EMULATOR;else process.env.FUNCTIONS_EMULATOR=previous;});
  const {processImport}=require('./smart-import.cjs');
  const {startTrial}=require('../commercial/subscription-lifecycle.cjs');
  const uid='expiry-owner',slug='test-'+require('node:crypto').createHash('sha256').update(uid).digest('hex').slice(0,32);
  const base='previewBusinesses/'+slug;
  let now=Date.now();
  t.mock.method(Date,'now',()=>now);
  for(const catalogue of [false,true]){
    const rows=catalogue?[{service:'Test Cut',staff:'Person A',duration:'30',price:'18'}]:
      [{name:'Sample Person',email:'sample@example.test',service:'',staff:'',date:'',start:''}];
    const docs=new Map([[base,{syntheticOwner:uid,business:{slug,acceptingBookings:false},staff:[],services:[]}],
      [base+'/privatePreview/subscription',startTrial(null,slug,now)]]);
    const ref=path=>({path,id:path.split('/').pop(),collection:k=>ref(path+'/'+k),doc:k=>ref(path+'/'+k),
      orderBy:()=>ref(path),limit:()=>ref(path),
      startAfter:cursor=>({limit:size=>({path,after:cursor.id,size})}),create:async()=>({writeTime:1}),delete:async()=>{}});
    let delay=0,writes=0,slowPath='/appointments';
    const snap=r=>({id:r.id,ref:r,exists:docs.has(r.path),createTime:{isEqual:()=>true},data:()=>structuredClone(docs.get(r.path))});
    const save=(r,data)=>{writes++;docs.set(r.path,data);};
    const db={collection:ref,runTransaction:fn=>fn({
      getAll:async(...refs)=>refs.map(snap),
      async get(r){
        if(r.path.endsWith('/practiceImports')){
          now+=delay;
          const entries=[...docs].filter(([key,row])=>key.startsWith(r.path+'/')&&row.approvedAt);
          if(r.after){
            assert.equal(r.size,51);
            assert.equal(entries.length,1);
            assert.equal(entries[0][0],r.path+'/'+r.after);
            return {docs:[]};
          }
          return {docs:entries.map(([key])=>snap(ref(key)))};
        }
        if(r.path.includes('/practiceImports/')||r.path.endsWith(slowPath))now+=delay;
        return {...snap(r),docs:[],size:0};
      },
      delete:r=>{writes++;docs.delete(r.path);},set:save,create:save,update:(r,data)=>save(r,{...docs.get(r.path),...data})
    })};
    const run=(action,token)=>processImport(db,uid,{slug,rows,action,...(token?{token}:{})});
    const preview=()=>run(catalogue?'catalogPreview':'preview');
    const recover=()=>run(catalogue?'catalogRecover':'recover');
    const approve=token=>run(catalogue?'catalogApprove':'approve',token);
    if(!catalogue){
      const send=(notes,action,token)=>processImport(db,uid,{slug,version:2,action,
        rows:[{...rows[0],notes}],...(token?{token}:{})});
      const note='Practice 🗓 reminder';
      const pending=await send(note,'preview');
      assert.equal(pending.status,200);
      const id=pending.body.token;
      assert.equal((await send(note,'recover')).body.token,id);
      const baseline=writes;
      for(const broken of ['Practice \ud800 reminder','Practice \udfff reminder']){
        assert.notEqual(Buffer.from(broken).toString(),broken);
        for(const action of ['preview','recover','approve']){
          const result=await send(broken,action,action==='approve'?id:undefined);
          assert.equal(result.status,400);
          assert.equal(writes,baseline);
        }
      }
      assert.equal((await send(note,'recover')).body.token,id);
    }
    const initial=await preview();
    assert.equal(initial.status,200);
    const stale=initial.body.token;
    const before=writes;
    now+=599999;
    delay=1;
    if(!catalogue)assert.deepEqual(await approve(stale),{status:409});
    else assert.deepEqual(await recover(),{status:409});
    assert.deepEqual(await recover(),{status:409});
    assert.deepEqual(await approve(stale),{status:409});
    assert.equal(writes,before);
    delay=0;
    const fresh=(await preview()).body.token;
    assert.notEqual(fresh,stale);
    now+=599998;
    delay=1;
    assert.equal((await approve(fresh)).body.approved,true);
    assert.equal(docs.get(base+'/practiceImports/'+fresh).approvedAt,now);
    const committed=writes;
    now+=600001;
    assert.equal((await approve(fresh)).body.approved,true);
    assert.equal((await recover()).body.approved,true);
    // The saved receipt remains valid, but a slow read must not outlive
    // commercial access. Cross the boundary on the final session read.
    const expiry=docs.get(base+'/privatePreview/subscription').endsAt;
    now=expiry-2;
    assert.equal((await recover()).body.approved,true);
    assert.equal(now,expiry-1);
    const saved=structuredClone([...docs]);
    assert.deepEqual(await recover(),{status:403});
    assert.equal(now,expiry);
    if(!catalogue){
      const visit={...rows[0],date:'2032-02-02',start:'10:00',service:'Cut',staff:'Test'};
      for(const request of [
        {action:'preview',rows},
        {action:'checkAvailability',version:2,appointmentBatch:1,rows:[visit]},
        {action:'contacts'},
        {action:'appointmentChoices'}
      ]){
        slowPath=({contacts:'/importContacts',appointmentChoices:'/appointmentTemplates'})[request.action]||'/appointments';
        now=expiry-2;
        if(request.action!=='preview')assert.equal((await processImport(db,uid,{slug,...request})).status,200);
        else now=expiry-1;
        assert.equal(now,expiry-1);
        const state=structuredClone([...docs]),count=writes;
        assert.deepEqual(await processImport(db,uid,{slug,...request}),{status:403});
        assert.equal(now,expiry);
        assert.deepEqual([...docs],state);
        assert.equal(writes,count);
      }
      slowPath='/appointments';
    }else{
      slowPath='/appointmentTemplates';
      const save={action:'saveMatches',slug,name:'Practice salon',
        entries:[{kind:'service',source:'a'.repeat(64),target:'Test Cut'}]};
      now=expiry-1;
      assert.deepEqual(await processImport(db,uid,save),{status:403});
      assert.equal(writes,committed);
      const templatePath=base+'/privatePreview/appointmentTemplates';
      const id='10000000-0000-4000-8000-000000000000';
      docs.set(templatePath,{templates:[{id,name:save.name,entries:[{...save.entries[0],target:'b'.repeat(64)}]}]});
      now=expiry-2;
      assert.equal((await processImport(db,uid,{slug,action:'loadMatches',id})).status,200);
      for(const action of ['loadMatches','deleteMatches']){
        now=expiry-1;
        assert.deepEqual(await processImport(db,uid,{slug,action,id}),{status:403});
        assert.equal(writes,committed);
      }
      docs.delete(templatePath);
      slowPath='/appointments';
    }
    const history=()=>processImport(db,uid,{slug,action:'history'});
    const undo=()=>processImport(db,uid,{slug,action:'undo',token:fresh});
    now=expiry-2;
    assert.equal((await history()).body.history[0].token,fresh);
    assert.deepEqual(await history(),{status:403});
    assert.equal(now,expiry);
    // The last approved receipt can be a continuation cursor. Even an
    // empty final page must not look like a successful read after expiry.
    const next=()=>processImport(db,uid,{slug,action:'history',paged:true,cursor:fresh});
    now=expiry-2;
    assert.deepEqual((await next()).body,{slug,synthetic:true,history:[],nextCursor:null});
    assert.equal(now,expiry-1);
    assert.deepEqual(await next(),{status:403});
    assert.equal(now,expiry);
    assert.deepEqual([...docs],saved);
    assert.equal(writes,committed);
    now=expiry-1;
    assert.deepEqual(await undo(),{status:403});
    assert.equal(now,expiry);
    assert.deepEqual([...docs],saved);
    assert.equal(writes,committed);
    // A cursor can become future-dated while waiting for the page.
    // Reject it instead of reporting a successful end of history.
    now=docs.get(base+'/practiceImports/'+fresh).approvedAt;
    delay=-1;
    assert.deepEqual(await next(),{status:409});
    assert.deepEqual([...docs],saved);
    assert.equal(writes,committed);
    // A backward clock step during the reads would create an undo
    // receipt that history could never validate.
    const approvedAt=docs.get(base+'/practiceImports/'+fresh).approvedAt;
    now=approvedAt;
    delay=-1;
    assert.deepEqual(await undo(),{status:409});
    assert.ok(now<approvedAt);
    assert.deepEqual([...docs],saved);
    assert.equal(writes,committed);
    delay=1;
    // Prove the same fixture can be undone while the plan is still active.
    now=expiry-2;
    assert.equal((await undo()).body.undone,true);
    assert.equal(docs.get(base+'/practiceImports/'+fresh).undoneAt,expiry-1);
    // An undo reply was lost. The same input can be reviewed again before
    // the old client reconnects. Its retry must not undo the replacement.
    delay=-1;
    assert.deepEqual(await next(),{status:409});
    now=expiry-1;
    delay=0;
    assert.deepEqual(await recover(),{status:409});
    const replacement=(await preview()).body.token;
    assert.notEqual(replacement,fresh);
    assert.equal((await recover()).body.token,replacement);
    assert.equal((await approve(replacement)).body.approved,true);
    const restored=structuredClone([...docs]),afterReplacement=writes;
    assert.equal((await undo()).body.undone,true);
    assert.deepEqual(await approve(fresh),{status:409});
    assert.equal((await recover()).body.approved,true);
    assert.deepEqual([...docs],restored);
    assert.equal(writes,afterReplacement);
    const receipts=(await history()).body.history;
    assert.equal(receipts.find(r=>r.token===fresh).canUndo,false);
    assert.equal(receipts.find(r=>r.token===replacement).canUndo,true);
  }
});

test('Shop rechecks access after the order read before reserving or confirming a receipt',async t=>{
  assert.equal(process.env.GCLOUD_PROJECT,'demo-boustio-backend');
  assert.equal(process.env.FIRESTORE_EMULATOR_HOST,'127.0.0.1:8080');
  const previous=process.env.FUNCTIONS_EMULATOR;
  process.env.FUNCTIONS_EMULATOR='true';
  t.after(()=>{if(previous===undefined)delete process.env.FUNCTIONS_EMULATOR;else process.env.FUNCTIONS_EMULATOR=previous;});
  const {access}=require('./subscriber-shop.cjs');
  const {startTrial}=require('../commercial/subscription-lifecycle.cjs');
  const {createHash,randomUUID}=require('node:crypto');
  const actor=uid=>({uid,firebase:{sign_in_provider:'password'}});
  const owner=actor('expiry-owner'),buyer=actor('expiry-buyer');
  const slug='test-'+createHash('sha256').update(owner.uid).digest('hex').slice(0,32);
  const plan=startTrial(null,slug,Date.now());
  let now=plan.endsAt-2,delay=1,writes=0;
  t.mock.method(Date,'now',()=>now);
  const shop={owner:owner.uid,business:slug,synthetic:true,revision:0,listed:true,
    products:[{id:'care',name:'Care',description:'',price:500,visible:true,stock:2}]};
  const rows=new Map([[slug,{syntheticOwner:owner.uid,business:{slug,published:true,acceptingBookings:false}}],
    ['subscription',plan],['shop',shop]]);
  const ref=id=>({id,collection:ref,doc:ref});
  const get=r=>{
    if(/^[a-f0-9]{64}$/.test(r.id))now+=delay;
    return {id:r.id,data:()=>structuredClone(rows.get(r.id))};
  };
  const db={collection:ref,runTransaction:fn=>fn({get,getAll:(...refs)=>refs.map(get),
    create:(r,value)=>{assert.ok(!rows.has(r.id));rows.set(r.id,value);writes++;},
    update:(r,value)=>{Object.assign(rows.get(r.id),value);writes++;}
  })};
  const basket={slug,action:'checkout',key:randomUUID(),items:[{id:'care',price:500,quantity:1}]};
  const result=await access(db,basket,buyer);
  assert.equal(result.status,200);
  assert.equal(rows.get(result.body.id).createdAt,plan.endsAt-1);
  assert.equal(rows.get('1').at,plan.endsAt-1);
  const second={...basket,key:randomUUID()};
  for(const request of [second,basket,{...second,action:'checkOrder'},{...basket,action:'checkOrder'}]){
    now=plan.endsAt-1;
    assert.equal((await access(db,request,buyer)).status,403);
    assert.equal(now,plan.endsAt);
    assert.equal(writes,3);
    assert.equal(shop.revision,1);
    assert.equal(shop.products[0].stock,1);
  }
  rows.set('subscription',{...plan,status:'active',endsAt:now+60000});
  assert.deepEqual(await access(db,basket,buyer),result);
  assert.equal(writes,3);
  assert.equal((await access(db,second,buyer)).status,200);
  assert.equal(writes,6);
  assert.equal(shop.products[0].stock,0);
});

test('Premium payment delivery can precede a concurrent recovery request without backdating resolution',async t=>{
  const {receiveFixture}=require('./premium-ledger.cjs');
  const {randomBytes,createHmac}=require('node:crypto');
  const slug='test-'+'b'.repeat(32),arrival=Date.now(),secret=randomBytes(32);
  const state={synthetic:true,slug,owner:'owner',customer:'cus_test',subscription:'sub_test',
    invoice:'in_test',amountMinor:2499,currency:'GBP',trialEndsAt:arrival-5000,status:'failed',revision:3};
  const raw=Buffer.from(JSON.stringify({id:'evt_overlap',livemode:false,type:'invoice.paid',
    data:{object:{object:'invoice',id:state.invoice,customer:state.customer,subscription:state.subscription,
      currency:'gbp',amount_due:2499,amount_paid:2499,paid:true}}}));
  const seconds=Math.floor(arrival/1000);
  const signature='t='+seconds+',v1='+createHmac('sha256',secret).update(seconds+'.').update(raw).digest('hex');
  let now=arrival,finish=arrival+2;
  t.mock.method(Date,'now',()=>now);
  const review={actor:state.owner,invoiceRevision:2,requestedAt:arrival+1};
  const writes=[];
  const ref=id=>({id,collection:ref,doc:ref});
  const db={collection:ref,runTransaction:fn=>fn({
    getAll:()=>[{data:()=>state},{exists:false}],
    get:r=>{
      assert.equal(r.id,state.invoice);
      now=finish;
      return {exists:true,data:()=>review};
    },
    update:(r,value)=>writes.push([r.id,value]),
    create:(r,value)=>writes.push([r.id,value])
  })};
  const run=()=>receiveFixture(db,slug,raw,signature,secret);
  assert.equal((await run()).status,'paid');
  assert.deepEqual(writes.find(([id])=>id===state.invoice)[1],{resolvedAt:finish,resolvedRevision:4});
  assert.equal(writes.find(([id])=>id==='evt_overlap')[1].at,arrival);
  now=finish=arrival;
  writes.length=0;
  await assert.rejects(run(),/Invalid billing fixture/);
  assert.equal(writes.length,0);
  finish=arrival+2;
  const original={...review};
  for(const patch of [{actor:'other'},{invoiceRevision:4},{invoiceRevision:0},{resolvedRevision:3},{resolvedAt:arrival}]){
    now=arrival;
    Object.assign(review,patch);
    await assert.rejects(run(),/Invalid billing fixture/);
    assert.equal(writes.length,0);
    for(const key of Object.keys(patch))delete review[key];
    Object.assign(review,original);
  }
  now=finish=review.requestedAt;
  assert.equal((await run()).status,'paid');
  assert.equal(writes.find(([id])=>id===state.invoice)[1].resolvedAt,review.requestedAt);
});

test('Premium recovery after lost replies requires a matching failed invoice and saved request',async t=>{
  const {ownerState}=require('./premium-ledger.cjs');
  const {startTrial}=require('../commercial/subscription-lifecycle.cjs');
  const uid='recovery-owner',slug='test-'+require('node:crypto').createHash('sha256').update(uid).digest('hex').slice(0,32);
  const now=Date.now();
  t.mock.method(Date,'now',()=>now);
  const invoice='in_practice',trial={...startTrial(null,slug,now-1000)};
  const current={owner:uid,slug,synthetic:true,status:'failed',invoice,revision:2,amountMinor:2499,trialEndsAt:trial.endsAt};
  const profile={syntheticOwner:uid,business:{slug,acceptingBookings:false}};
  const events=[{slug,invoice,status:'failed',revision:2,at:now-1}];
  const entries=new Map();
  const ref=id=>({id,doc:ref,collection:ref});
  const snapshot=value=>({exists:value!==undefined,data:()=>structuredClone(value)});
  let writes=0;
  // A fresh transaction adapter shares only the committed synthetic records.
  const run=(action,version)=>ownerState({collection:ref,runTransaction:fn=>fn({
    getAll:()=>[profile,trial,current].map(snapshot),
    get:r=>r.id==='audit'?{docs:events.map(snapshot)}:snapshot(entries.get(r.id)),
    create:(r,v)=>{assert.ok(!entries.has(r.id));entries.set(r.id,structuredClone(v));writes++;},
    set:(r,v)=>{entries.set(r.id,structuredClone(v));writes++;},
    update:(r,v)=>{assert.equal(r.id,'subscription');Object.assign(trial,v);writes++;}
  })},uid,slug,action,version);
  for(const op of ['cancel','resume','recover']){
    const before=await run('overview'),count=writes;
    await run(op,before.version);
    assert.deepEqual(await run(op,before.version),{conflict:true});
    const restored=await run('overview');
    assert.equal(restored.cancelAtEnd,op==='cancel');
    assert.equal(restored.recoveryRequested,op==='recover');
    assert.equal(restored.liveBillingEnabled,false);
    assert.equal(writes,count+3);
  }
  assert.deepEqual(['1','2','3'].map(id=>entries.get(id).action),['cancel','resume','recover']);
  const saved=entries.get(invoice),settings=entries.get('settings');
  current.revision=3;
  events.push({...events[0],revision:3,at:now});
  const later=await run('overview');
  assert.equal(later.recoveryRequested,true);
  const reject=async()=>{
    await assert.rejects(run('overview'),/Invalid billing fixture/);
    await assert.rejects(run('cancel',later.version),/Invalid billing fixture/);
    assert.equal(writes,9);
  };
  entries.delete(invoice);
  await reject();
  for(const patch of [{actor:'other'},{invoiceRevision:1},{invoiceRevision:4},{requestedAt:now-2},
      {requestedAt:now+1},{resolvedAt:now},{resolvedRevision:3}]){
    entries.set(invoice,{...saved,...patch});
    await reject();
  }
  entries.set(invoice,saved);
  entries.set('settings',{...settings,requestedFor:'different'});
  await reject();
  entries.set('settings',settings);
  assert.deepEqual(await run('overview'),later);
});

test('Premium management uses the decision time after settings and invoice reads',async t=>{
  const {ownerState}=require('./premium-ledger.cjs');
  const {startTrial}=require('../commercial/subscription-lifecycle.cjs');
  const uid='premium-clock',slug='test-'+require('node:crypto').createHash('sha256').update(uid).digest('hex').slice(0,32);
  const start=Date.now();
  let now=start,afterRead=start;
  t.mock.method(Date,'now',()=>now);
  const ref=id=>({id,doc:ref,collection:ref});
  for(const [action,scheduled] of [['cancel',false],['resume',true],['recover',false]]){
    const trial={...startTrial(null,slug,start),cancelAtEnd:scheduled};
    const current={owner:uid,slug,synthetic:true,status:'failed',invoice:'test-cycle',revision:2};
    const writes=[];
    const write=(r,body)=>writes.push({id:r.id,body});
    const db={collection:ref,runTransaction:fn=>fn({
      getAll:()=>[{data:()=>({syntheticOwner:uid,business:{slug,acceptingBookings:false}})},
        {data:()=>trial},{data:()=>current}],
      get:async r=>{
        if(r.id==='settings'||r.id===current.invoice)return {exists:false};
        assert.equal(r.id,'audit');
        await Promise.resolve();
        now=afterRead;
        return {docs:[{data:()=>({slug,invoice:current.invoice,status:'failed',revision:2,at:start})}]};
      },
      create:write,set:write,update:write
    })};
    const run=(op,version)=>ownerState(db,uid,slug,op,version);
    now=afterRead=trial.endsAt-1;
    const before=await run('overview');
    assert.equal(before.state,'trial');
    afterRead=trial.endsAt;
    assert.deepEqual(await run(action,before.version),{conflict:true},action);
    now=trial.endsAt-1;
    const closed=await run('overview');
    assert.equal(closed.state,scheduled?'cancelled':'expired');
    assert.equal(closed.liveBillingEnabled,false);
    assert.notEqual(closed.version,before.version);
    assert.equal(await run(action,closed.version),null);
    assert.deepEqual(writes,[]);
    now=trial.endsAt-2;
    afterRead=trial.endsAt-1;
    const result=await run(action,before.version);
    assert.equal(result.state,'trial');
    assert.equal(result.liveBillingEnabled,false);
    assert.equal(writes.length,3);
    assert.equal(writes.find(w=>w.id==='1').body.at,afterRead);
    if(action==='recover')assert.equal(writes.find(w=>w.id===current.invoice).body.requestedAt,afterRead);
  }
});

test('Shop returns stop at expiry before restocking, simulated refunds or retry acknowledgements',async t=>{
  assert.equal(process.env.GCLOUD_PROJECT,'demo-boustio-backend');
  assert.equal(process.env.FIRESTORE_EMULATOR_HOST,'127.0.0.1:8080');
  const previous=process.env.FUNCTIONS_EMULATOR;
  process.env.FUNCTIONS_EMULATOR='true';
  t.after(()=>{if(previous===undefined)delete process.env.FUNCTIONS_EMULATOR;else process.env.FUNCTIONS_EMULATOR=previous;});
  const {access}=require('./subscriber-shop.cjs');
  const {startTrial}=require('../commercial/subscription-lifecycle.cjs');
  const {createHash}=require('node:crypto');
  const actor=uid=>({uid,firebase:{sign_in_provider:'password'}});
  const owner=actor('return-owner');
  const slug='test-'+createHash('sha256').update(owner.uid).digest('hex').slice(0,32);
  const trial=startTrial(null,slug,Date.now());
  let now=trial.endsAt-1,expireAt;
  t.mock.method(Date,'now',()=>now);
  const rows=new Map([[slug,{syntheticOwner:owner.uid,business:{slug,published:true,acceptingBookings:false}}],
    ['subscription',trial],['shop',{synthetic:true,owner:owner.uid,business:slug,listed:true,revision:0,products:[{id:'care',name:'Care',price:500,stock:1,visible:true,description:''}]}]]);
  const id='a'.repeat(64),source=createHash('sha256').update(slug+':order:'+id).digest('hex');
  const at=trial.startedAt+1000;
  const item={kind:'return',status:'approved',requestedAt:at,reviewedAt:at};
  const order={createdAt:at,resolvedAt:at,customer:'buyer',status:'fulfilled',total:500,
    lines:[{id:'care',name:'Care',price:500,quantity:1}],returnCase:item};
  rows.set(id,order);
  rows.set('request',{actor:'buyer',kind:'return',status:'requested',at});
  rows.set('decision',{actor:owner.uid,kind:'return',status:'approved',at});
  rows.set(source,{source,simulation:true,orderCreated:at,resolvedAt:at,checkedAt:at,orderMinor:500,
    review:'paid',paidMinor:500,refundedMinor:0,feeMinor:0,netSettlementMinor:500});
  const ref=id=>({id,collection:ref,doc:ref,where:()=>ref('pending'),
    create:async()=>({writeTime:1}),delete:async()=>{}});
  const writes=[];
  const write=(r,value)=>writes.push([r.id,value]);
  function get(r){
    if(r.id===expireAt)now=trial.endsAt;
    return {ref:r,id:r.id,createTime:{toMillis:()=>at},data:()=>structuredClone(rows.get(r.id)),docs:[]};
  }
  const db={collection:ref,runTransaction:fn=>fn({get,getAll:(...refs)=>refs.map(get),create:write,update:write})};
  async function check(body,stages,count){
    const run=()=>access(db,{slug,id,...body},owner);
    for(const stage of stages){
      now=trial.endsAt-1;expireAt=stage;writes.length=0;
      assert.deepEqual(await run(),{status:403},body.action+' at '+stage);
      assert.equal(writes.length,0);
    }
    now=trial.endsAt-1;expireAt=null;writes.length=0;
    assert.equal((await run()).status,200,body.action);
    assert.equal(writes.length,count);
  }
  await check({action:'restockReturn'},[id,'decision','restockReturn','pending'],4);
  await check({action:'queueRefund'},['request',source],2);
  item.restockedAt=at;
  rows.set('restockReturn',{actor:owner.uid,action:'restockReturn',at,amount:500});
  await check({action:'restockReturn'},['restockReturn'],0);
  item.queuedAt=at;
  rows.set('queueRefund',{actor:owner.uid,action:'queueRefund',at,amount:500});
  await check({action:'queueRefund'},['queueRefund'],0);
  Object.assign(item,{refundAt:at,refundStatus:'failed'});
  rows.set('refundResult',{actor:owner.uid,at,amount:500,refundStatus:'failed',requestKey:'synthetic'});
  const retry={action:'requestRefundRetry',attempt:1};
  await check(retry,['refundResult','requestRetry-1'],2);
  item.retryRequestedAt=at;
  rows.set('requestRetry-1',{actor:owner.uid,at,amount:500});
  await check(retry,['requestRetry-1'],0);
});

test('Shop stock and catalogue reads stop when a subscription expires mid-request',async t=>{
  assert.equal(process.env.GCLOUD_PROJECT,'demo-boustio-backend');
  assert.equal(process.env.FIRESTORE_EMULATOR_HOST,'127.0.0.1:8080');
  const previous=process.env.FUNCTIONS_EMULATOR;
  process.env.FUNCTIONS_EMULATOR='true';
  t.after(()=>{if(previous===undefined)delete process.env.FUNCTIONS_EMULATOR;else process.env.FUNCTIONS_EMULATOR=previous;});
  const {access}=require('./subscriber-shop.cjs');
  const {startTrial}=require('../commercial/subscription-lifecycle.cjs');
  const {createHash}=require('node:crypto');
  const actor=uid=>({uid,firebase:{sign_in_provider:'password'}});
  const owner=actor('history-owner');
  const slug='test-'+createHash('sha256').update(owner.uid).digest('hex').slice(0,32);
  const trial=startTrial(null,slug,Date.now());
  let now=trial.endsAt-1,expireAt;
  t.mock.method(Date,'now',()=>now);
  const rows=new Map([[slug,{syntheticOwner:owner.uid,business:{slug,published:true,acceptingBookings:false}}],
    ['subscription',trial],['shop',{synthetic:true,owner:owner.uid,business:slug,listed:true,revision:0,products:[]}]]);
  const staff={...actor('staff'),previewBusiness:slug};
  rows.set(staff.uid,{uid:staff.uid,business:slug,synthetic:true,active:true,role:'EMPLOYEE',grants:['SHOP_READ']});
  const reads=[];
  function step(stage){
    reads.push(stage);
    if(stage===expireAt)now=trial.endsAt;
  }
  const ref=id=>({id,collection:ref,doc:ref,where:()=>ref('pending'),
    orderBy:()=>({limit:()=>ref('movements')})});
  const db={collection:ref,runTransaction:fn=>fn({
    get({id}){
      if(['shopLogo','movements','pending','practiceOrders',staff.uid].includes(id))step(id);
      if(id==='movements'||id==='pending')return {docs:[]};
      if(id==='practiceOrders')return {docs:[{id:'sale',createTime:{toMillis:()=>trial.startedAt},
        data:()=>({status:'fulfilled',resolvedAt:trial.endsAt-100,total:500,
          lines:[{id:'care',name:'Care',quantity:1,price:500}]})}]};
      return {data:()=>structuredClone(rows.get(id))};
    },
    getAll(...refs){
      step('settlements');
      return refs.map(({id})=>({id,exists:false}));
    }
  })};
  for(const [action,identity,sequence] of [
    ['inventory',owner,['pending']],['public',undefined,['shopLogo']],
    ['read',staff,[staff.uid]],['read',owner,['shopLogo','movements','practiceOrders','settlements']]
  ]){
    const read=()=>access(db,{slug,action},identity);
    for(const stage of sequence){
      now=trial.endsAt-1;
      expireAt=stage;
      reads.length=0;
      assert.deepEqual(await read(),{status:identity?403:404},stage);
      assert.deepEqual(reads,sequence.slice(0,sequence.indexOf(stage)+1));
    }
    now=trial.endsAt-1;
    expireAt=null;
    reads.length=0;
    assert.equal((await read()).status,200);
    assert.deepEqual(reads,sequence);
  }
});

test('Shop history stops at subscription expiry during cursor, page or settlement reads',async t=>{
  assert.equal(process.env.GCLOUD_PROJECT,'demo-boustio-backend');
  assert.equal(process.env.FIRESTORE_EMULATOR_HOST,'127.0.0.1:8080');
  const previous=process.env.FUNCTIONS_EMULATOR;
  process.env.FUNCTIONS_EMULATOR='true';
  t.after(()=>{if(previous===undefined)delete process.env.FUNCTIONS_EMULATOR;else process.env.FUNCTIONS_EMULATOR=previous;});
  const {access}=require('./subscriber-shop.cjs');
  const {startTrial}=require('../commercial/subscription-lifecycle.cjs');
  const {createHash,randomUUID}=require('node:crypto');
  const actor=uid=>({uid,firebase:{sign_in_provider:'password'}});
  const owner=actor('history-owner'),buyer=actor('history-buyer');
  const slug='test-'+createHash('sha256').update(owner.uid).digest('hex').slice(0,32);
  const trial=startTrial(null,slug,Date.now());
  let now=trial.endsAt-1,expireAt;
  t.mock.method(Date,'now',()=>now);
  const rows=new Map([[slug,{syntheticOwner:owner.uid,business:{slug,published:true,acceptingBookings:false}}],
    ['subscription',trial],['shop',{synthetic:true,owner:owner.uid,business:slug,listed:true,revision:0,products:[]}]]);
  const cursor='a'.repeat(64);
  const order={customer:buyer.uid,createdAt:trial.startedAt,total:500,status:'fulfilled',
    lines:[{id:'care',name:'Care',price:500,quantity:1}]};
  const reads=[];
  function step(name){
    reads.push(name);
    if(expireAt===name)now=trial.endsAt;
  }
  const query={orderBy:()=>query,startAfter:()=>query,limit:()=>query};
  const ref=id=>({id,collection:ref,doc:ref,where:()=>query});
  const db={collection:ref,runTransaction:fn=>fn({
    getAll(...refs){
      if(refs.length===1)step('settlement');
      return refs.map(({id})=>({id,data:()=>rows.get(id)}));
    },
    get(r){
      if(r===query){
        step('page');
        return {docs:[{id:'b'.repeat(64),data:()=>order}]};
      }
      assert.equal(r.id,cursor);
      step('cursor');
      return {exists:true,data:()=>order};
    }
  })};
  const stages=['cursor','page','settlement'];
  for(const args of [{cursor},{cursor:null},{}]){
    const read=()=>access(db,{slug,action:'history',...args},buyer);
    const sequence=args.cursor?stages:stages.slice(1);
    for(const stage of sequence){
      now=trial.endsAt-1;
      expireAt=stage;
      reads.length=0;
      assert.deepEqual(await read(),{status:403});
      assert.deepEqual(reads,sequence.slice(0,sequence.indexOf(stage)+1));
    }
    now=trial.endsAt-1;
    expireAt=null;
    assert.equal((await read()).body.history.length,1);
  }
});

test('Directory labels preserve full identities and remain readable without a usable display name',()=>{
  const {directoryCustomer}=require('./directory-identity.cjs');
  const uid='client7💇-test',email='example@example.test';
  for(const displayName of ['   ','line\nbreak','bad\uD800',42,false,0]){
    assert.deepEqual(directoryCustomer({uid,displayName,email}),{id:uid,label:'Test customer client7💇'});
  }
  assert.deepEqual(directoryCustomer({uid}),{id:uid,label:'Test customer client7💇'});
  assert.deepEqual(directoryCustomer({uid,email}),{id:uid,label:email});
  assert.deepEqual(directoryCustomer({uid,email,displayName:'Zoë 💇'}),{id:uid,label:'Zoë 💇'});
  for(const invalid of ['\n','bad/id','bad\uDC00',' '.repeat(8),'x'.repeat(129)]){
    assert.throws(()=>directoryCustomer({uid:invalid,email}));
  }
});
