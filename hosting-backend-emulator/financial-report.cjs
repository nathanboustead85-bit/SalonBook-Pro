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
function report(orders,entries,from,to,expenses=[],vat='unknown'){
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
  let appointments=0,shopReceipts=0,sales=0,matched=0;
  const daily=day=>days[day]??={sales:0,receipts:0};
  for(const row of receipts.values()){
    const day=uk.format(row.at);
    if(!inside(day))continue;
    if(row.kind==='appointment'){appointments+=row.amount;income(day,row.amount);}
    else shopReceipts+=row.amount;
    methods[row.method]=(methods[row.method]??0)+row.amount;
    daily(day).receipts+=row.amount;
  }
  for(const order of orders){
    if(order.status!=='fulfilled')continue;
    const day=uk.format(order.resolvedAt);
    if(!inside(day))continue;
    daily(day).sales+=order.total;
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
  return {vat,monthly,overheads,summary:finish(totals),from,to,appointments,shopReceipts,receipts:appointments+shopReceipts,methods,sales,matched,unmatched,
    profit:items.some(p=>p.missing)?null:items.reduce((n,p)=>n+p.profit,0),items,
    days:Object.keys(days).sort().map(day=>({day,...days[day]}))};
}
module.exports={validRange,report,date};
