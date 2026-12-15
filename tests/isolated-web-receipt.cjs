'use strict';
const assert=require('node:assert/strict');

// Android reads the seeded appointment ID, while the web emulator identifies the submitted request.
module.exports=function webReceipt(command,receipt){
  assert.equal(command.action,'create');
  assert.ok(['new-fixture','browser-fixture'].includes(command.appointmentId));
  assert.equal(receipt.appointmentId,command.appointmentId);
  assert.match(command.requestId,/^[a-zA-Z0-9-]{1,80}$/);
  return {synthetic:true,acceptingBookings:false,id:'synthetic-'+command.requestId};
};
