'use strict';
const timestamp=n=>Number.isSafeInteger(n)&&n>0&&n<=8640000000000000;
const uk=new Intl.DateTimeFormat('en-CA',{timeZone:'Europe/London',year:'numeric',month:'2-digit',day:'2-digit'});
// Round only after forming the exact ratio of pennies or record counts.
// Halfway values round away from zero, including negative changes.
function roundedPercent(numerator,denominator,digits=1){
  const valid=n=>typeof n==='bigint'||Number.isSafeInteger(n);
  if(!valid(numerator)||!valid(denominator)||denominator<=0)return null;
  const n=BigInt(numerator),d=BigInt(denominator),scale=10n**BigInt(digits);
  const units=((n<0n?-n:n)*100n*scale+d/2n)/d;
  return Number(n<0n?-units:units)/Number(scale);
}

function date(value){
  return typeof value==='string'&&!value.startsWith('0000-')&&/^\d{4}-\d{2}-\d{2}$/.test(value)&&
    Number.isFinite(Date.parse(value))&&new Date(value).toISOString().slice(0,10)===value;
}
function validRange(from,to){
  return (from===''||date(from))&&(to===''||date(to))&&(!from||!to||from<=to);
}
// Sales follow fulfilment, cash records follow entry. Never add shop receipts to order sales.
function period(orders,entries,from,to,expenses=[],vat='unknown',dailyProfit){
  function contribute(day,value){
    if(!dailyProfit||dailyProfit.get(day)===null)return;
    dailyProfit.set(day,value===null?null:(dailyProfit.get(day)??0)+value);
  }
  if(!['unknown','none','0','5','20'].includes(vat))throw Error('Invalid VAT assumption');
  const months=new Map();
  function month(day){
    const key=day.slice(0,7);
    if(!months.has(key))months.set(key,{month:key,income:0,cost:0,expenses:0,input:0,output:0});
    return months.get(key);
  }
  // Round VAT once per gross order or appointment receipt, in integer pennies.
  function income(day,n){
    const m=month(day);
    m.income+=n;
    contribute(day,n);
    if(vat==='unknown')m.output=null;
    else if(vat!=='none')m.output+=Math.round(n*Number(vat)/(100+Number(vat)));
  }
  if(!validRange(from,to))throw Error('Invalid dates');
  const inside=day=>(!from||from<=day)&&(!to||day<=to);
  const receipts=new Map(entries.filter(row=>row.active).map(row=>[row.source,row]));
  const methods={},days={},products=new Map(),unmatched=[];
  const services=new Map(),professionals=new Map();
  function attribute(group,profile,row){
    const id=profile?.id??null;
    const bucket=group.get(id)??{id,name:profile?.name||'Unassigned',count:0,amount:0,cost:0};
    bucket.count++;
    bucket.amount+=row.amount;
    const cost=row.attribution?.cost;
    if(!Number.isSafeInteger(cost)||cost<0)bucket.cost=null;
    else if(bucket.cost!==null)bucket.cost+=cost;
    group.set(id,bucket);
  }
  let appointmentCount=0,orderCount=0;
  let appointments=0,shopReceipts=0,sales=0,matched=0;
  const daily=day=>days[day]??={sales:0,receipts:0};
  for(const row of receipts.values()){
    const day=uk.format(row.at);
    if(!inside(day))continue;
    if(row.kind==='appointment'){
      appointmentCount++;appointments+=row.amount;income(day,row.amount);
      attribute(services,row.attribution?.service,row);
      attribute(professionals,row.attribution?.professional,row);
    }
    else shopReceipts+=row.amount;
    methods[row.method]=(methods[row.method]??0)+row.amount;
    daily(day).receipts+=row.amount;
  }
  for(const order of orders){
    if(order.status!=='fulfilled')continue;
    const day=uk.format(order.resolvedAt);
    if(!inside(day))continue;
    daily(day).sales+=order.total;
    orderCount++;
    sales+=order.total;
    income(day,order.total);
    const receipt=receipts.get(order.source);
    if(receipt?.kind==='shop'&&receipt.amount===order.total)matched+=order.total;
    else unmatched.push({day,ref:order.reference,amount:order.total});
    for(const line of order.lines){
      const p=products.get(line.id)??{id:line.id,name:line.name,units:0,sales:0,cost:0,missing:0};
      p.units+=line.quantity;
      p.sales+=line.price*line.quantity;
      const cost=order.costs?.['p_'+line.id];
      if(Number.isSafeInteger(cost)&&cost>=0){
        contribute(day,-cost*line.quantity);
        p.cost+=cost*line.quantity;
        if(month(day).cost!==null)month(day).cost+=cost*line.quantity;
      }else{contribute(day,null);p.missing+=line.quantity;month(day).cost=null;}
      products.set(line.id,p);
    }
  }
  const items=[...products.values()].map(p=>({...p,cost:p.missing?null:p.cost,profit:p.missing?null:p.sales-p.cost}));
  const overheads=expenses.filter(e=>!e.voided&&inside(e.day))
    .map(e=>Number.isSafeInteger(e.input)&&e.input>=0&&e.input<=e.amount?e:{...e,input:null})
    .sort((a,b)=>b.day.localeCompare(a.day));
  for(const e of overheads){
    const m=month(e.day);
    contribute(e.day,-e.amount);
    m.expenses+=e.amount;
    if(vat==='none')continue;
    // Older or damaged records can lack usable input VAT. Keep the expense
    // in pre-VAT profit, but never infer a credit or propagate NaN.
    if(vat==='unknown'||e.input===null)m.input=null;
    else if(m.input!==null)m.input+=e.input;
  }
  function finish(m){
    const balance=m.output===null||m.input===null||vat==='unknown'?null:m.output-m.input;
    const beforeVat=m.cost===null?null:m.income-m.cost-m.expenses;
    return {...m,balance,beforeVat,net:beforeVat===null||balance===null?null:beforeVat-balance};
  }
  const monthly=[...months.values()].sort((a,b)=>a.month.localeCompare(b.month)).map(finish);
  const totals={};
  for(const k of ['income','cost','expenses','output','input']){
    totals[k]=monthly.some(m=>m[k]===null)?null:monthly.reduce((n,m)=>n+m[k],0);
  }
  if(vat==='unknown')totals.input=totals.output=null;
  const summary=finish(totals);
  const profit=items.some(p=>p.missing)?null:items.reduce((n,p)=>n+p.profit,0);
  const average=(amount,count)=>count?Math.round(amount/count):null;
  const percent=(amount,base)=>roundedPercent(amount,base,2);
  const performance={
    appointmentCount,orderCount,
    appointmentAverage:average(appointments,appointmentCount),
    orderAverage:average(sales,orderCount),
    average:average(summary.income,appointmentCount+orderCount),
    appointmentShare:percent(appointments,summary.income),shopShare:percent(sales,summary.income),
    shopMargin:percent(profit,sales),netMargin:percent(summary.net,summary.income)
  };
  const breakdown=map=>[...map.values()].map(r=>({...r,average:average(r.amount,r.count),
    contribution:r.cost===null?null:r.amount-r.cost})).sort((a,b)=>b.amount-a.amount);
  return {services:breakdown(services),professionals:breakdown(professionals),vat,monthly,overheads,summary,performance,from,to,appointments,shopReceipts,receipts:appointments+shopReceipts,methods,sales,matched,unmatched,
    profit,items,
    days:Object.keys(days).sort().map(day=>({day,...days[day]}))};
}
// Use the same filtered, non-voided expense records as the profit estimate.
function expenseCategories(current,previous){
  const groups=new Map();
  for(const [period,key] of [[current,'amount'],[previous,'prior']]){
    for(const e of period?.overheads??[]){
      const category=e.category??'Other';
      if(!groups.has(category))groups.set(category,{category,amount:0,prior:previous?0:null,count:0});
      const group=groups.get(category);
      group[key]+=e.amount;
      if(key==='amount')group.count++;
    }
  }
  return [...groups.values()].map(g=>({...g,
    share:roundedPercent(g.amount,current.summary.expenses),
    change:previous?g.amount-g.prior:null
  })).sort((a,b)=>b.amount-a.amount||a.category.localeCompare(b.category));
}

// UK transaction dates have already been assigned by period(). Use UTC only
// to count calendar days so clock changes never shorten or extend a window.
function report(orders,entries,from,to,expenses=[],vat='unknown'){
  const dailyProfit=from&&to?new Map():null;
  const calculate=(start,end)=>period(orders,entries,start,end,expenses,vat,dailyProfit);
  const current=calculate(from,to);
  current.expenseCategories=expenseCategories(current);
  if(!from||!to)return current;
  const day=86400000,start=Date.parse(from),length=(Date.parse(to)-start)/day+1;
  if(start-length*day<Date.parse('0001-01-01'))return current;
  const iso=offset=>new Date(start+offset*day).toISOString().slice(0,10);
  const previous=calculate(iso(-length),iso(-1));
  current.expenseCategories=expenseCategories(current,previous);
  for(const key of ['services','professionals']){
    const prior=new Map(previous[key].map(r=>[r.id,r]));
    const seen=new Set(current[key].map(r=>r.id));
    for(const row of current[key])row.prior=prior.get(row.id)?.amount??0;
    for(const row of previous[key])if(!seen.has(row.id))
      current[key].push({id:row.id,name:row.name,prior:row.amount,count:0,amount:0,average:null,cost:0,contribution:0});
  }
  const metrics=r=>({income:r.summary.income,appointments:r.appointments,sales:r.sales,
    profit:r.profit,expenses:r.summary.expenses,net:r.summary.net,average:r.performance.average});
  const before=metrics(previous);
  const changes=Object.entries(metrics(current)).map(([key,value])=>{
    const prior=before[key];
    const difference=value==null||prior==null?null:value-prior;
    const percent=roundedPercent(difference,prior);
    return {key,value,prior,difference,percent};
  });
  const step=Math.ceil(length/8),trend=[];
  for(let offset=0;offset<length;offset+=step){
    const end=Math.min(length,offset+step)-1;
    trend.push({from:iso(offset),to:iso(end),priorFrom:iso(offset-length),priorTo:iso(end-length),sales:0,prior:0});
  }
  for(const [r,key,base] of [[current,'sales',start],[previous,'prior',start-length*day]]){
    for(const row of r.days)trend[Math.floor((Date.parse(row.day)-base)/day/step)][key]+=row.sales;
  }
  // Expenses can occur on days without sales. Keep their own series on the same dates.
  const expenseTrend=trend.map(({from,to,priorFrom,priorTo})=>({
    from,to,priorFrom,priorTo,amount:0,prior:0
  }));
  for(const [period,key,base] of [[current,'amount',start],[previous,'prior',start-length*day]]){
    for(const row of period.overheads){
      const bucket=Math.floor((Date.parse(row.day)-base)/day/step);
      expenseTrend[bucket][key]+=row.amount;
    }
  }
  for(const row of expenseTrend){
    row.difference=row.amount-row.prior;
    row.percent=roundedPercent(row.difference,row.prior);
  }
  // The two periods are disjoint. Keep missing costs local to the affected bucket.
  const profitTrend=trend.map(({from,to,priorFrom,priorTo})=>({
    from,to,priorFrom,priorTo,amount:0,prior:0
  }));
  for(const [date,value] of dailyProfit){
    const offset=(Date.parse(date)-start)/day;
    const key=offset<0?'prior':'amount';
    const bucket=profitTrend[Math.floor((offset<0?offset+length:offset)/step)];
    if(bucket[key]!==null)bucket[key]=value===null?null:bucket[key]+value;
  }
  for(const row of profitTrend){
    row.difference=row.amount===null||row.prior===null?null:row.amount-row.prior;
  }
  // Changes are signed contributions to pre-VAT profit. Missing costs stay unknown.
  const now=current.summary,then=previous.summary;
  const profitDrivers={
    income:now.income-then.income,
    cost:now.cost===null||then.cost===null?null:then.cost-now.cost,
    expenses:then.expenses-now.expenses,
    beforeVat:now.beforeVat===null||then.beforeVat===null?null:now.beforeVat-then.beforeVat
  };
  return {...current,comparison:{expenseTrend,profitTrend,profitDrivers,from:previous.from,to:previous.to,changes,trend,previousPerformance:previous.performance}};
}
// Inputs are scoped to one business. Return counts and amounts only.
function customerInsights(visits,entries,orders,report,today){
  const {from,to,comparison}=report;
  const inside=day=>(!from||day>=from)&&(!to||day<=to);
  const identified=id=>typeof id==='string'&&id.trim().length>0;
  const rate=(n,d)=>roundedPercent(n,d);
  const owners=new Map(),first=new Map(),earlier=new Set(),prior=new Set(),latest=new Map();
  let unlinkedVisits=0;
  for(const v of visits){
    if(v.synthetic!==true)continue;
    if(identified(v.owner)&&v.source)owners.set(v.source,v.owner);
    if(v.status!=='confirmed'||!date(v.date))continue;
    const attended=v.date<today&&v.outcome==='attended';
    if(!identified(v.owner)){
      if(attended&&inside(v.date))unlinkedVisits++;
      continue;
    }
    if(attended||v.date>=today){
      if(!latest.has(v.owner)||latest.get(v.owner)<v.date)latest.set(v.owner,v.date);
    }
    if(!attended)continue;
    if(comparison&&v.date>=comparison.from&&v.date<=comparison.to)prior.add(v.owner);
    if(from&&v.date<from)earlier.add(v.owner);
    if(inside(v.date)&&(!first.has(v.owner)||v.date<first.get(v.owner)))first.set(v.owner,v.date);
  }
  let returning=0,retained=0,rebooked=0;
  for(const [id,day] of first){
    if(earlier.has(id))returning++;
    if(prior.has(id))retained++;
    if(latest.get(id)>day)rebooked++;
  }
  // Paying customers in this window define the cohort. Sum their observed income through the end date.
  const customers=new Set(),values=new Map();
  let unlinkedAmount=0;
  function add(id,at,amount){
    const day=uk.format(at);
    if(to&&day>to)return;
    if(!identified(id)){if(inside(day))unlinkedAmount+=amount;return;}
    if(inside(day))customers.add(id);
    values.set(id,(values.get(id)||0)+amount);
  }
  for(const row of entries)if(row.active&&row.kind==='appointment')add(owners.get(row.source),row.at,row.amount);
  for(const order of orders)if(order.status==='fulfilled')add(order.customer,order.resolvedAt,order.total);
  let lifetime=0;
  for(const id of customers)lifetime+=values.get(id);
  return {visitors:first.size,firstTime:first.size-returning,returning,unlinkedVisits,
    prior:comparison?prior.size:null,retained:comparison?retained:null,retention:rate(retained,prior.size),
    rebooked,rebooking:rate(rebooked,first.size),paying:customers.size,unlinkedAmount,
    averageLifetime:customers.size?Math.round(lifetime/customers.size):null};
}
module.exports={validRange,report,date,customerInsights};

// Return activity follows the same fulfilment period as the settlement report.
// Never add these amounts to sales or subtract them from settlement net again.
function returnActivity(cases,byOrder,asOf){
  const within=(at,earliest)=>timestamp(at)&&at>=earliest&&at<=asOf;
  const report={requested:0,reconciled:0,restocked:0,unresolved:0,details:[]};
  for(const {order,item,statement} of cases){
    const c=order.returnCase;
    const row={ref:item.ref,day:item.day,status:'inconsistent'};
    report.details.push(row);
    byOrder.set(order,row);
    const quantities=c.quantities??order.lines.map(l=>l.quantity);
    if(!['return','refund'].includes(c.kind)||!['requested','approved','declined'].includes(c.status)||
       !within(c.requestedAt,order.resolvedAt)||!Array.isArray(quantities)||quantities.length!==order.lines.length||
       quantities.some((q,i)=>!Number.isSafeInteger(q)||q<0||q>order.lines[i].quantity))continue;
    // Legacy summaries omit review time. A recorded review must follow the
    // request, and neither stock nor cash may precede that review.
    const reviewed=Object.hasOwn(c,'reviewedAt')?c.reviewedAt:c.requestedAt;
    if(!within(reviewed,c.requestedAt))continue;
    const amount=order.lines.reduce((n,l,i)=>n+l.price*quantities[i],0);
    if(!Number.isSafeInteger(amount)||amount<=0||amount>order.total||amount!==(c.amount??order.total))continue;
    const lines=order.lines.map((l,i)=>({name:l.name,quantity:quantities[i]})).filter(l=>l.quantity);
    Object.assign(row,{kind:c.kind,requestedAt:c.requestedAt,amount,lines});
    report.requested+=amount;
    if(c.restockedAt!=null){
      if(c.kind!=='return'||c.status!=='approved'||!within(c.restockedAt,reviewed))continue;
      row.restockedAt=c.restockedAt;
      report.restocked+=lines.reduce((n,l)=>n+l.quantity,0);
    }
    if(c.status!=='approved'){
      if(!c.queuedAt&&!c.refundStatus)row.status=c.status;
      continue;
    }
    if(!c.queuedAt&&!c.refundStatus){row.status='approved';continue;}
    if(!within(c.queuedAt,reviewed))continue;
    if(!c.refundStatus){row.status='queued';continue;}
    if(['failed','cancelled'].includes(c.refundStatus)){
      if(!within(c.refundAt,c.queuedAt)||!Number.isSafeInteger(c.refundAttempt??1)||(c.refundAttempt??1)<1)continue;
      row.status=c.refundStatus;
      row.refundAt=c.refundAt;
      row.refundAttempt=c.refundAttempt??1;
      continue;
    }
    if(c.refundStatus!=='confirmed'||!within(c.refundAt,c.queuedAt))continue;
    const events=statement?.refundHistory;
    if(!Number.isSafeInteger(item.net)||!Array.isArray(events)||
       !events.every(e=>e&&timestamp(e.at)&&Number.isSafeInteger(e.amountMinor)&&e.amountMinor>0)||
       events.reduce((n,e)=>n+e.amountMinor,0)!==item.refunds||
       events.filter(e=>e.at===c.refundAt&&e.amountMinor===amount).length!==1)continue;
    row.status='reconciled';
    row.refundAt=c.refundAt;
    report.reconciled+=amount;
  }
  report.unresolved=report.details.filter(d=>!['declined','reconciled'].includes(d.status)).length;
  report.details.sort((a,b)=>(b.requestedAt||0)-(a.requestedAt||0));
  return report;
}

// Use the purchase-time cost. A refund alone never restores inventory.
function productMargins(inPeriod,byOrder){
  const products=new Map();
  for(const {order,item} of inPeriod){
    const lines=order.lines;
    if(!Array.isArray(lines)||!lines.length)continue;
    const activity=byOrder.get(order);
    const valid=lines.every(l=>Number.isSafeInteger(l.quantity)&&l.quantity>0&&Number.isSafeInteger(l.price)&&l.price>=0)&&
      lines.reduce((sum,l)=>sum+l.quantity*l.price,0)===order.total;
    const allocated=activity?.status==='reconciled'&&activity.amount===item.refunds;
    const known=valid&&Number.isSafeInteger(item.net)&&activity?.status!=='inconsistent'&&
      (!item.refunds||allocated||lines.length===1||item.refunds===order.total);
    for(const [index,line] of lines.entries()){
      const p=products.get(line.id)??{name:line.name,refunds:0,revenue:0,recovered:0,cost:0};
      const sold=line.price*line.quantity;
      const selected=order.returnCase?.quantities?.[index]??line.quantity;
      const restored=activity?.restockedAt?selected:0;
      if(!known)p.revenue=p.refunds=null;
      else if(p.revenue!==null){
        const refund=allocated?selected*line.price:lines.length===1?item.refunds:item.refunds?sold:0;
        p.refunds+=refund;
        p.revenue+=sold-refund;
      }
      const unit=order.costs?.['p_'+line.id];
      if(!valid||!Number.isSafeInteger(unit)||unit<0){
        p.cost=null;
        if(restored||!valid)p.recovered=null;
      }else{
        if(p.cost!==null)p.cost+=unit*(line.quantity-restored);
        if(p.recovered!==null)p.recovered+=unit*restored;
      }
      products.set(line.id,p);
    }
  }
  return [...products.values()].map(p=>{
    const profit=p.revenue===null||p.cost===null?null:p.revenue-p.cost;
    const margin=roundedPercent(profit,p.revenue,2);
    return {...p,profit,margin};
  });
}

// Legacy statements may predate attempt tracking. When supplied, each successful
// attempt must account for exactly one refund and no failed attempt can add cash.
function refundAttemptsMatch(statement,allowPending=false,asOf=Date.now()){
  if(!Object.hasOwn(statement,'refundAttempts')){
    if(!Object.hasOwn(statement,'refundHistory'))return true;
    if(!Array.isArray(statement.refundHistory))return false;
    let sum=0,last=0;
    for(const event of statement.refundHistory){
      if(!event||!timestamp(event.at)||event.at>asOf||event.at<last||
         !Number.isSafeInteger(event.amountMinor)||event.amountMinor<=0||
         event.amountMinor>statement.refundedMinor-sum)return false;
      sum+=event.amountMinor;
      last=event.at;
    }
    // Older statements can list a subset of returns. Only the complete
    // attempt trace below guarantees coverage of the cumulative total.
    return true;
  }
  const {refundAttempts,refundHistory,refundedMinor,paidMinor}=statement;
  if(!Array.isArray(refundAttempts)||!Array.isArray(refundHistory))return false;
  // A payment component has only one pending refund. Separate components may overlap.
  let index=0,total=0,lastResolved=0;
  for(const [position,attempt] of refundAttempts.entries()){
    if(!attempt||!timestamp(attempt.requestedAt)||attempt.requestedAt>asOf||attempt.requestedAt<lastResolved||
       !Number.isSafeInteger(attempt.amountMinor)||attempt.amountMinor<=0||attempt.amountMinor>paidMinor-total)return false;
    if(attempt.status==='pending'){
      return allowPending&&position===refundAttempts.length-1&&attempt.resolvedAt===null&&
        index===refundHistory.length&&total===refundedMinor;
    }
    if(!['succeeded','failed','canceled'].includes(attempt.status)||
       !timestamp(attempt.resolvedAt)||attempt.resolvedAt>asOf||attempt.requestedAt>attempt.resolvedAt)return false;
    lastResolved=attempt.resolvedAt;
    if(attempt.status!=='succeeded')continue;
    const event=refundHistory[index++];
    if(!event||event.at!==attempt.resolvedAt||event.amountMinor!==attempt.amountMinor)return false;
    total+=attempt.amountMinor;
  }
  return index===refundHistory.length&&total===refundedMinor;
}

function settlements(orders,snapshots,from,to,asOf=Date.now()){
  const cases=[],inPeriod=[],byOrder=new Map();
  const result={details:[],orders:0,matched:0,gross:0,refunds:0,fees:0,net:0,oldest:null};
  for(const order of orders){
    if(order.status!=='fulfilled')continue;
    const day=uk.format(order.resolvedAt);
    if((from&&day<from)||(to&&day>to))continue;
    result.orders++;
    const s=snapshots.get(order.source);
    const item={day,ref:order.reference,status:'invalid'};
    result.details.push(item);
    inPeriod.push({order,item});
    if(!require('./return-evidence.cjs').matchesCheckoutSource(order,order.source))continue;
    if(order.returnCase)cases.push({order,item,statement:s});
    if(!s){item.status='missing';continue;}
    if(s.simulation!==true||s.source!==order.source)continue;
    if(s.orderCreated!==order.orderCreated||s.resolvedAt!==order.resolvedAt||s.orderMinor!==order.total){
      item.status='stale';continue;
    }
    if(!timestamp(s.checkedAt)||s.checkedAt<order.resolvedAt||s.checkedAt>asOf)continue;
    if(['refund_pending','amount_mismatch','intent_mismatch','fulfilled_without_payment','awaiting_binding'].includes(s.review)){
      item.status=s.review;continue;
    }
    if(s.paidMinor!==order.total||
       s.paidMinor<=0||s.review!==(s.refundedMinor===0?'paid':s.refundedMinor===s.paidMinor?'refunded':'partially_refunded')||
       ![s.paidMinor,s.feeMinor,s.refundedMinor,s.netSettlementMinor].every(Number.isSafeInteger)||
       s.feeMinor<0||s.feeMinor>s.paidMinor||s.refundedMinor<0||s.refundedMinor>s.paidMinor||
       s.netSettlementMinor!==s.paidMinor-s.refundedMinor-s.feeMinor||!refundAttemptsMatch(s,false,asOf))continue;
    Object.assign(item,{status:s.review,gross:s.paidMinor,refunds:s.refundedMinor,fees:s.feeMinor,net:s.netSettlementMinor});
    result.matched++;
    result.oldest=Math.min(result.oldest??s.checkedAt,s.checkedAt);
    result.gross+=s.paidMinor;
    result.refunds+=s.refundedMinor;
    result.fees+=s.feeMinor;
    result.net+=s.netSettlementMinor;
  }
  // Unmatched order value is a review aid. It cannot establish a provider payout.
  const outstanding=new Map();
  for(const {order,item} of inPeriod){
    if('net' in item)continue;
    const group=outstanding.get(item.status)??{status:item.status,count:0,orderValue:0};
    group.count++;
    group.orderValue=group.orderValue!==null&&Number.isSafeInteger(order.total)&&order.total>=0&&
      Number.isSafeInteger(group.orderValue+order.total)?group.orderValue+order.total:null;
    outstanding.set(item.status,group);
  }
  result.outstanding=Array.from(outstanding.values()).sort((a,b)=>a.status.localeCompare(b.status));
  result.returns=returnActivity(cases,byOrder,asOf);
  result.products=productMargins(inPeriod,byOrder);
  result.details.sort((a,b)=>Number('net' in a)-Number('net' in b)||b.day.localeCompare(a.day)||String(a.ref).localeCompare(String(b.ref)));
  if(!result.orders||result.matched!==result.orders){
    result.gross=result.refunds=result.fees=result.net=null;
  }
  result.netSales=result.gross===null?null:result.gross-result.refunds;
  return result;
}
module.exports.settlements=settlements;

// Validate the agreed amounts independently of later prices and deposit policies.
function consistentCheckout(terms){
 if(!terms||typeof terms.choice!=='string')return false;
 const {choice,version,totalMinor,depositMinor,selectedMinor}=terms;
 const mode=choice.split(':')[0];
 return Number.isSafeInteger(version)&&version>=0&&
   Number.isSafeInteger(totalMinor)&&totalMinor>=0&&totalMinor<=99999999&&
   Number.isSafeInteger(depositMinor)&&depositMinor>=0&&depositMinor<=totalMinor&&
   (mode==='full'||mode==='required')&&choice===[mode,version,totalMinor,depositMinor].join(':')&&
   selectedMinor===(mode==='full'?totalMinor:depositMinor);
}

module.exports.consistentCheckout=consistentCheckout;

function appointmentPayments(visits,reviews,from,to,asOf=Date.now()){
  const totals={fees:0,feeChecks:[],exceptions:[],missing:0,stale:0,invalid:0,depositRefunds:0,balanceRefunds:0,tipRefunds:0,bookings:0,matched:0,review:0,deposit:0,balance:0,refunds:0,tips:0,outstanding:0,oldest:null};
  const keys=['deposit','balance','refunds','tips','outstanding'];
  for(const visit of visits){
    if(visit.synthetic!==true||!['confirmed','cancelled'].includes(visit.status)||!date(visit.date)||
       (from&&visit.date<from)||(to&&visit.date>to))continue;
    totals.bookings++;
    const r=reviews.get(visit.source);
    function exclude(reason){
      totals[reason]++;
      totals.exceptions.push({...reference,reason});
    }
    const reference={date:visit.date,ref:visit.source.slice(0,16),
      time:/^(?:[01]\d|2[0-3]):[0-5]\d$/.test(visit.start)?visit.start:null};
    if(!r){exclude('missing');continue;}
    if(r.simulation!==true||r.source!==visit.source||!r.version){exclude('invalid');continue;}
    if(!visit.version.isEqual(r.version)){exclude('stale');continue;}
    if(
       !timestamp(r.checkedAt)||r.checkedAt>asOf||typeof r.review!=='boolean'||
       ![...keys,'total'].every(k=>Number.isSafeInteger(r[k])&&r[k]>=0&&r[k]<=99999999)){exclude('invalid');continue;}
    const paid=r.deposit+r.balance;
    if(Object.hasOwn(visit,'checkout')){
      // A deposit may still be unpaid. A captured balance covers the remainder.
      const terms=visit.checkout;
      if(!consistentCheckout(terms)||r.total!==terms.totalMinor||
         (r.deposit>0&&r.deposit!==terms.depositMinor)||(r.balance>0&&paid!==r.total)){
        exclude('invalid');
        continue;
      }
    }
    if(!historyMatches(r,asOf)||!r.total||paid>r.total||r.refunds>paid||r.outstanding!==(visit.status==='cancelled'?0:r.total-paid)){exclude('invalid');continue;}
    totals.matched++;
    const fee=r.appointmentFeeMinor;
    if(!Number.isSafeInteger(fee)||fee<0||!r.transactions||
       fee>paid+r.transactions.filter(t=>t.kind==='tip'&&t.amountMinor>0).reduce((n,t)=>n+t.amountMinor,0))
    {
      totals.fees=null;
      totals.feeChecks.push(reference);
    }else if(totals.fees!==null)totals.fees+=fee;
    if(!r.transactions){
      totals.depositRefunds=totals.balanceRefunds=totals.tipRefunds=null;
    }else if(totals.depositRefunds!==null){
      for(const t of r.transactions)if(t.amountMinor<0)totals[t.kind+'Refunds']-=t.amountMinor;
    }
    if(r.review||visit.status==='cancelled'){
      totals.review++;
      totals.exceptions.push({...reference,reason:visit.status==='cancelled'?'cancelled':'flagged',
        net:paid-r.refunds+r.tips,refunds:r.refunds,outstanding:r.outstanding});
    }
    totals.oldest=Math.min(totals.oldest??r.checkedAt,r.checkedAt);
    for(const key of keys)totals[key]+=r[key];
  }
  totals.feeChecks.sort((a,b)=>(a.date+(a.time??'')+a.ref).localeCompare(b.date+(b.time??'')+b.ref));
  totals.exceptions.sort((a,b)=>(a.date+(a.time??'')+a.ref).localeCompare(b.date+(b.time??'')+b.ref));
  if(!totals.matched)for(const key of [...keys,'depositRefunds','balanceRefunds','tipRefunds'])totals[key]=null;
  totals.netService=totals.matched?totals.deposit+totals.balance-totals.refunds:null;
  totals.netReceived=totals.matched?totals.netService+totals.tips:null;
  return totals;
}
module.exports.appointmentPayments=appointmentPayments;

 // Older snapshots have no history field. An explicit history must reconcile by component.
function historyMatches(r,asOf=Date.now()){
  if(r.transactions===undefined)return !Object.hasOwn(r,'refundAttempts');
  if(!Array.isArray(r.transactions))return false;
  const paid={deposit:0,balance:0,tip:0};
  const refunded={deposit:0,balance:0,tip:0};
  // Compare each payment stream separately. Same-millisecond events are valid.
  const latest={deposit:0,balance:0,tip:0};
  for(const t of r.transactions){
    if(!t||!['deposit','balance','tip'].includes(t.kind)||!Number.isSafeInteger(t.amountMinor)||
       !t.amountMinor||!timestamp(t.at)||t.at>asOf)return false;
    const {kind,amountMinor}=t;
    if(t.at<latest[kind])return false;
    latest[kind]=t.at;
    if(amountMinor>0){
      if(paid[kind])return false;
      paid[kind]=amountMinor;
    }else{
      refunded[kind]-=amountMinor;
      if(refunded[kind]>paid[kind])return false;
    }
  }
  if(Object.hasOwn(r,'refundAttempts')){
    if(!Array.isArray(r.refundAttempts)||r.refundAttempts.some(a=>!a||typeof a.kind!=='string'||!Object.hasOwn(paid,a.kind)))return false;
    for(const kind of Object.keys(paid)){
      const refundAttempts=r.refundAttempts.filter(a=>a.kind===kind);
      const refundHistory=r.transactions.filter(t=>t.kind===kind&&t.amountMinor<0)
        .map(t=>({at:t.at,amountMinor:-t.amountMinor}));
      if(!refundAttemptsMatch({paidMinor:paid[kind],refundedMinor:refunded[kind],refundAttempts,refundHistory},r.review===true,asOf))return false;
    }
  }
  return paid.deposit===r.deposit&&paid.balance===r.balance&&
    refunded.deposit+refunded.balance===r.refunds&&paid.tip-refunded.tip===r.tips;
}
module.exports.historyMatches=historyMatches;

// Both inputs are scoped to the same business and UK date range. Never add manual receipts here.
function combinedPayments(a,s){
  if(!a.bookings&&!s.orders)return {status:'empty'};
  if(a.matched!==a.bookings||a.review||s.matched!==s.orders)return {status:'review'};
  const service=a.bookings?a.netService:0,shop=s.orders?s.netSales:0;
  const tips=a.bookings?a.tips:0;
  const appointmentRefunds=a.bookings?a.refunds:0,shopRefunds=s.orders?s.refunds:0;
  const appointmentFees=a.bookings?(a.fees??null):0,shopFees=s.orders?s.fees:0;
  // Validate each active channel before addition. A null refund would otherwise become zero.
  const pennies=n=>Number.isSafeInteger(n)&&n>=0;
  if(![service,shop,tips,appointmentRefunds,shopRefunds,shopFees].every(pennies)||
     (appointmentFees!==null&&!pennies(appointmentFees)))return {status:'review'};
  const refunds=appointmentRefunds+shopRefunds;
  const sales=service+shop,received=sales+tips;
  const fees=appointmentFees===null?null:appointmentFees+shopFees;
  if(![refunds,sales,received].every(pennies)||(fees!==null&&!pennies(fees)))return {status:'review'};
  return {status:fees===null?'fees_pending':'complete',service,shop,refunds,sales,tips,received,
    appointmentFees,shopFees,fees,net:fees===null?null:received-fees};
}
module.exports.combinedPayments=combinedPayments;

function paymentChanges(current,prior){
  const ready=x=>['complete','fees_pending'].includes(x.status);
  if(!ready(current)||!ready(prior))return [];
  const changes=[];
  for(const key of ['sales','refunds','tips','fees','net']){
    const value=current[key],before=prior[key];
    if(!Number.isSafeInteger(value)||!Number.isSafeInteger(before))continue;
    const difference=value-before;
    if(!Number.isSafeInteger(difference))continue;
    changes.push({key,value,before,difference,percent:roundedPercent(difference,before)});
  }
  return changes;
}
module.exports.paymentChanges=paymentChanges;

// Counts only. A flagged appointment may also have an incomplete fee statement.
function reconciliationSummary(appointments,shop){
  function group(total,count){
    return {total,count,percent:roundedPercent(count,total)};
  }
  return {
    bookings:group(appointments.bookings,appointments.exceptions.length),
    orders:group(shop.orders,shop.orders-shop.matched),
    fees:group(appointments.matched,appointments.feeChecks.length)
  };
}

function reconciliationChanges(current,previous){
  return ['bookings','orders','fees'].map(key=>{
    const now=current[key],prior=previous[key];
    const points=now.total&&prior.total
      ?roundedPercent(BigInt(now.count)*BigInt(prior.total)-BigInt(prior.count)*BigInt(now.total),
        BigInt(now.total)*BigInt(prior.total)):null;
    return {key,current:now,previous:prior,difference:now.count-prior.count,points};
  });
}
module.exports.reconciliationSummary=reconciliationSummary;
module.exports.reconciliationChanges=reconciliationChanges;
