const {createSyntheticBooking}=require('./synthetic-booking.cjs');
function createBookingEntry({approved,loadWriter,verifyRemoteSession}){
 let book;
 return async(req,res)=>{
  res.set('Cache-Control','no-store');res.set('X-Content-Type-Options','nosniff');
  const fail=status=>res.status(status).json({error:'Unavailable',acceptingBookings:false});
  if(approved!==true)return fail(503);
  if(req.method!=='POST'||req.originalUrl!=='/api/synthetic-booking'||req.headers?.origin!=='https://boustio-staging.web.app')return fail(403);
  if(!/^application\/json(?:;|$)/i.test(req.headers?.['content-type']||'')||!Buffer.isBuffer(req.rawBody)||req.rawBody.length>4096)return fail(400);
  let body;
  try{body=JSON.parse(req.rawBody.toString('utf8'));}catch{return fail(400);}
  if(!body||typeof body!=='object'||Array.isArray(body))return fail(400);
  try{
   if(typeof verifyRemoteSession!=='function')return fail(503);
   book??=createSyntheticBooking({...loadWriter(),verify:(authorization,_auth,now)=>verifyRemoteSession(authorization,now)});
   const result=await book({method:req.method,url:req.originalUrl,origin:req.headers.origin,authorization:req.headers.authorization,body});
   return result.status===200?res.status(200).json(result.body):fail(result.status);
  }catch{return fail(503);}
 };
}
module.exports={createBookingEntry};
