'use strict';
const {createBookingEntry}=require('./booking-http-entry.cjs');
const {createVerifierClient}=require('./booking-verifier.cjs');
const {createTransport}=require('./booking-verifier-transport.cjs');
function createBookingComposition({approved,loadWriter,endpoint,getServiceToken,fetcher}){
 const transport=createTransport({approved,endpoint,getServiceToken,fetcher});
 return createBookingEntry({approved,loadWriter,verifyRemoteSession:createVerifierClient({transport})});
}
module.exports={createBookingComposition};

 // Strict candidate boundary; legacy offline composition remains available for existing tests.
function createIdentityBoundBooking({identityPolicy,...options}){
 if(typeof identityPolicy?.requireRuntime!=='function')throw Error('Runtime identity policy required');
 const entry=createBookingComposition(options);
 return async(req,res)=>{
  if(options.approved!==true)return entry(req,res);
  try{await identityPolicy.requireRuntime('writer');}
  catch{res.set('Cache-Control','no-store');return res.status(503).json({error:'Unavailable',acceptingBookings:false});}
  return entry(req,res);
 };
}
module.exports.createIdentityBoundBooking=createIdentityBoundBooking;
