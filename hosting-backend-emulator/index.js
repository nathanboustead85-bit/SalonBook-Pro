const {readableRevision}=require('./booking-revisions.cjs');
const {onRequest}=require('firebase-functions/v2/https');
const {initializeApp}=require('firebase-admin/app');
const {getAuth}=require('firebase-admin/auth');
const {getFirestore}=require('firebase-admin/firestore');
initializeApp({projectId:'demo-boustio-backend'});
const files={'demo-boustio':'demo-business.json','kody-blends':'kody-blends.json'};
const {createHash}=require('node:crypto');
const testSlug=uid=>'test-'+createHash('sha256').update(uid).digest('hex').slice(0,32);
const paymentChoices=new Set(["later","existing","stripe","square","sumup","paypal","worldpay","other","cash","bank"]);
// A missing choice is a legacy setup. Reject damaged saved choices before
// echoing them or provisioning any practice catalogue or subscription.
const validChoice=row=>!Object.hasOwn(row,'paymentPreference')||paymentChoices.has(row.paymentPreference);
// Read only what the two calendar projections need. Keep notes, owners and checkout terms out.
const calendarFields=['synthetic','date','start','end','status','revision','staffId','serviceId'];
const days=['sunday','monday','tuesday','wednesday','thursday','friday','saturday'];
const minutes=s=>typeof s==='string'&&/^([01]\d|2[0-3]):[0-5]\d$/.test(s)?Number(s.slice(0,2))*60+Number(s.slice(3)):NaN;
exports.previewApi=onRequest({region:'us-central1'},async (req,res)=>{
  res.set('Cache-Control','no-store');
  res.set('X-Content-Type-Options','nosniff');
  const fail=(status)=>res.status(status).json({error:'Unavailable'});
  if(process.env.FUNCTIONS_EMULATOR!=='true'||process.env.GCLOUD_PROJECT!=='demo-boustio-backend'||process.env.FIRESTORE_EMULATOR_HOST!=='127.0.0.1:8080')return fail(503);
  const started=performance.now();
  let uid,claims;
  if(['/api/appointment-summary','/api/smart-import','/api/manual-payments','/api/premium-billing','/api/business-shop','/api/business-setup','/api/synthetic-manage','/api/synthetic-booking','/api/customer-history','/api/business-calendar','/api/business-booking','/api/business-manage','/api/business-customers'].includes(req.path)){
    if(req.get('X-Boustio-Synthetic')!=='emulator-test'||(['/api/business-setup','/api/business-shop'].includes(req.path)? !['GET','POST'].includes(req.method)||(req.method==='POST'&&!req.is('application/json')) : ['/api/customer-history','/api/business-calendar','/api/business-customers'].includes(req.path)?req.method!=='GET':req.method!=='POST'||!req.is('application/json')))return fail(403);
    if(process.env.FIREBASE_AUTH_EMULATOR_HOST!=='127.0.0.1:9099')return fail(503);
    const match=/^Bearer ([^\s]+)$/.exec(req.get('Authorization')||'');
    if(!match)return fail(401);
    try{const token=await getAuth().verifyIdToken(match[1],true);if(!token.uid)return fail(401);uid=token.uid;claims=token;}catch{return fail(401);}
  }
  if(req.path==='/api/appointment-summary'){
    if(Object.keys(req.query).length)return fail(400);
    try{
      const result=await require('./shop-reconciliation.cjs').customerSummary(getFirestore(),claims,req.body);
      return result.status===200?res.json(result.body):fail(result.status);
    }catch{return fail(503);}
  }
  if(req.path==='/api/smart-import'){
    if(claims.firebase?.sign_in_provider!=='password'||claims.previewBusiness||req.body?.slug!==testSlug(uid))return fail(403);
    if(Object.keys(req.query).length)return fail(400);
    try{
      const result=await require('./smart-import.cjs').processImport(getFirestore(),uid,req.body);
      return result.status===200?res.json(result.body):fail(result.status);
    }catch{return fail(503);}
  }
  if(req.path==='/api/manual-payments'){
    if(Object.keys(req.query).length)return fail(400);
    try{
      const result=await require('./manual-payments.cjs').manual(getFirestore(),claims,req.body);
      return result.status===200?res.json(result.body):fail(result.status);
    }catch{return fail(503);}
  }
  if(req.path==='/api/premium-billing'){
    if(claims.firebase?.sign_in_provider!=='password'||claims.previewBusiness)return fail(403);
    const b=req.body;
    const change=['cancel','resume','recover'].includes(b?.action);
    if(!b||Object.keys(req.query).length||Object.keys(b).length!==(change?3:2)||
       (change?typeof b.version!=='string'||!/^[a-f0-9]{64}$/.test(b.version):
         !['prepare','read','overview'].includes(b.action))||typeof b.slug!=='string')return fail(400);
    if(b.slug!==testSlug(uid))return fail(403);
    try{
      const state=await require('./premium-ledger.cjs').ownerState(getFirestore(),uid,b.slug,b.action,b.version);
      if(state?.conflict)return fail(409);
      return state?res.json(state):fail(403);
    }catch{return fail(503);}
  }
  if(req.path==='/api/business-shop'||req.path==='/api/shop-preview'){
    const publicView=req.path==='/api/shop-preview';
    const read=!publicView&&req.method==='GET';
    if(!publicView&&Object.keys(req.query).length!==(read?1:0))return fail(400);
    if(publicView&&(req.method!=='GET'||Object.keys(req.query).length!==1))return fail(400);
    try{
      const shopStarted=performance.now();
      const result=await require('./subscriber-shop.cjs').access(getFirestore(),
        (publicView||read)?{action:publicView?'public':'read',slug:req.query.slug}:req.body,publicView?null:claims);
      if(!publicView&&!read&&result.status===200&&req.body?.action==='history'&&
         req.get('X-Boustio-Timings')==='history'){
        const end=performance.now();
        // Both processes share the emulator host clock. Report only on opt-in synthetic history reads.
        res.set('X-Boustio-Entered',(performance.timeOrigin+started).toFixed(3));
        res.set('Server-Timing','handler;dur='+(end-started).toFixed(2)+', shop;dur='+(end-shopStarted).toFixed(2));
      }
      return result.status===200?res.json(result.body):fail(result.status);
    }catch{return fail(503);}
  }
  if(req.path==='/api/business-setup'){
    if(claims.firebase?.sign_in_provider!=='password'||claims.previewBusiness)return fail(403);
    const db=getFirestore(),ref=db.collection('syntheticBusinessSetup').doc(uid);
    try{
      if(req.method==='GET'&&req.query.calendar==='1'){
        if(Object.keys(req.query).length!==1)return fail(400);
        const slug=testSlug(uid),business=db.collection('previewBusinesses').doc(slug);
        const result=await db.runTransaction(async tx=>{
          const setup=(await tx.get(ref)).data(),c=(await tx.get(business)).data();
          if(!setup?.details||c?.syntheticOwner!==uid||c.business?.slug!==slug||c.business.acceptingBookings!==false)return null;
          const rows=await tx.get(business.collection('appointments').limit(501).select(...calendarFields));
          if(rows.size>500)return null;
          return rows.docs.filter(d=>d.data().synthetic===true).map(d=>{const a=d.data();return {id:d.id,date:a.date,start:a.start,end:a.end,status:a.status,revision:readableRevision(a),service:c.services.find(s=>s.id===a.serviceId)?.name||'Service',staff:c.staff.find(s=>s.id===a.staffId)?.name||'Professional'};}).sort((a,b)=>(a.date+a.start).localeCompare(b.date+b.start));
        });
        return result===null?fail(404):res.json({synthetic:true,acceptingBookings:false,slug,appointments:result});
      }
      if(req.method==='GET'){if(Object.keys(req.query).length)return fail(400);const d=await ref.get();
        if(d.exists&&!validChoice(d.data()))return fail(409);
        return res.json({synthetic:true,acceptingBookings:false,setup:d.exists?{name:d.data().name,...(d.data().paymentPreference?{paymentPreference:d.data().paymentPreference}:{}),...(d.data().details?{details:d.data().details,slug:testSlug(uid)}:{})}:null});}
      const b=req.body;
      if(b?.action==='complete'){
        if(Object.keys(b).length!==4||typeof b.service!=='string'||b.service.trim().length<2||b.service.trim().length>80||!Number.isInteger(b.duration)||b.duration<15||b.duration>480||!Array.isArray(b.hours)||b.hours.length!==2||b.hours.some(h=>!Number.isFinite(minutes(h)))||minutes(b.hours[0])>=minutes(b.hours[1])||b.duration>minutes(b.hours[1])-minutes(b.hours[0]))return fail(400);
        const details={service:b.service.trim(),duration:b.duration,hours:b.hours};
        const result=await db.runTransaction(async tx=>{const d=await tx.get(ref);if(!d.exists)return {status:409};const old=d.data();if(!validChoice(old))return {status:409};if(old.details&&(old.details.service!==details.service||old.details.duration!==details.duration||JSON.stringify(old.details.hours)!==JSON.stringify(details.hours)))return {status:409};const slug=testSlug(uid),catalogue=db.collection('previewBusinesses').doc(slug),existing=await tx.get(catalogue);
        if(existing.exists&&existing.data().syntheticOwner!==uid)return {status:409};
        await require('./subscriber-shop.cjs').provision(tx,catalogue,uid,!old.details&&!existing.exists);
        if(!old.details)tx.update(ref,{details});
        if(!existing.exists)tx.create(catalogue,{syntheticOwner:uid,business:{slug,name:old.name,published:true,acceptingBookings:false},services:[{id:'initial-service',name:details.service,durationMinutes:details.duration,price:0,active:true}],staff:[{id:'initial-staff',name:'Test professional',active:true,serviceIds:['initial-service']}],workingHours:Object.fromEntries(days.map(day=>[day,{open:details.hours[0],close:details.hours[1]}]))});
        return {status:200,setup:{name:old.name,...(old.paymentPreference?{paymentPreference:old.paymentPreference}:{}),details,slug}};});
        if(result.status!==200)return fail(result.status);
        return res.json({synthetic:true,acceptingBookings:false,setup:result.setup});
      }
      if(!b||Object.keys(b).some(key=>!['name','paymentPreference'].includes(key))||typeof b.name!=='string'||b.name.trim().length<2||b.name.trim().length>80)return fail(400);
      const name=b.name.trim();
      const preference=b.paymentPreference;
      if(preference!==undefined&&!paymentChoices.has(preference))return fail(400);
      const savedPreference=preference===undefined?{}:{paymentPreference:preference};
      const result=await db.runTransaction(async tx=>{const d=await tx.get(ref);if(d.exists)return validChoice(d.data())&&d.data().name===name&&(d.data().paymentPreference??'later')===(preference??'later')?200:409;tx.create(ref,{name,...savedPreference,synthetic:true,acceptingBookings:false});return 201;});
      if(result===409)return fail(409);
      return res.status(result).json({synthetic:true,acceptingBookings:false,setup:{name,...savedPreference}});
    }catch{return fail(503);}
  }
  if(['/api/business-booking','/api/business-manage'].includes(req.path)){
    const body=req.body;
    if(!body||typeof body.slug!=='string'||!Object.hasOwn(files,body.slug))return fail(400);
    if(claims.previewBusiness!==body.slug)return fail(403);
    try{
      const tx=require('./transactions.cjs');
      let result;
      if(req.path==='/api/business-booking'){
        const keys=['slug','service','staff','date','start','key','customer'];
        if(Object.keys(body).length!==keys.length||keys.some(k=>typeof body[k]!=='string')||!/^[-a-zA-Z0-9]{1,128}$/.test(body.customer))return fail(400);
        const customer=await getAuth().getUser(body.customer).catch(()=>null);
        if(!customer||customer.disabled||customer.customClaims?.previewBusiness)return fail(400);
        const membership=await getFirestore().collection('previewBusinesses').doc(body.slug).collection('appointments').where('owner','==',customer.uid).limit(1).get();
        if(membership.empty||membership.docs[0].data().synthetic!==true)return fail(404);
        const {customer:ignored,...input}=body;
        result=await tx.book(input,customer.uid,{uid,business:claims.previewBusiness});
      }else{
        const keys=['slug','id','action','revision',...(body.action==='reschedule'?['date','start']:[])];
        if(Object.keys(body).length!==keys.length||keys.some(k=>k==='revision'?!Number.isInteger(body[k]):typeof body[k]!=='string'))return fail(400);
        result=await tx.manage(body,uid,{uid,business:claims.previewBusiness});
      }
      // Membership denials must use the same generic error as a business scope denial.
      if(result.status===403)return fail(403);
      // Keep the generic conflict response for rejected cancellation replays.
      if(req.path==='/api/business-manage'&&body.action==='cancel'&&result.status===409)return fail(409);
      // A fresh cancellation increments the revision. Zero can only acknowledge an existing cancellation.
      if(req.path==='/api/business-manage'&&body.action==='cancel'&&result.status===200&&result.revision===0){
        if(body.revision!==0)return fail(409);
        return res.json({synthetic:true,acceptingBookings:false,revision:0,alreadyCancelled:true,slug:body.slug,id:body.id});
      }
      return res.status(result.status).json({synthetic:true,acceptingBookings:false,...(result.id?{id:result.id}:{}),...(Number.isInteger(result.revision)?{revision:result.revision}:{})});
    }catch{return fail(503);}
  }
  if(req.path==='/api/business-customers'){
    const {slug,pageSize,after,customerId,search}=req.query;
    const directoryText=value=>typeof value==='string'&&!/[\u0000-\u001f\u007f-\u009f\uD800-\uDFFF]/u.test(value);
    const directoryId=value=>directoryText(value)&&value.trim().length>0&&value.length<=128&&!value.includes('/');
    const searching=search!==undefined;
    if(searching&&(!directoryText(search)||search.trim().length<2||search.length>80||pageSize===undefined||customerId!==undefined))return fail(400);
    const normalize=value=>value.normalize('NFKC').trim().toLowerCase();
    const exact=customerId!==undefined;
    if(exact&&(!directoryId(customerId)||pageSize!==undefined||after!==undefined))return fail(400);
    const paged=pageSize!==undefined;
    if(Object.keys(req.query).some(k=>!['slug','pageSize','after','customerId','search'].includes(k))||typeof slug!=='string'||!Object.hasOwn(files,slug))return fail(400);
    if((paged&&(typeof pageSize!=='string'||!/^\d{1,3}$/.test(pageSize)||Number(pageSize)<1||Number(pageSize)>100))||(after!==undefined&&(!paged||!directoryId(after))))return fail(400);
    if(claims.previewBusiness!==slug)return fail(403);
    try{
      const db=getFirestore(),ref=db.collection('previewBusinesses').doc(slug);
      const result=await db.runTransaction(async tx=>{
      if(!(await require('./transactions.cjs').allowed(tx,ref,{uid,business:claims.previewBusiness},'READ_CUSTOMERS')))return {status:403};
      const c=(await tx.get(ref)).data();
      if(!c||c.business.slug!==slug||c.business.acceptingBookings!==false)return {status:404};
      const appointments=ref.collection('appointments');
      // Keep appointment details out of the directory read, including exact lookups.
      const source=exact?appointments.where('owner','==',customerId).where('synthetic','==',true).limit(1):appointments.limit(paged?5001:501);
      const rows=await tx.get(source.select('owner','synthetic'));
      if(!exact&&rows.size>(paged?5000:500))return {status:503};
      let ids=[...new Set(rows.docs.map(d=>d.data()).filter(a=>a.synthetic===true&&typeof a.owner==='string').map(a=>a.owner))];
      if(paged)ids=ids.sort().filter(id=>after===undefined||id>after);
      const customers=[],size=paged?Number(pageSize):Infinity;
      const term=searching?normalize(search):null;
      // Resolve in UID order. A disabled, missing or staff identity must never become a cursor.
      for(let offset=0;offset<ids.length&&customers.length<=size;offset+=100){
        const group=ids.slice(offset,offset+100);
        const batch=await getAuth().getUsers(group.map(uid=>({uid})));
        const users=new Map(batch.users.map(user=>[user.uid,user]));
        for(const id of group){
          const u=users.get(id);
          if(!u||u.disabled||u.customClaims?.previewBusiness)continue;
          const label=u.displayName||u.email||'Test customer '+u.uid.slice(0,8);
          if(searching&&!normalize(label).includes(term))continue;
          customers.push({id:u.uid,label});
          if(customers.length>size)break;
        }
      }
      const nextCursor=customers.length>size?customers[size-1].id:null;
      if(nextCursor!==null)customers.pop();
      return {status:200,body:{slug,previewOnly:true,acceptingBookings:false,customers,...(paged?{nextCursor}:{})}};
      });
      return result.status===200?res.json(result.body):fail(result.status);
    }catch{return fail(503);}
  }
  if(req.path==='/api/business-calendar'){
    const {slug,date}=req.query;
    if(Object.keys(req.query).length!==2||typeof slug!=='string'||!Object.hasOwn(files,slug)||typeof date!=='string'||!/^\d{4}-\d{2}-\d{2}$/.test(date))return fail(400);
    const day=new Date(date+'T00:00:00Z');
    if(!Number.isFinite(+day)||day.toISOString().slice(0,10)!==date)return fail(400);
    if(claims.previewBusiness!==slug)return fail(403);
    try{
      const db=getFirestore(),ref=db.collection('previewBusinesses').doc(slug);
      const result=await db.runTransaction(async tx=>{
      if(!(await require('./transactions.cjs').allowed(tx,ref,{uid,business:claims.previewBusiness},'READ_CALENDAR')))return {status:403};
      const c=(await tx.get(ref)).data();
      if(!c||c.business.slug!==slug||c.business.acceptingBookings!==false)return {status:404};
      const rows=await tx.get(ref.collection('appointments').where('date','==',date).limit(501).select(...calendarFields));
      if(rows.size>500)return {status:503};
      const appointments=rows.docs.filter(d=>d.data().synthetic===true).map(d=>{const a=d.data();return {id:d.id,date:a.date,start:a.start,end:a.end,status:a.status,revision:readableRevision(a),serviceId:a.serviceId,staffId:a.staffId,service:c.services.find(s=>s.id===a.serviceId)?.name||'Service',staff:c.staff.find(s=>s.id===a.staffId)?.name||'Professional'};}).sort((a,b)=>a.start.localeCompare(b.start));
      return {status:200,body:{slug,date,previewOnly:true,acceptingBookings:false,appointments}};
      });
      return result.status===200?res.json(result.body):fail(result.status);
    }catch{return fail(503);}
  }
  if(req.path==='/api/customer-history'){
    const {slug}=req.query;
    if(Object.keys(req.query).length!==1||typeof slug!=='string'||(!Object.hasOwn(files,slug)&&!/^test-[a-f0-9]{32}$/.test(slug)))return fail(400);
    try{
      const db=getFirestore(),ref=db.collection('previewBusinesses').doc(slug);
      // Read the publication decision, catalogue and customer rows at one point in time.
      const result=await db.runTransaction(async tx=>{
        const c=(await tx.get(ref)).data();
        if(!c||(!Object.hasOwn(files,slug)&&(!c.syntheticOwner||testSlug(c.syntheticOwner)!==slug))||
           c.business?.slug!==slug||c.business.published!==true||c.business.acceptingBookings!==false)return {status:404};
        const rows=await tx.get(ref.collection('appointments').where('owner','==',uid).limit(101).select(...calendarFields));
        if(rows.size>100)return {status:503};
        const appointments=rows.docs.filter(d=>d.data().synthetic===true).map(d=>{
          const a=d.data();
          return {id:d.id,date:a.date,start:a.start,end:a.end,status:a.status,revision:readableRevision(a),
            serviceId:a.serviceId,staffId:a.staffId,service:c.services.find(s=>s.id===a.serviceId)?.name||'Service',
            staff:c.staff.find(s=>s.id===a.staffId)?.name||'Professional'};
        }).sort((a,b)=>(a.date+a.start).localeCompare(b.date+b.start));
        return {status:200,appointments};
      },{readOnly:true});
      if(result.status!==200)return fail(result.status);
      return res.json({previewOnly:true,acceptingBookings:false,appointments:result.appointments});
    }catch{return fail(503);}
  }
  if(req.path==='/api/synthetic-manage'){
    if(req.method!=='POST'||req.get('X-Boustio-Synthetic')!=='emulator-test'||!req.is('application/json'))return fail(403);
    const body=req.body,keys=['slug','id','action','revision',...(body?.action==='reschedule'?['date','start']:[])];
    if(!body||Object.keys(body).length!==keys.length||keys.some(k=>k==='revision'?!Number.isInteger(body[k]):typeof body[k]!=='string'))return fail(400);
    try{const result=await require('./transactions.cjs').manage(body,uid);return res.status(result.status).json({synthetic:true,acceptingBookings:false,revision:result.revision});}catch{return fail(503);}
  }
  if(req.path==='/api/synthetic-booking'){
    if(req.method!=='POST'||req.get('X-Boustio-Synthetic')!=='emulator-test'||!req.is('application/json'))return fail(403);
    const keys=['slug','service','staff','date','start','key'];
    if(Object.hasOwn(req.body??{},'checkout')){
      if(claims.previewBusiness||claims.firebase?.sign_in_provider!=='password'||!/^test-[a-f0-9]{32}$/.test(req.body.slug))return fail(403);
      if(typeof req.body.checkout!=='string')return fail(400);
      keys.push('checkout');
    }
    if(!req.body||Object.keys(req.body).length!==keys.length||keys.some(k=>typeof req.body[k]!=='string'))return fail(400);
    try{const result=await require('./transactions.cjs').book(req.body,uid);
      if(result.status===410)return res.status(410).json({synthetic:true,acceptingBookings:false,status:'cancelled'});
      if(result.status>=400&&req.body.checkout!==undefined)return fail(result.status);if(result.quote)return res.json({synthetic:true,acceptingBookings:false,quote:result.quote});return res.status(result.status).json({synthetic:true,acceptingBookings:false,...(result.id?{id:result.id}:{})});}catch{return fail(503);}
  }
  if(req.method!=='GET')return fail(405);
  const route=req.path;
  const keys=route==='/api/availability'?['slug','service','staff','date']:['slug'];
  if(!['/api/public-business','/api/catalogue','/api/availability'].includes(route))return fail(404);
  if(Object.keys(req.query).some(k=>!keys.includes(k))||keys.some(k=>typeof req.query[k]!=='string'))return fail(400);
  const {slug,service,staff,date}=req.query;
  if(!Object.hasOwn(files,slug)&&!/^test-[a-f0-9]{32}$/.test(slug))return fail(404);
  try{
    const ref=getFirestore().collection('previewBusinesses').doc(slug);
    const snapshot=await ref.get();
    if(!snapshot.exists)return fail(404);
    const c=snapshot.data();
    if(!Object.hasOwn(files,slug)&&(!c.syntheticOwner||testSlug(c.syntheticOwner)!==slug))return fail(404);
    if(c.business.slug!==slug||c.business.published!==true||c.business.acceptingBookings!==false)return fail(404);
    const profile={slug,name:c.business.name,acceptingBookings:false};
    if(route==='/api/public-business')return res.json(profile);
    const services=c.services.filter(s=>s.active===true).map(({id,name,durationMinutes,price})=>({id,name,durationMinutes,price}));
    const members=c.staff.filter(s=>s.active===true);
    if(route==='/api/catalogue')return res.json({business:profile,services,staff:members.map(({id,name,serviceIds})=>({id,name,serviceIds}))});
    const s=services.find(x=>x.id===service),m=members.find(x=>x.id===staff&&x.serviceIds.includes(service));
    if(!s||!m||!/^\d{4}-\d{2}-\d{2}$/.test(date))return fail(400);
    const d=new Date(date+'T00:00:00Z');
    if(!Number.isFinite(+d)||d.toISOString().slice(0,10)!==date)return fail(400);
    const today=new Intl.DateTimeFormat('en-CA',{timeZone:'Europe/London',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date());
    if(date<=today)return fail(400);
    const day=days[d.getUTCDay()],h=(m.weeklySchedule||c.workingHours)[day];
    const blocks=[...(m.weeklyBreaks||[]).filter(x=>x.day===day),...(m.timeOff||[]).filter(x=>x.date===date)];
    const appointments=await ref.collection('appointments').where('date','==',date).get();
    for(const doc of appointments.docs){const a=doc.data();if(a.staffId===staff&&a.status!=='cancelled')blocks.push(a);}
    const slots=[];
    if(h&&Number.isInteger(s.durationMinutes)&&s.durationMinutes>0&&blocks.every(x=>minutes(x.start)<minutes(x.end))){
      for(let t=Math.ceil(minutes(h.open)/15)*15;t+s.durationMinutes<=minutes(h.close);t+=15){
        if(!blocks.some(x=>t<minutes(x.end)&&t+s.durationMinutes>minutes(x.start)))slots.push(String(Math.floor(t/60)).padStart(2,'0')+':'+String(t%60).padStart(2,'0'));
      }
    }
    return res.json({slug,previewOnly:true,acceptingBookings:false,slots});
  }catch{return fail(503);}
});
