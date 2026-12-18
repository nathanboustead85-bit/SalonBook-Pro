'use strict';
const {basketSignature,matchesBasket}=require('./return-evidence.cjs');
const {withLease}=require('./booking-lease.cjs');
const {createHash}=require('node:crypto');
const {startTrial}=require('../commercial/subscription-lifecycle.cjs');
const {entitlement}=require('../commercial/subscription-entitlements.cjs');

const slugFor=uid=>'test-'+createHash('sha256').update(uid).digest('hex').slice(0,32);
const validSlug=slug=>typeof slug==='string' && /^test-[a-f0-9]{32}$/.test(slug);
const exact=(object,keys)=>object && typeof object==='object' && !Array.isArray(object) &&
  Object.keys(object).length===keys.length && keys.every(key=>Object.hasOwn(object,key));
const clean=(v,max)=>typeof v==='string' && v.length<=max && !/[\u0000-\u001f]/.test(v);
const productLimit=200;
const units=n=>Number.isSafeInteger(n) && n>=0 && n<=9999;
function refs(business){
  const privateData=business.collection('privatePreview');
  return {subscription:privateData.doc('subscription'),shop:privateData.doc('shop')};
}

// Called only during authenticated setup. Replays cannot reset a trial or overwrite a shop.
async function provision(tx,business,uid,firstSetup){
  if(business.id!==slugFor(uid))throw Error('Invalid scope');
  const {subscription,shop}=refs(business);
  const [record,existing]=await Promise.all([tx.get(subscription),tx.get(shop)]);
  const now=Date.now();
  if(existing.exists)return;
  if(!record.exists && !firstSetup)return;
  const plan=record.exists?record.data():startTrial(null,business.id,now);
  if(!entitlement(plan,business.id,now).commercialAccess)return;
  if(!record.exists)tx.create(subscription,plan);
  tx.create(shop,{synthetic:true,business:business.id,owner:uid,listed:false,revision:0,products:[]});
}

const label=(v,max)=>clean(v,max)&&v===v.trim()&&!/[<>\u007f-\u009f\u202a-\u202e\u2066-\u2069]/.test(v);
// 128 x 128 RGB pixels. Eight thumbnails leave room for the existing 200 products.
const pixels=value=>typeof value==='string'&&value.length===65536&&!/[^A-Za-z0-9+/]/.test(value);
const sellingPrice=p=>p.salePrice??p.price;
const productId=id=>typeof id==='string'&&/^[a-z0-9-]{1,40}$/.test(id);
const productPrice=price=>Number.isSafeInteger(price)&&price>0&&price<=99999999;
function product(p){
  const sale=p!=null&&Object.hasOwn(p,'salePrice');
  if(sale&&(!Number.isSafeInteger(p.salePrice)||p.salePrice<=0||p.salePrice>=p.price))return false;
  const picture=p!=null&&Object.hasOwn(p,'picture');
  const featured=p!=null&&Object.hasOwn(p,'featured');
  if(picture&&!['pump','dropper','tube','tin'].includes(p.picture))return false;
  if(featured&&typeof p.featured!=='boolean')return false;
  const categorized=p!=null&&Object.hasOwn(p,'category');
  if(categorized&&(!label(p.category,32)||!p.category))return false;
  return exact(p,['id','name','description','price','stock','visible',...(sale?['salePrice']:[]),...(categorized?['category']:[]),...(picture?['picture']:[]),...(featured?['featured']:[])]) &&
    productId(p.id) && clean(p.name,70) && p.name.trim().length>0 &&
    clean(p.description,250) && productPrice(p.price) &&
    units(p.stock) && typeof p.visible==='boolean';
}
const denied={status:403}, absent={status:404}, invalid={status:400};
function valuation(state,reserved){
  const totals={available:0,reserved:0,availableCost:0,reservedCost:0,missing:0};
  for(const p of state.products){
    const held=reserved.get(p.id)||0,cost=state.costs?.['p_'+p.id];
    totals.available+=p.stock;
    totals.reserved+=held;
    if(cost==null)totals.missing+=p.stock+held;
    else{
      totals.availableCost+=p.stock*cost;
      totals.reservedCost+=held*cost;
    }
  }
  return totals;
}
// Only timestamps belong in customer history. Actor IDs remain in the private audit.
// Project only customer-facing values. Future internal fields stay private by default.
function validReceiptLine(line){
  return line&&(line.id===undefined||productId(line.id))&&clean(line.name,70)&&line.name.trim().length>0&&
    Number.isSafeInteger(line.quantity)&&line.quantity>0&&line.quantity<=99&&productPrice(line.price);
}
function returnSelection(lines,quantities,reason){
  if(!['Changed mind','Damaged','Wrong item','Other'].includes(reason)||!Array.isArray(quantities)||
     quantities.length!==lines.length||quantities.some((q,i)=>!units(q)||q>lines[i].quantity))return null;
  const selected=lines.map((line,i)=>({...line,quantity:quantities[i]})).filter(l=>l.quantity);
  const amount=selected.reduce((sum,l)=>sum+l.price*l.quantity,0);
  return Number.isSafeInteger(amount)&&amount>0?{selected,amount,reason,quantities}:null;
}
function validReturnTimeline(item,earliest){
  const {timestamp}=require('./return-evidence.cjs');
  const has=key=>Object.hasOwn(item,key);
  const since=(key,start)=>timestamp(item[key])&&item[key]>=start;
  if(!since('requestedAt',earliest))return false;
  if(item.status==='requested'?has('reviewedAt'):!since('reviewedAt',item.requestedAt))return false;
  if(has('restockedAt')&&(item.kind!=='return'||item.status!=='approved'||
     !since('restockedAt',item.reviewedAt)))return false;
  if(!has('queuedAt'))return !['refundAttempt','refundStatus','refundAt','retryRequestedAt'].some(has);
  if(item.status!=='approved'||!since('queuedAt',item.reviewedAt))return false;
  if(has('refundAttempt')&&(!Number.isSafeInteger(item.refundAttempt)||item.refundAttempt<1))return false;
  if(!has('refundStatus'))return !has('refundAt')&&!has('retryRequestedAt');
  if(!['confirmed','failed','cancelled'].includes(item.refundStatus)||!since('refundAt',item.queuedAt))return false;
  return !has('retryRequestedAt')||(item.refundStatus!=='confirmed'&&since('retryRequestedAt',item.refundAt));
}
function validReceipt(order){
  const {lines,status,total,createdAt,preparingAt,readyAt,resolvedAt,returnCase}=order;
  const time=n=>Number.isSafeInteger(n)&&n>0&&n<=8640000000000000;
  if(!Array.isArray(lines)||!lines.length||lines.length>20||!lines.every(validReceiptLine)||
     total!==lines.reduce((n,line)=>n+line.quantity*line.price,0)||
     !['pending','fulfilled','cancelled'].includes(status)||
     !matchesBasket(order))return false;
  if(!time(createdAt)||(preparingAt!=null&&(!time(preparingAt)||preparingAt<createdAt))||
     (readyAt!=null&&(!time(readyAt)||preparingAt==null||readyAt<preparingAt)))return false;
  // Historical completed orders can lack a resolution timestamp.
  if(resolvedAt!=null&&(status==='pending'||!time(resolvedAt)||resolvedAt<(readyAt??preparingAt??createdAt)))return false;
  if(returnCase==null)return true;
  if(status!=='fulfilled'||!['return','refund'].includes(returnCase.kind)||
     !['requested','approved','declined'].includes(returnCase.status)||!validReturnTimeline(returnCase,resolvedAt??readyAt??preparingAt??createdAt))return false;
  if(!['selected','amount','reason','quantities'].some(key=>Object.hasOwn(returnCase,key)))return true;
  const expected=returnSelection(lines,returnCase.quantities,returnCase.reason);
  const selected=returnCase.selected;
  return expected!==null&&expected.amount===returnCase.amount&&Array.isArray(selected)&&
    selected.length===expected.selected.length&&selected.every((line,i)=>{
      const original=expected.selected[i];
      return validReceiptLine(line)&&line.id===original.id&&line.name===original.name&&
        line.price===original.price&&line.quantity===original.quantity;
    });
}
// Count reservations the same way for inventory, fulfilment and returns.
// A damaged receipt must never release stock into a different basket.
function reservePending(order,available,held,now){
  if(order.status!=='pending'||!validReceipt(order)||
     (order.readyAt??order.preparingAt??order.createdAt)>now)return false;
  for(const {id,quantity} of order.lines){
    const total=(held.get(id)||0)+quantity;
    if(!available.has(id)||!units(total+available.get(id)))return false;
    held.set(id,total);
  }
  return true;
}
function receiptLine({id,name,quantity,price}){
  return {...(id!==undefined?{id}:{}),name,quantity,price};
}
function receiptReturn(item){
  const result={};
  for(const key of ['kind','status','requestedAt','reviewedAt','restockedAt','queuedAt',
    'refundStatus','refundAt','refundAttempt','retryRequestedAt','amount','reason']){
    if(Object.hasOwn(item,key)&&['string','number'].includes(typeof item[key]))result[key]=item[key];
  }
  if(Array.isArray(item.selected))result.selected=item.selected.map(receiptLine);
  if(Array.isArray(item.quantities)&&item.quantities.every(units))result.quantities=item.quantities;
  return result;
}
function progress(order){
  const {preparingAt,readyAt}=order;
  return {...(preparingAt?{preparingAt}:{}),...(readyAt?{readyAt}:{})};
}
const periodMs=30*86400000;
const validHeader=value=>['classic','lagoon','pearl'].includes(value);
function shopComparison(fulfilled,statements,now){
  const {settlements}=require('./financial-report.cjs');
  function period(end){
    const orders=fulfilled.filter(o=>o.status==='fulfilled'&&Number.isSafeInteger(o.resolvedAt)&&
      o.resolvedAt>end-periodMs&&o.resolvedAt<=end);
    const result=settlements(orders,statements,'','',now);
    const complete=result.netSales!==null&&result.products.length>0&&
      result.products.every(p=>Number.isSafeInteger(p.profit))&&
      result.products.reduce((n,p)=>n+p.revenue,0)===result.netSales;
    return {orders:orders.length,matched:result.matched,gross:orders.reduce((n,o)=>n+o.total,0),
      refunds:result.refunds,net:result.netSales,
      profit:complete?result.products.reduce((n,p)=>n+p.profit,0):null};
  }
  // Same open-start, closed-end boundaries as the two summary periods.
  const step=periodMs/6;
  const buckets=Array.from({length:12},(_,i)=>({end:now-(11-i)*step,gross:0,orders:0}));
  for(const o of fulfilled){
    if(o.status!=='fulfilled'||!Number.isSafeInteger(o.resolvedAt))continue;
    const bucket=buckets[11-Math.floor((now-o.resolvedAt)/step)];
    if(bucket){bucket.gross+=o.total;bucket.orders++;}
  }
  const current=period(now),previous=period(now-periodMs);
  return {current,previous,buckets:current.orders||previous.orders?buckets:[]};
}

function shopAnalytics(orders,now){
  const products=new Map();
  let count=0,sales=0,timed=0,elapsed=0;
  for(const order of orders){
    const {resolvedAt,createdAt}=order;
    if(order.status!=='fulfilled'||!Number.isSafeInteger(resolvedAt)||resolvedAt<=now-30*86400000||resolvedAt>now)continue;
    count++;
    if(Number.isSafeInteger(createdAt)&&createdAt>0&&createdAt<=resolvedAt){
      timed++;
      elapsed+=resolvedAt-createdAt;
    }
    for(const {id,name,price,quantity} of order.lines){
      const row=products.get(id)??{id,name,sales:0,profit:0};
      row.sales+=price*quantity;
      sales+=price*quantity;
      const cost=order.costs?.['p_'+id];
      if(!Number.isSafeInteger(cost)||cost<0)row.profit=null;
      else if(row.profit!==null)row.profit+=(price-cost)*quantity;
      products.set(id,row);
    }
  }
  const rows=[...products.values()].sort((a,b)=>b.sales-a.sales||a.id.localeCompare(b.id));
  return {count,sales,timed,minutes:timed?Math.round(elapsed/timed/60000):null,rows};
}

// Older stock snapshots omit review dates or prices. Check the evidence
// they carry without treating a refund as a physical stock movement.
function recoveredStock(order,now){
  const c=order.returnCase;
  if(c?.status!=='approved'||c.kind!=='return')return false;
  const {timestamp}=require('./return-evidence.cjs');
  if(order.total!==undefined&&(!timestamp(c.requestedAt)||!Number.isSafeInteger(order.total)))return false;
  let last=order.resolvedAt;
  for(const field of ['requestedAt','reviewedAt','restockedAt']){
    if(field!=='restockedAt'&&!Object.hasOwn(c,field))continue;
    const at=c[field];
    if(!timestamp(at)||at<last||at>now)return false;
    last=at;
  }
  const quantities=c.quantities??order.lines.map(line=>line.quantity);
  if(!Array.isArray(quantities)||quantities.length!==order.lines.length||
     !quantities.every((q,i)=>Number.isSafeInteger(q)&&q>=0&&q<=order.lines[i].quantity))return false;
  if(order.total!==undefined||c.amount!==undefined){
    const amount=order.lines.reduce((sum,line,i)=>sum+line.price*quantities[i],0);
    if(!Number.isSafeInteger(amount)||amount<=0||amount>order.total||amount!==(c.amount??order.total))return false;
  }
  return true;
}

function stockPerformance(state,fulfilled,reserved,now){
  const sales=new Map();
  for(const order of fulfilled){
    if(!Number.isSafeInteger(order.resolvedAt)||order.resolvedAt<=now-30*86400000||order.resolvedAt>now)continue;
    const c=order.returnCase;
    const restored=recoveredStock(order,now);
    order.lines.forEach((l,i)=>{
      const returned=restored?(c.quantities?.[i]??l.quantity):0;
      sales.set(l.id,(sales.get(l.id)||0)+l.quantity-returned);
    });
  }
  const rows=state.products.map(p=>{
    const sold=sales.get(p.id)||0,held=reserved.get(p.id)||0;
    const supply=sold+p.stock+held;
    const threshold=state.thresholds?.['p_'+p.id]??3;
    const target=Math.min(9999-held,Math.max(threshold+1,Math.ceil(sold*14/30)));
    const suggest=p.visible&&sold>0?Math.max(0,target-p.stock):0;
    return {id:p.id,name:p.name,sold,available:p.stock,held,suggest,
      rate:supply?Number((100*sold/supply).toFixed(1)):null,
      slow:p.visible&&p.stock>0&&sold*5<supply};
  });
  return rows.sort((a,b)=>b.sold-a.sold||a.name.localeCompare(b.name)||a.id.localeCompare(b.id));
}

async function access(db,body,actor){
  if(process.env.FUNCTIONS_EMULATOR!=='true'||process.env.GCLOUD_PROJECT!=='demo-boustio-backend'||
     process.env.FIRESTORE_EMULATOR_HOST!=='127.0.0.1:8080')throw Error('Emulator required');
  if(!validSlug(body?.slug))return invalid;
  const {slug,action}=body;
  if(!actor && action!=='public')return denied;
  const rewards=['myRewards','joinRewards','leaveRewards'].includes(action);
  const checkingReturn=action==='checkReturn';
  const checkout=checkingReturn||action==='requestReturn'||action==='checkOrder'||rewards||action==='checkout'||action==='history';
  if(checkout && (!actor || actor.previewBusiness || actor.firebase?.sign_in_provider!=='password' ||
      slugFor(actor.uid)===slug))return denied;
  if(actor && !checkout && (actor.firebase?.sign_in_provider!=='password' ||
    (actor.previewBusiness ? actor.previewBusiness!==slug : slugFor(actor.uid)!==slug)))return denied;
  const business=db.collection('previewBusinesses').doc(slug);
  const {subscription,shop}=refs(business);
  const run=()=>db.runTransaction(async tx=>{
    // Batch the access checks for repeated customer reads. Keep order data
    // behind the tenant, subscription and storefront checks below.
    const [businessDoc,planDoc,shopDoc]=checkingReturn||action==='checkOrder'||action==='history'?
      await tx.getAll(business,subscription,shop):
      await Promise.all([tx.get(business),tx.get(subscription),tx.get(shop)]);
    const profile=businessDoc.data(),plan=planDoc.data(),state=shopDoc.data();
    const unavailable=actor?denied:absent;
    const hasAccessAt=at=>plan?.businessId===slug&&Number.isSafeInteger(plan.startedAt)&&
      plan.startedAt<=at&&entitlement(plan,slug,at).commercialAccess;
    if(!profile?.syntheticOwner || slugFor(profile.syntheticOwner)!==slug ||
       profile.business?.slug!==slug || profile.business.acceptingBookings!==false ||
       state?.synthetic!==true || state.business!==slug || state.owner!==profile.syntheticOwner ||
       !hasAccessAt(Date.now()))return unavailable;
    if((Object.hasOwn(state,'headerStyle')&&!validHeader(state.headerStyle))||
       (Object.hasOwn(state,'collectionTitle')&&!label(state.collectionTitle,48))||
       (Object.hasOwn(state,'welcome')&&!label(state.welcome,160))||
       !Array.isArray(state.products)||state.products.length>productLimit||!state.products.every(product)||
       new Set(state.products.map(p=>p.id)).size!==state.products.length||
       !Number.isSafeInteger(state.revision)||typeof state.listed!=='boolean')return unavailable;
    const photos=state.photos??{};
    if(typeof photos!=='object'||Array.isArray(photos)||Object.keys(photos).length>8||
      Object.entries(photos).some(([key,value])=>!pixels(value)||!state.products.some(p=>'p_'+p.id===key)))return unavailable;
    const delivery=state.delivery===true;
    // The same buyer and basket can appear in multiple shops or checkouts.
    // Keep the original document identity through recovery, even after a move.
    // Older orders lack this field and retain their existing receipt checks.
    const orderSource=id=>createHash('sha256').update(slug+':order:'+id).digest('hex');
    const inScope=(order,id)=>order&&(!Object.hasOwn(order,'checkoutSource')||
      order.checkoutSource===orderSource(id));
    const summary={synthetic:true,acceptingOrders:false,slug,name:profile.business.name};
    const logoRef=business.collection('privatePreview').doc('shopLogo');
    async function readLogo(){
      const value=(await tx.get(logoRef)).data()?.pixels;
      return pixels(value)?value:null;
    }
    if(!actor){
      if(!state.listed||profile.business.published!==true)return absent;
      const logo=await readLogo();
      if(!hasAccessAt(Date.now()))return unavailable;
      return {status:200,body:{...summary,...(logo?{logo}:{}),...(delivery?{delivery:true}:{}),...(state.welcome?{welcome:state.welcome}:{}),
        ...(state.headerStyle?{headerStyle:state.headerStyle}:{}),
        ...(state.collectionTitle&&state.products.some(p=>p.visible&&p.featured)?{collectionTitle:state.collectionTitle}:{}),products:state.products.filter(p=>p.visible).map(p=>({
        id:p.id,name:p.name,...(photos['p_'+p.id]?{photo:photos['p_'+p.id]}:{}),...(p.picture?{picture:p.picture}:{}),...(p.featured?{featured:true}:{}),
        ...(p.category?{category:p.category}:{}),description:p.description,price:sellingPrice(p),...(p.salePrice?{regularPrice:p.price}:{}),inStock:p.stock>0
      }))}};
    }
    const orders=business.collection('practiceOrders');
    const conflict={status:409};
    // Protect both the stock ledger key and the optimistic edit version.
    // Check only after replay handling so the last receipt remains recoverable.
    const canAdvance=state.revision>=0&&state.revision<Number.MAX_SAFE_INTEGER;
    const ledger=shop.collection('stockMovements');
    const previous=new Map(state.products.map(p=>[p.id,p.stock]));
    const movements=[];
    function record(reason,orderId=null,lines=[],at=Date.now()){
      const quantities=new Map(lines.map(l=>[l.id,l.quantity]));
      const changes=[];
      for(const p of state.products){
        const before=previous.get(p.id)??0;
        if(before===p.stock&&!quantities.has(p.id))continue;
        changes.push({id:p.id,name:p.name,before,after:p.stock,quantity:quantities.get(p.id)??Math.abs(p.stock-before)});
      }
      if(!changes.length)return;
      const revision=state.revision+1;
      const event={revision,at,reason,orderId,changes};
      tx.create(ledger.doc(String(revision)),{...event,actor:actor.uid});
      movements.unshift(event);
      movements.length=Math.min(50,movements.length);
    }
    if(rewards){
      const edit=action!=='myRewards';
      if(!exact(body,edit?['action','slug','revision']:['action','slug'])||
          edit&&(!Number.isSafeInteger(body.revision)||body.revision<0))return invalid;
      return require('./practice-loyalty.cjs').customer(tx,business,actor.uid,body,summary,hasAccessAt);
    }
    if(action==='restockReturn'||action==='queueRefund'||action==='requestRefundRetry'){
      if(actor.previewBusiness||actor.uid!==state.owner)return denied;
      const ref=orders.doc(body.id),doc=await tx.get(ref),order=doc.data(),item=order?.returnCase;
      if(!hasAccessAt(Date.now()))return unavailable;
      if(!inScope(order,body.id)||order.status!=='fulfilled'||item?.status!=='approved')return conflict;
      const {approvedAmount,ReturnEvidenceError,timestamp}=require('./return-evidence.cjs');
      let amount;
      try{
        amount=await approvedAmount(tx,doc,actor.uid,action==='requestRefundRetry');
      }catch(error){
        if(error instanceof ReturnEvidenceError)return conflict;
        throw error;
      }
      if(!hasAccessAt(Date.now()))return unavailable;
      if(action==='requestRefundRetry'){
        if(!item.queuedAt||!['failed','cancelled'].includes(item.refundStatus)||
           (item.refundAttempt??1)!==body.attempt)return conflict;
        const audit=ref.collection('returnEvents');
        const prior=(await tx.get(audit.doc(body.attempt===1?'refundResult':'refundResult-'+body.attempt))).data();
        if(!hasAccessAt(Date.now()))return unavailable;
        if(!prior?.requestKey||prior.actor!==actor.uid||prior.refundStatus!==item.refundStatus||prior.amount!==amount||
           !timestamp(prior.at)||prior.at<item.queuedAt||prior.at!==item.refundAt)return conflict;
        const requestRef=audit.doc('requestRetry-'+body.attempt);
        const request=(await tx.get(requestRef)).data();
        const at=Date.now();
        if(!hasAccessAt(at))return unavailable;
        if(Object.hasOwn(item,'retryRequestedAt')){
          if(!timestamp(item.retryRequestedAt)||item.retryRequestedAt<prior.at||
             request?.actor!==actor.uid||request.at!==item.retryRequestedAt||request.amount!==amount)return conflict;
        }else{
          if(request)return conflict;
          if(at<prior.at)return conflict;
          tx.create(requestRef,{actor:actor.uid,at,amount});
          tx.update(ref,{'returnCase.retryRequestedAt':at});
        }
        return {status:200,body:{...summary,retryRequested:true}};
      }
      const restock=action==='restockReturn',field=restock?'restockedAt':'queuedAt';
      if(restock){
        if(item.kind!=='return')return conflict;
        // A retry needs both halves of the original atomic restock. Never
        // infer success or repeat a movement from one surviving record.
        const event=(await tx.get(ref.collection('returnEvents').doc(action))).data();
        if(!hasAccessAt(Date.now()))return unavailable;
        if(event||Object.hasOwn(item,field)){
          if(!timestamp(item.restockedAt)||item.restockedAt<item.reviewedAt||
             event?.actor!==actor.uid||event.action!==action||
             event.at!==item.restockedAt||event.amount!==amount)return conflict;
        }
      }
      if(item[field])return {status:200,body:{...summary,returnCase:item}};
      if(restock&&!canAdvance)return conflict;
      const source=createHash('sha256').update(slug+':order:'+body.id).digest('hex');
      const evidence=await tx.get(restock?orders.where('status','==','pending'):
        business.collection('practiceSettlements').doc(source));
      const at=Date.now();
      if(!hasAccessAt(at))return unavailable;
      if(at<item.reviewedAt)return conflict;
      if(restock){
        const held=new Map(),available=new Map(state.products.map(p=>[p.id,p.stock]));
        for(const doc of evidence.docs)if(!inScope(doc.data(),doc.id)||!reservePending(doc.data(),available,held,at))return conflict;
        const lines=item.selected||order.lines;
        for(const line of lines){
          const product=state.products.find(p=>p.id===line.id);
          if(!product||!units(product.stock+line.quantity+(held.get(line.id)||0)))return conflict;
          product.stock+=line.quantity;
        }
        record('Return received',body.id,lines,at);
        tx.update(shop,{revision:state.revision+1,products:state.products});
      }else{
        const statement=evidence.data();
        const match=require('./financial-report.cjs').settlements([{...order,source,orderCreated:doc.createTime.toMillis()}],
          new Map([[source,statement]]),'','',at);
        if(!match.matched||match.gross-match.refunds<amount)return conflict;
      }
      const next={...item,[field]:at};
      tx.create(ref.collection('returnEvents').doc(action),{actor:actor.uid,at,action,amount});
      tx.update(ref,{returnCase:next});
      return {status:200,body:{...summary,returnCase:next}};
    }
    if(checkingReturn||action==='requestReturn'||action==='reviewReturn'){
      const request=checkingReturn||action==='requestReturn';
      if(!request&&(actor.previewBusiness||actor.uid!==state.owner))return denied;
      const specific=request&&Object.hasOwn(body,'quantities');
      if(checkingReturn&&!specific)return invalid;
      if(!exact(body,['action','slug','id',request?'kind':'decision',...(specific?['quantities','reason']:[])])||
         typeof body.id!=='string'||!/^[a-f0-9]{64}$/.test(body.id)||
         (request?!['return','refund'].includes(body.kind):!['approved','declined'].includes(body.decision)))return invalid;
      const ref=orders.doc(body.id),order=(await tx.get(ref)).data();
      if(!hasAccessAt(Date.now()))return unavailable;
      if(!order||(request&&order.customer!==actor.uid))return denied;
      if(!inScope(order,body.id)||order.status!=='fulfilled'||!validReceipt(order))return conflict;
      const prior=order.returnCase;
      const respond=returnCase=>({status:200,body:{...summary,...(checkingReturn?{lookupId:body.id,found:true}:{}),returnCase:receiptReturn(returnCase)}});
      let detail={};
      if(specific){
        const {quantities,reason}=body;
        detail=returnSelection(order.lines,quantities,reason);
        if(!detail||detail.amount>order.total)return invalid;
      }
      if(checkingReturn&&!prior)return {status:200,body:{...summary,lookupId:body.id,found:false}};
      if(request&&prior)return prior.kind===body.kind&&prior.reason===detail.reason&&
        JSON.stringify(prior.quantities)===JSON.stringify(detail.quantities)?respond(prior):conflict;
      if(!request&&prior?.status!=='requested')return prior?.status===body.decision?respond(prior):conflict;
      const at=Date.now();
      const next=request?{...detail,kind:body.kind,status:'requested',requestedAt:at}:
        {...prior,status:body.decision,reviewedAt:at};
      // A clock step must not leave a receipt that its own recovery read rejects.
      if(!validReceipt({...order,returnCase:next}))return conflict;
      tx.create(ref.collection('returnEvents').doc(request?'request':'decision'),
        {actor:actor.uid,at,kind:next.kind,status:next.status,...detail});
      tx.update(ref,{returnCase:next});
      return respond(next);
    }
    if(action==='history'){
      const paged=Object.hasOwn(body,'cursor'),limit=25;
      if(!exact(body,paged?['action','slug','cursor']:['action','slug']))return invalid;
      let query=orders.where('customer','==',actor.uid);
      if(paged){
        // A snapshot cursor includes Firestore's document ID tie-breaker.
        query=query.orderBy('createdAt','desc');
        if(body.cursor!==null){
          if(typeof body.cursor!=='string'||!/^[a-f0-9]{64}$/.test(body.cursor))return invalid;
          const marker=await tx.get(orders.doc(body.cursor));
          if(!hasAccessAt(Date.now()))return unavailable;
          if(!marker.exists||!inScope(marker.data(),marker.id)||marker.data().customer!==actor.uid||
             !Number.isSafeInteger(marker.data().createdAt))return absent;
          query=query.startAfter(marker);
        }
        query=query.limit(limit+1);
      }
      const rows=await tx.get(query);
      if(!hasAccessAt(Date.now()))return unavailable;
      const page=paged?rows.docs.slice(0,limit):rows.docs;
      if(page.some(doc=>!inScope(doc.data(),doc.id)||!validReceipt(doc.data())))return conflict;
      const sourceFor=doc=>orderSource(doc.id);
      const refs=page.filter(doc=>doc.data().status==='fulfilled')
        .map(doc=>business.collection('practiceSettlements').doc(sourceFor(doc)));
      const statements=new Map(refs.length?(await tx.getAll(...refs)).map(d=>[d.id,d.data()]):[]);
      if(refs.length&&!hasAccessAt(Date.now()))return unavailable;
      const history=page.map(doc=>{
        const {lines,total,status,createdAt,resolvedAt,method}=doc.data();
        const source=sourceFor(doc),statement=statements.get(source);
        let payment;
        if(status==='fulfilled'&&statement&&Number.isSafeInteger(resolvedAt)){
          const order={source,total,status,resolvedAt,orderCreated:doc.createTime.toMillis()};
          const match=require('./financial-report.cjs').settlements([order],statements,'','');
          if(match.matched){
            const events=statement.refundHistory;
            const complete=Array.isArray(events)&&events.every(e=>e&&Number.isSafeInteger(e.at)&&e.at>0&&
              e.at<=8640000000000000&&Number.isSafeInteger(e.amountMinor)&&e.amountMinor>0)&&
              events.reduce((sum,e)=>sum+e.amountMinor,0)===match.refunds;
            payment={paid:match.gross,refunded:match.refunds,
              history:complete?events.map(({at,amountMinor})=>({at,amountMinor})):null};
          }
        }
        return {id:doc.id,...progress(doc.data()),...(doc.data().returnCase?{returnCase:receiptReturn(doc.data().returnCase)}:{}),...(payment?{payment}:{}),...(method?{method}:{}),lines:lines.map(receiptLine),total,status,createdAt,resolvedAt:resolvedAt??null};
      });
      if(!paged)history.sort((a,b)=>b.createdAt-a.createdAt||a.id.localeCompare(b.id));
      const nextCursor=paged&&rows.docs.length>limit?page[limit-1].id:null;
      return {status:200,body:{...summary,history,...(paged?{nextCursor}:{})}};
    }
    if(checkout){
      if(!state.listed||profile.business.published!==true)return absent;
      const {key,items,method}=body;
      const selected=Object.hasOwn(body,'method');
      if(selected&&!['collection','delivery'].includes(method))return invalid;
      if(!exact(body,['action','slug','key','items',...(selected?['method']:[])])||typeof key!=='string'||
         !/^[a-f0-9-]{36}$/.test(key)||!Array.isArray(items)||!items.length||items.length>20)return invalid;
      const seen=new Set();
      for(const line of items){
        if(!exact(line,['id','quantity','price'])||!productId(line.id)||seen.has(line.id)||
           !Number.isSafeInteger(line.quantity)||line.quantity<1||line.quantity>99||
           !productPrice(line.price))return invalid;
        seen.add(line.id);
      }
      const id=createHash('sha256').update(JSON.stringify([actor.uid,key])).digest('hex');
      const ref=orders.doc(id);
      const prior=(await tx.get(ref)).data();
      // A checkout can wait on the order read across the subscription boundary.
      // Use the same decision time for the reservation and its inventory entry.
      const checkedAt=Date.now();
      if(!hasAccessAt(checkedAt))return unavailable;
      const signature=basketSignature(items,method);
      const receipt=order=>({status:200,body:{...summary,id,...(order.method?{method:order.method}:{}),total:order.total,status:order.status}});
      if(prior){
        // Compare with the original basket, independent of later catalogue edits.
        if(!inScope(prior,id)||prior.customer!==actor.uid||prior.signature!==signature||prior.method!==method||
           !validReceipt(prior)||prior.lines.length!==items.length||
           !items.every(({id,quantity,price},i)=>{
             const line=prior.lines[i];
             return line?.id===id&&line.quantity===quantity&&line.price===price;
           })||prior.total!==items.reduce((sum,line)=>sum+line.quantity*line.price,0))return conflict;
        return receipt(prior);
      }
      if(action==='checkOrder')return {status:200,body:{...summary,found:false,lookupId:id}};
      if(!canAdvance||method==='delivery'&&!delivery)return conflict;
      let total=0;
      const lines=[];
      for(const {id,quantity,price} of items){
        const p=state.products.find(item=>item.id===id);
        if(!p?.visible||p.stock<quantity||sellingPrice(p)!==price)return conflict;
        p.stock-=quantity;
        total+=sellingPrice(p)*quantity;
        lines.push({id,name:p.name,quantity,price:sellingPrice(p)});
      }
      // Private checkout snapshot. Receipt and catalogue projections exclude costs.
      const costs=Object.fromEntries(lines.map(line=>['p_'+line.id,state.costs?.['p_'+line.id]??null]));
      const order={checkoutSource:orderSource(id),customer:actor.uid,...(selected?{method}:{}),signature,lines,costs,total,status:'pending',createdAt:checkedAt};
      record('Reserved',id,lines,checkedAt);
      tx.create(ref,order);
      tx.update(shop,{revision:state.revision+1,products:state.products});
      return receipt(order);
    }
    const owner=actor.uid===state.owner && !actor.previewBusiness;
    if(action==='inventory'){
      if(!owner)return denied;
      if(!exact(body,['slug','action']))return invalid;
      // Never send photos, costs, customer orders or financial reports to the stock reader.
      const products=state.products.map(({id,name,price,salePrice,stock,visible})=>
        ({id,name,price,...(salePrice===undefined?{}:{salePrice}),stock,visible,
          threshold:state.thresholds?.['p_'+id]??3}));
      if(products.some(p=>!units(p.threshold)))return conflict;
      const available=new Map(products.map(p=>[p.id,p.stock]));
      const held=new Map();
      const open=await tx.get(orders.where('status','==','pending'));
      const now=Date.now();
      if(!hasAccessAt(now))return unavailable;
      for(const doc of open.docs)if(!inScope(doc.data(),doc.id)||!reservePending(doc.data(),available,held,now))return conflict;
      return {status:200,body:{slug,owner,synthetic:true,acceptingOrders:false,listed:state.listed,
        revision:state.revision,products,reserved:Object.fromEntries(held)}};
    }
    let logo=owner?await readLogo():null;
    if(owner&&!hasAccessAt(Date.now()))return unavailable;
    let edit=owner;
    if(!owner){
      if(actor.previewBusiness!==slug||!/^[a-zA-Z0-9-]{1,128}$/.test(actor.uid))return denied;
      const member=(await tx.get(business.collection('memberships').doc(actor.uid))).data();
      if(!hasAccessAt(Date.now()))return unavailable;
      if(member?.synthetic!==true||member.uid!==actor.uid||member.business!==slug||
         member.active!==true||member.role!=='EMPLOYEE'||!Array.isArray(member.grants)||
         !member.grants.includes('SHOP_READ'))return denied;
      edit=member.grants.includes('SHOP_PRODUCTS');
    }
    // Only an authenticated owner receives business-wide practice figures.
    const report={fulfilled:0,sales:0,units:0,pending:0,cancelled:0};
    const fulfilled=[];
    function count(order){
      if(order.status==='fulfilled'){
        report.fulfilled++;
        fulfilled.push(order);
        report.sales+=order.total;
        report.units+=order.lines.reduce((sum,line)=>sum+line.quantity,0);
      }else if(order.status==='cancelled')report.cancelled++;
      else if(order.status==='pending')report.pending++;
    }
    const statements=new Map();
    const recentOrders=[],returns=[],pending=[],reserved=new Map();
    if(owner){
      const recent=await tx.get(ledger.orderBy('revision','desc').limit(50));
      if(!hasAccessAt(Date.now()))return unavailable;
      for(const doc of recent.docs){
        const {revision,at,reason,orderId,changes}=doc.data();
        movements.push({revision,at,reason,orderId,changes});
      }
    }
    // Reuse the instant that validated the pending orders for the transition
    // and its audit record, even if the wall clock moves during the scan.
    let reservationTime;
    if(owner||action==='product'&&edit){
      const snapshot=await tx.get(owner?orders:orders.where('status','==','pending'));
      const available=new Map(state.products.map(p=>[p.id,p.stock]));
      reservationTime=Date.now();
      if(!hasAccessAt(reservationTime))return unavailable;
      for(const doc of snapshot.docs){
        const order=doc.data();
        if(!inScope(order,doc.id))return conflict;
        if(order.status==='pending'&&!reservePending(order,available,reserved,reservationTime))return conflict;
        if(owner&&order.status==='fulfilled'){
          order.source=orderSource(doc.id);
          order.orderCreated=doc.createTime.toMillis();
        }
        count(order);
        if(owner&&['fulfilled','cancelled'].includes(order.status)){
          const {status,resolvedAt,total,method}=order;
          recentOrders.push({id:doc.id,status,resolvedAt,total,...progress(order),...(method?{method}:{})});
        }
        if(owner&&order.returnCase)returns.push({id:doc.id,lines:order.lines,total:order.total,...order.returnCase});
        if(order.status==='pending'&&pending.length<50)
          pending.push({id:doc.id,...progress(order),...(order.method?{method:order.method}:{}),total:order.total,lines:order.lines});
      }
    }
    if(owner&&fulfilled.length){
      const cutoff=Date.now()-2*periodMs;
      const refs=fulfilled.filter(o=>o.resolvedAt>cutoff).map(o=>business.collection('practiceSettlements').doc(o.source));
      for(let i=0;i<refs.length;i+=100){
        for(const doc of await tx.getAll(...refs.slice(i,i+100)))if(doc.exists)statements.set(doc.id,doc.data());
        if(!hasAccessAt(Date.now()))return unavailable;
      }
    }
    if(action==='read'){
      if(!exact(body,['slug','action']))return invalid;
    }else{
      if(!canAdvance)return (owner||edit&&action==='product')?conflict:denied;
      if(action==='advanceOrder'){
        if(!owner)return denied;
        if(!exact(body,['action','slug','revision','id','stage'])||typeof body.id!=='string'||
           !['preparing','ready'].includes(body.stage))return invalid;
        const order=pending.find(p=>p.id===body.id);
        if(!order||order.readyAt||body.revision!==state.revision||
           body.stage!==(order.preparingAt?'ready':'preparing'))return conflict;
        const at=reservationTime,field=body.stage==='ready'?'readyAt':'preparingAt';
        const ref=orders.doc(order.id);
        tx.create(ref.collection('fulfilmentEvents').doc(body.stage),{actor:actor.uid,at});
        tx.update(ref,{[field]:at});
        order[field]=at;
      }else if(action==='resolve'){
        if(!owner)return denied;
        if(!exact(body,['action','slug','revision','id','status'])||
           !['fulfilled','cancelled'].includes(body.status)||typeof body.id!=='string')return invalid;
        const index=pending.findIndex(o=>o.id===body.id);
        if(index<0||body.revision!==state.revision)return conflict;
        if(body.status==='cancelled'){
          for(const line of pending[index].lines){
            const p=state.products.find(item=>item.id===line.id);
            if(!p||!units(p.stock+line.quantity))return conflict;
            p.stock+=line.quantity;
          }
        }
        const resolvedAt=reservationTime;
        record(body.status==='cancelled'?'Restocked':'Fulfilled',body.id,pending[index].lines,resolvedAt);
        tx.update(orders.doc(body.id),{status:body.status,resolvedAt});
        for(const line of pending[index].lines)reserved.set(line.id,reserved.get(line.id)-line.quantity);
        report.pending--;
        count({...pending[index],status:body.status,resolvedAt});
        const {total,method}=pending[index];
        recentOrders.push({id:body.id,status:body.status,resolvedAt,total,...progress(pending[index]),...(method?{method}:{})});
        pending.splice(index,1);
      }else if(action==='adjust'){
        if(!owner)return denied;
        if(!exact(body,['slug','action','revision','id','delta','reason'])||
          typeof body.id!=='string'||!Number.isSafeInteger(body.delta)||!body.delta||
          !['Delivery received','Damaged','Count correction'].includes(body.reason)||
          (body.reason==='Delivery received'&&body.delta<0)||(body.reason==='Damaged'&&body.delta>0))return invalid;
      }else if(action==='delivery'){
        if(!owner)return denied;
        if(!exact(body,['slug','action','revision','delivery'])||typeof body.delivery!=='boolean')return invalid;
      }else if(action==='welcome'){
        if(!owner)return denied;
        const styled=Object.hasOwn(body,'headerStyle'),titled=Object.hasOwn(body,'collectionTitle');
        if(!exact(body,['slug','action','revision','welcome',...(titled?['collectionTitle']:[]),...(styled?['headerStyle']:[]),...(Object.hasOwn(body,'logo')?['logo']:[])])||
           (body.logo!=null&&!pixels(body.logo))||
           (styled&&!validHeader(body.headerStyle))||
           !label(body.welcome,160)||(titled&&!label(body.collectionTitle,48)))return invalid;
      }else if(action==='visibility'){
        if(!owner)return denied;
        if(!exact(body,['slug','action','revision','listed'])||typeof body.listed!=='boolean')return invalid;
      }else if(action==='product'){
        if(!edit)return denied;
        const keys=['slug','action','revision','product'];
        if(Object.hasOwn(body,'threshold')){
          if(!owner)return denied;
          if(body.threshold!==null&&!units(body.threshold))return invalid;
          keys.push('threshold');
        }
        if(Object.hasOwn(body,'photo')){
          if(!owner)return denied;
          if(body.photo!==null&&!pixels(body.photo))return invalid;
          keys.push('photo');
        }
        if(Object.hasOwn(body,'unitCost')){
          if(!owner)return denied;
          if(body.unitCost!==null&&(!Number.isSafeInteger(body.unitCost)||body.unitCost<0||body.unitCost>99999999))return invalid;
          keys.push('unitCost');
        }
        if(!exact(body,keys)||!product(body.product))return invalid;
      }else return invalid;
      if(body.revision!==state.revision)return {status:409};
      if(action==='adjust'){
        const p=state.products.find(p=>p.id===body.id);
        if(!p||!units(p.stock+body.delta)||!units(p.stock+body.delta+(reserved.get(p.id)||0)))return conflict;
        p.stock+=body.delta;
        record(body.reason);
      }else if(action==='delivery')state.delivery=body.delivery;
      else if(action==='welcome'){
        if(Object.hasOwn(body,'logo')){
          logo=body.logo;
          if(logo)tx.set(logoRef,{pixels:logo});
          else tx.delete(logoRef);
        }
        state.welcome=body.welcome;
        if(Object.hasOwn(body,'headerStyle'))state.headerStyle=body.headerStyle;
        if(Object.hasOwn(body,'collectionTitle'))state.collectionTitle=body.collectionTitle;
      }
      else if(action==='visibility')state.listed=body.listed;
      else if(action==='product'){
        const i=state.products.findIndex(p=>p.id===body.product.id);
        // Only the owner may set, change or remove an offer.
        if(!owner){
          const prior=state.products[i];
          if(body.product.salePrice!==prior?.salePrice||
             (prior?.salePrice!==undefined&&body.product.price!==prior.price))return denied;
        }
        if(!units(body.product.stock+(reserved.get(body.product.id)||0)))return conflict;
        if(i===-1 && state.products.length>=productLimit)return {status:409};
        if(Object.hasOwn(body,'photo')){
          const key='p_'+body.product.id;
          if(body.photo===null)delete photos[key];
          else photos[key]=body.photo;
          if(Object.keys(photos).length>8)return conflict;
        }
        state.products[i===-1?state.products.length:i]=body.product;
        record(i===-1?'Opening stock':'Product edit');
        if(Object.hasOwn(body,'threshold')){
          state.thresholds??={};
          const key='p_'+body.product.id;
          if(body.threshold===null)delete state.thresholds[key];
          else state.thresholds[key]=body.threshold;
        }
        if(Object.hasOwn(body,'unitCost')){
          state.costs??={};
          state.costs['p_'+body.product.id]=body.unitCost;
        }
      }
      state.revision++;
      tx.update(shop,{...(state.headerStyle?{headerStyle:state.headerStyle}:{}),thresholds:state.thresholds??{},delivery:state.delivery===true,photos,welcome:state.welcome??'',collectionTitle:state.collectionTitle??'',listed:state.listed,costs:state.costs??{},products:state.products,revision:state.revision});
    }
    const asOf=Date.now();
    return {status:200,body:{...summary,...(owner?{...(logo?{logo}:{}),...(returns.length?{returns}:{}),pending,report,...(recentOrders.length?{recentOrders:recentOrders.sort((a,b)=>b.resolvedAt-a.resolvedAt||a.id.localeCompare(b.id)).slice(0,20)}:{}),comparison:shopComparison(fulfilled,statements,asOf),analytics:shopAnalytics(fulfilled,asOf),performance:stockPerformance(state,fulfilled,reserved,asOf),valuation:valuation(state,reserved),thresholds:state.thresholds??{},...(movements.length?{movements}:{}),...(state.delivery===true?{delivery:true}:{}),...(report.pending?{reserved:Object.fromEntries(reserved)}:{}),...(Object.keys(photos).length?{photos}:{}),...(state.welcome?{welcome:state.welcome}:{}),...(state.headerStyle?{headerStyle:state.headerStyle}:{}),...(state.collectionTitle?{collectionTitle:state.collectionTitle}:{}),costs:state.costs??{}}:{}),owner,edit,revision:state.revision,listed:state.listed,products:state.products}};
  });
  // Competing owner decisions update the same order, stock and shop revision.
  // Acquire the same worker lease as restocks, then recheck inside the transaction.
  if(action==='resolve'){
    if(actor.previewBusiness||slugFor(actor.uid)!==slug)return denied;
    return withLease(db,'shop-returns-'+slug,run);
  }
  // Return writes share an order document and restocks share the shop revision.
  // Serialise across emulator workers. The transaction still checks every replay.
  if(action==='restockReturn'||action==='queueRefund'||action==='requestRefundRetry'){
    if(actor.previewBusiness||slugFor(actor.uid)!==slug)return denied;
    const retry=action==='requestRefundRetry';
    if(retry&&(!Number.isSafeInteger(body.attempt)||body.attempt<1||body.attempt>=Number.MAX_SAFE_INTEGER))return invalid;
    if(!exact(body,retry?['action','slug','id','attempt']:['action','slug','id'])||typeof body.id!=='string'||!/^[a-f0-9]{64}$/.test(body.id))return invalid;
    return withLease(db,'shop-returns-'+slug,run);
  }
  return run();
}
module.exports={provision,access,stockPerformance,shopAnalytics,shopComparison};
