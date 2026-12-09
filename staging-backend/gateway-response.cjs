'use strict';
const unavailable=()=>({status:503,body:{error:'Unavailable',acceptingBookings:false}});
async function sanitizeBookingResponse(response){
 try{
  if([400,401,403,409].includes(response.status)){
   await response.body?.cancel();
   return {status:response.status,body:{error:'Unavailable',acceptingBookings:false}};
  }
  if(response.status!==200||!/^application\/json(?:;|$)/i.test(response.headers.get('content-type')||'')){
   await response.body?.cancel();return unavailable();
  }
  const reader=response.body?.getReader();if(!reader)return unavailable();
  const chunks=[];let size=0,complete=false;
  try{
   while(true){const {done,value}=await reader.read();if(done){complete=true;break;}size+=value.byteLength;if(size>4096)throw Error('Oversized response');chunks.push(Buffer.from(value));}
   const body=JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(Buffer.concat(chunks,size)));
   if(!body||Object.keys(body).sort().join(',')!=='acceptingBookings,appointmentId,synthetic'||body.synthetic!==true||body.acceptingBookings!==false||typeof body.appointmentId!=='string'||!/^[0-9a-f]{64}$/.test(body.appointmentId))return unavailable();
   return {status:200,body:{synthetic:true,appointmentId:body.appointmentId,acceptingBookings:false}};
  }finally{if(!complete)await reader.cancel().catch(()=>{});reader.releaseLock();}
 }catch{return unavailable();}
}
module.exports={sanitizeBookingResponse};
