'use strict';
const {dataset}=require('./synthetic-dataset.cjs');
function fixtures(count){
 const customers=dataset(count);
 return Array.from({length:Math.ceil(count/10)},(_,i)=>{
 const id='synthetic-business-'+i;
 return {id,synthetic:true,staff:{id:'staff',name:'Fictional staff',synthetic:true},service:{id:'cut',name:'Fictional haircut',durationMinutes:30,price:20,synthetic:true},appointments:customers.slice(i*10,i*10+10).map((c,j)=>({id:c.id,customer:c,staffId:'staff',serviceId:'cut',businessId:id,startMinute:540+j*30,synthetic:true}))};
 });
}
module.exports={fixtures};
