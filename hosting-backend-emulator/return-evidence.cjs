'use strict';
const timestamp=at=>Number.isSafeInteger(at)&&at>0&&at<=8640000000000000;
class ReturnEvidenceError extends Error {}
// A missing partial amount must never turn into a full-order refund.
async function approvedAmount(tx,doc,owner,requireQueue=true){
  const {returnCase:item,customer,lines,total}=doc.data();
  const events=doc.ref.collection('returnEvents');
  const [request,decision,queue]=(await tx.getAll(...['request','decision','queueRefund']
    .map(id=>events.doc(id)))).map(snapshot=>snapshot.data());
  const requireMatch=ok=>{if(!ok)throw new ReturnEvidenceError('Return evidence incomplete');};
  // Equal milliseconds are possible when the emulator processes consecutive steps.
  requireMatch(timestamp(item.requestedAt)&&timestamp(item.reviewedAt)&&item.requestedAt<=item.reviewedAt);
  requireMatch(request?.actor===customer&&customer&&request.status==='requested'&&
    request.at===item.requestedAt&&request.kind===item.kind&&['refund','return'].includes(item.kind)&&
    decision?.actor===owner&&decision.status==='approved'&&decision.kind===item.kind&&
    decision.at===item.reviewedAt);
  requireMatch(Array.isArray(lines)&&lines.length>0&&lines.every(line=>line&&
    Number.isSafeInteger(line.price)&&line.price>0&&Number.isSafeInteger(line.quantity)&&line.quantity>0)&&
    Number.isSafeInteger(total)&&total===lines.reduce((sum,line)=>sum+line.price*line.quantity,0));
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

module.exports={approvedAmount,ReturnEvidenceError,timestamp};
