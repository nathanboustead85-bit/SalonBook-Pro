'use strict';
const {resolveRoute}=require('../../security/release-route-resolver.cjs');
// Inject trusted Firestore instance; no credentials or deployment configuration here.
function createHandler(db){
 const adapter={runTransaction:f=>db.runTransaction(t=>f({
 getRoute:async slug=>(await t.get(db.doc('businessSlugs/'+slug))).data(),
 getPublic:async id=>(await t.get(db.doc('publicBusinesses/'+id))).data()
 }))};
 return async(req,res)=>{
 res.set('Cache-Control','no-store');
 if(req.method!=='GET')return res.status(405).json({error:'Unavailable'});
 try{const result=await resolveRoute(adapter,req.query?.slug);
 return result?res.status(200).json(result):res.status(404).json({error:'Unavailable'});
 }catch{return res.status(503).json({error:'Unavailable'})}
 };
}
module.exports={createHandler};
