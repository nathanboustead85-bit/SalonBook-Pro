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
function report(orders,entries,from,to){
  if(!validRange(from,to))throw Error('Invalid dates');
  const inside=day=>(!from||from<=day)&&(!to||day<=to);
  const receipts=new Map(entries.filter(row=>row.active).map(row=>[row.source,row]));
  const methods={},days={},products=new Map(),unmatched=[];
  let appointments=0,shopReceipts=0,sales=0,matched=0;
  const daily=day=>days[day]??={sales:0,receipts:0};
  for(const row of receipts.values()){
    const day=uk.format(row.at);
    if(!inside(day))continue;
    if(row.kind==='appointment')appointments+=row.amount;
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
    const receipt=receipts.get(order.source);
    if(receipt?.kind==='shop'&&receipt.amount===order.total)matched+=order.total;
    else unmatched.push({day,ref:order.reference,amount:order.total});
    for(const line of order.lines){
      const p=products.get(line.id)??{id:line.id,name:line.name,units:0,sales:0,cost:0,missing:0};
      p.units+=line.quantity;
      p.sales+=line.price*line.quantity;
      const cost=order.costs?.['p_'+line.id];
      if(Number.isSafeInteger(cost)&&cost>=0)p.cost+=cost*line.quantity;
      else p.missing+=line.quantity;
      products.set(line.id,p);
    }
  }
  const items=[...products.values()].map(p=>({...p,cost:p.missing?null:p.cost,profit:p.missing?null:p.sales-p.cost}));
  return {from,to,appointments,shopReceipts,receipts:appointments+shopReceipts,methods,sales,matched,unmatched,
    profit:items.some(p=>p.missing)?null:items.reduce((n,p)=>n+p.profit,0),items,
    days:Object.keys(days).sort().map(day=>({day,...days[day]}))};
}
module.exports={validRange,report};
