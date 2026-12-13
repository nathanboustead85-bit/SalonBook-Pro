'use strict';
const uk=new Intl.DateTimeFormat('en-CA',{timeZone:'Europe/London',year:'numeric',month:'2-digit',day:'2-digit'});
function date(value){
  return typeof value==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(value)&&
    Number.isFinite(Date.parse(value))&&new Date(value).toISOString().slice(0,10)===value;
}
function validRange(from,to){
  return (from===''||date(from))&&(to===''||date(to))&&(!from||!to||from<=to);
}
// Sales follow fulfilment, cash records follow entry. Never add shop receipts to order sales.
function period(orders,entries,from,to,expenses=[],vat='unknown'){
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
        p.cost+=cost*line.quantity;
        if(month(day).cost!==null)month(day).cost+=cost*line.quantity;
      }else{p.missing+=line.quantity;month(day).cost=null;}
      products.set(line.id,p);
    }
  }
  const items=[...products.values()].map(p=>({...p,cost:p.missing?null:p.cost,profit:p.missing?null:p.sales-p.cost}));
  const overheads=expenses.filter(e=>!e.voided&&inside(e.day)).sort((a,b)=>b.day.localeCompare(a.day));
  for(const e of overheads){
    const m=month(e.day);
    m.expenses+=e.amount;
    if(vat==='none')continue;
    if(e.input===null||vat==='unknown')m.input=null;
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
  const percent=(amount,base)=>amount==null||base<=0?null:Number((100*amount/base).toFixed(2));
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
// UK transaction dates have already been assigned by period(). Use UTC only
// to count calendar days so clock changes never shorten or extend a window.
function report(orders,entries,from,to,expenses=[],vat='unknown'){
  const calculate=(start,end)=>period(orders,entries,start,end,expenses,vat);
  const current=calculate(from,to);
  if(!from||!to)return current;
  const day=86400000,start=Date.parse(from),length=(Date.parse(to)-start)/day+1;
  if(start-length*day<Date.parse('0001-01-01'))return current;
  const iso=offset=>new Date(start+offset*day).toISOString().slice(0,10);
  const previous=calculate(iso(-length),iso(-1));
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
    const percent=prior>0&&difference!==null?Number((100*difference/prior).toFixed(1)):null;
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
  return {...current,comparison:{from:previous.from,to:previous.to,changes,trend,previousPerformance:previous.performance}};
}
module.exports={validRange,report,date};
