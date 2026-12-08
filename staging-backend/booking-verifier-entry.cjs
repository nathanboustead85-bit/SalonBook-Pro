'use strict';
const {createVerifier}=require('./booking-verifier.cjs');
// Candidate only. Requires private platform IAM invocation before any activation.
function createVerifierEntry({approved,loadRuntime}){
 return async (req,res)=>{
  res.set('Cache-Control','no-store');
  res.set('X-Content-Type-Options','nosniff');
  const reject=status=>res.status(status).json({error:'Unavailable'});
  if(approved!==true)return reject(503);
  if(req.method!=='POST'||!/^application\/json(?:;|$)/i.test(req.headers?.['content-type']||'')||!Buffer.isBuffer(req.rawBody)||req.rawBody.length>17000)return reject(400);
  let body;
  try{body=JSON.parse(req.rawBody.toString('utf8'));}catch{return reject(400);}
  if(!body||Object.keys(body).join(',')!=='authorization'||typeof body.authorization!=='string'||body.authorization.length>16400||!/^Bearer [A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+$/.test(body.authorization))return reject(400);
  try{
   const runtime=await loadRuntime();
   const session=await createVerifier(runtime)(body.authorization);
   if(!session||session.uid!=='E5sYhpGqSbbUERwRm72GGP8LA0o2')return reject(401);
   return res.status(200).json(session);
  }catch{return reject(503);}
 };
}
module.exports={createVerifierEntry};

function createIdentityBoundVerifier({identityPolicy,...options}){
 if(typeof identityPolicy?.requireWriterToken!=='function')throw Error('Service identity policy required');
 const entry=createVerifierEntry(options);
 return async(req,res)=>{
  if(options.approved!==true)return entry(req,res);
  try{
   const header=req.headers?.authorization;
   if(typeof header!=='string'||!header.startsWith('Bearer '))throw Error('Missing identity');
   await identityPolicy.requireWriterToken(header.slice(7));
  }catch{res.set('Cache-Control','no-store');return res.status(403).json({error:'Unavailable'});}
  return entry(req,res);
 };
}
module.exports.createIdentityBoundVerifier=createIdentityBoundVerifier;
