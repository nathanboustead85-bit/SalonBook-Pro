// Read-only adapter for a separately initialized staging Admin Firestore instance.
const {createHash}=require('node:crypto');
const {catalogueEntry}=require('./staging-calendar-contract.cjs');
function createStore(db,app){
 if(app?.options?.projectId!=='boustio-staging'||db?.projectId!=='boustio-staging')throw Error('Wrong staging project');
 if(db.databaseId!=='boustio-synthetic')throw Error('Wrong staging database');
 return {projectId:'boustio-staging',async readOwnerSnapshot(uid,slug,limit){
  if(typeof uid!=='string'||!uid||uid.length>128||uid.includes('/')||slug!=='test-'+createHash('sha256').update(uid).digest('hex').slice(0,32)||limit!==501)throw Error('Invalid scope');
  const setupRef=db.collection('syntheticBusinessSetup').doc(uid);
  const businessRef=db.collection('previewBusinesses').doc(slug);
  return db.runTransaction(async tx=>{
   const setup=(await tx.get(setupRef)).data(),c=(await tx.get(businessRef)).data();
   if(!setup?.details||c?.syntheticOwner!==uid||c.business?.slug!==slug||c.business?.acceptingBookings!==false)return null;
   const snapshot=await tx.get(businessRef.collection('appointments').limit(limit));
   const {size,docs}=snapshot;
   if(size>500)throw Error('Calendar exceeds limit');
   // A partial read must never replace the owner's calendar with an empty list.
   if(!Array.isArray(docs)||size!==docs.length)throw Error('Incomplete calendar');
   const rows=Array.from(docs,d=>{
    if(typeof d?.data!=='function')throw Error('Incomplete calendar');
    const a=d.data();
    if(a.synthetic!==true)throw Error('Non-synthetic row');
    const service=catalogueEntry(c.services,a.serviceId)?.name;
    const staff=catalogueEntry(c.staff,a.staffId)?.name;
    return {id:d.id,slug,synthetic:true,date:a.date,start:a.start,end:a.end,status:a.status,revision:a.revision,service,staff};
   }).sort((a,b)=>(a.date+a.start).localeCompare(b.date+b.start));
   return {setup:{owner:uid,completed:true},catalogue:c,rows};
  },{readOnly:true});
 }};
}
module.exports={createStore};
