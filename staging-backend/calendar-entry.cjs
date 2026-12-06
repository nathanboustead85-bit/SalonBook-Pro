const {createRuntimeCalendar}=require('./runtime-calendar.cjs');
function createCalendarEntry({approved,loadRuntime}){
 let runtime;
 return async (req,res)=>{
  res.set('Cache-Control','no-store');
  const unavailable=()=>res.status(503).json({error:'Unavailable',acceptingBookings:false});
  if(approved!==true)return unavailable();
  try{
   runtime??=createRuntimeCalendar(loadRuntime());
   const result=await runtime(req);
   for(const [key,value] of Object.entries(result.headers))res.set(key,value);
   return res.status(result.status).json(result.body);
  }catch{return unavailable();}
 };
}
module.exports={createCalendarEntry};
