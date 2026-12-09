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

// Production composition must verify the dedicated reader before loading Firebase.
function createIdentityBoundCalendar({approved,loadRuntime,readRuntimeIdentity}){
 const entry=createCalendarEntry({approved,loadRuntime});
 return async(req,res)=>{
  if(approved!==true)return entry(req,res);
  try{
   const identity=await readRuntimeIdentity();
   if(identity?.projectId!=='boustio-staging'||identity.email!=='boustio-staging-calendar@boustio-staging.iam.gserviceaccount.com')throw Error('Wrong calendar identity');
  }catch{
   res.set('Cache-Control','no-store');
   return res.status(503).json({error:'Unavailable',acceptingBookings:false});
  }
  return entry(req,res);
 };
}
module.exports.createIdentityBoundCalendar=createIdentityBoundCalendar;
