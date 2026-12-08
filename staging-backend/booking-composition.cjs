'use strict';
const {createBookingEntry}=require('./booking-http-entry.cjs');
const {createVerifierClient}=require('./booking-verifier.cjs');
const {createTransport}=require('./booking-verifier-transport.cjs');
function createBookingComposition({approved,loadWriter,endpoint,getServiceToken,fetcher}){
 const transport=createTransport({approved,endpoint,getServiceToken,fetcher});
 return createBookingEntry({approved,loadWriter,verifyRemoteSession:createVerifierClient({transport})});
}
module.exports={createBookingComposition};
