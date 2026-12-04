// Offline HTTP contract rehearsal; exported entry never activates a cloud service.
const origin='https://boustio-staging.web.app';
const route='/api/business-setup?calendar=1';
function response(status,body={error:'Unavailable',acceptingBookings:false}){
 return {status,headers:{'Cache-Control':'no-store','Content-Type':'application/json','X-Content-Type-Options':'nosniff','Vary':'Origin'},body};
}
async function rehearse(req,read){
 if(req.method!=='GET')return response(405);
 if(req.url!==route)return response(404);
 if(req.origin!==undefined&&req.origin!==origin)return response(403);
 if(req.body!==undefined&&req.body!==null)return response(400);
 if(typeof req.authorization!=='string'||req.authorization.length>16400||!/^Bearer [A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+$/.test(req.authorization))return response(401);
 try{
 const result=await read(req.authorization);
 if(result.status!==200)return response([401,403,404,503].includes(result.status)?result.status:503);
 const b=result.body;
 if(b?.synthetic!==true||b.acceptingBookings!==false||!Array.isArray(b.appointments)||b.appointments.length>500)return response(503);
 const keys=['id','date','start','end','service','staff','status','revision'];
 if(b.appointments.some(r=>!r||keys.some(k=>!Object.hasOwn(r,k))||Object.keys(r).length!==keys.length))return response(503);
 return response(200,{synthetic:true,acceptingBookings:false,appointments:b.appointments});
 }catch{return response(503);}
}
function entry(){return response(503);}
module.exports={rehearse,entry};
