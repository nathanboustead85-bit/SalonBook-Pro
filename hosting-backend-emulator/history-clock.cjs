'use strict';
// The emulator client and Functions worker run on the same Linux host.
// Use elapsed milliseconds on that host, independent of each Node process's
// estimate of its start time in UTC. These values are never calendar dates.
function hostMillis(){
  return Number(process.hrtime.bigint())/1e6;
}
function entryStamp(ms){
  return ms.toFixed(3).padStart(17,'0');
}
module.exports={hostMillis,entryStamp};
