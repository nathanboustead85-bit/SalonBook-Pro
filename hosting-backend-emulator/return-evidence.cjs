'use strict';
const orderSource=(slug,id)=>require('node:crypto').createHash('sha256').update(slug+':order:'+id).digest('hex');
// Legacy orders predate the checkout binding. Reject any conflicting evidence.
const matchesCheckoutSource=(order,source)=>order&&(!Object.hasOwn(order,'checkoutSource')||
  (typeof source==='string'&&order.checkoutSource===source));
const timestamp=at=>Number.isSafeInteger(at)&&at>0&&at<=8640000000000000;
class ReturnEvidenceError extends Error {}
function basketSignature(lines,method){
  const contents=lines.map(({id,quantity,price})=>[id,quantity,price]);
  return JSON.stringify(method===undefined?contents:[method,contents]);
}
// Older receipts may lack IDs or a signature. Never ignore contradictory
// evidence when a checkout snapshot is present.
function matchesBasket(order){
  const {lines,method}=order;
  if(method!==undefined&&!['collection','delivery'].includes(method))return false;
  const ids=lines.map(line=>line.id).filter(id=>id!==undefined);
  if(new Set(ids).size!==ids.length)return false;
  return !Object.hasOwn(order,'signature')||
    (ids.length===lines.length&&order.signature===basketSignature(lines,method));
}
// A missing partial amount must never turn into a full-order refund.
async function approvedAmount(tx,doc,owner,requireQueue=true){
  const order=doc.data();
  const {returnCase:item,customer,lines,total}=order;
  const events=doc.ref.collection('returnEvents');
  const [request,decision,queue]=(await tx.getAll(...['request','decision','queueRefund']
    .map(id=>events.doc(id)))).map(snapshot=>snapshot.data());
  const requireMatch=ok=>{if(!ok)throw new ReturnEvidenceError('Return evidence incomplete');};
  // Equal milliseconds are possible when the emulator processes consecutive steps.
  requireMatch(timestamp(item.requestedAt)&&timestamp(item.reviewedAt)&&item.requestedAt<=item.reviewedAt);
  // Older orders can omit fulfilment milestones. Every recorded milestone
  // must precede the return, even if both return records agree with each other.
  let last=0;
  for(const field of ['createdAt','preparingAt','readyAt','resolvedAt']){
    if(!Object.hasOwn(order,field))continue;
    const at=order[field];
    requireMatch(timestamp(at)&&at>=last&&at<=item.requestedAt);
    last=at;
  }
  requireMatch(request?.actor===customer&&customer&&request.status==='requested'&&
    request.at===item.requestedAt&&request.kind===item.kind&&['refund','return'].includes(item.kind)&&
    decision?.actor===owner&&decision.status==='approved'&&decision.kind===item.kind&&
    decision.at===item.reviewedAt);
  requireMatch(Array.isArray(lines)&&lines.length>0&&lines.every(line=>line&&
    Number.isSafeInteger(line.price)&&line.price>0&&Number.isSafeInteger(line.quantity)&&line.quantity>0)&&
    Number.isSafeInteger(total)&&total===lines.reduce((sum,line)=>sum+line.price*line.quantity,0));
  requireMatch(matchesBasket(order));
  const {isDeepStrictEqual}=require('node:util');
  const fields=['quantities','selected','reason','amount'];
  const partial=fields.some(k=>Object.hasOwn(request,k)||Object.hasOwn(item,k));
  let amount=total;
  if(partial){
    requireMatch(fields.every(k=>Object.hasOwn(request,k)&&isDeepStrictEqual(request[k],item[k]))&&
      Array.isArray(item.quantities)&&item.quantities.length===lines.length);
    const selected=[];
    amount=0;
    for(const [i,line] of lines.entries()){
      const quantity=item.quantities[i];
      requireMatch(Number.isSafeInteger(quantity)&&quantity>=0&&quantity<=line.quantity);
      if(quantity)selected.push({...line,quantity});
      amount+=quantity*line.price;
    }
    requireMatch(isDeepStrictEqual(item.selected,selected)&&amount===item.amount);
  }
  requireMatch(Number.isSafeInteger(amount)&&amount>0&&amount<=total);
  if(requireQueue||queue||Object.hasOwn(item,'queuedAt')){
    requireMatch(timestamp(item.queuedAt)&&item.queuedAt>=item.reviewedAt&&queue?.actor===owner&&
      queue.action==='queueRefund'&&queue.at===item.queuedAt&&queue.amount===amount);
  }
  return amount;
}

module.exports={orderSource,matchesCheckoutSource,basketSignature,matchesBasket,approvedAmount,ReturnEvidenceError,timestamp};
