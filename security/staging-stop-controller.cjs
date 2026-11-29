'use strict';
const {validateLoadPlan,stopReason}=require('./load-readiness.cjs');
// Local rehearsal only; no cloud execution or external actions.
function createStopController(plan,{maxTelemetryAgeMs=5000}={}){
 validateLoadPlan(plan);
 if(!Number.isFinite(maxTelemetryAgeMs)||maxTelemetryAgeMs<=0)throw Error('Invalid telemetry age');
 const limits=Object.freeze({...plan});let reason=null,last=-1;
 function stop(r){if(reason===null)reason=r;return Object.freeze({stopped:true,reason,cloudExecutionAuthorized:false});}
 return Object.freeze({emergencyStop:()=>stop('manual emergency stop'),observe(sample,now){
 if(reason!==null)return stop(reason);
 if(!Number.isFinite(now)||!Number.isFinite(sample?.observedAtMs)||sample.observedAtMs<0||sample.observedAtMs<=last||sample.observedAtMs>now||now-sample.observedAtMs>maxTelemetryAgeMs)return stop('stale or invalid telemetry');
 last=sample.observedAtMs;
 const r=stopReason(sample,limits);if(r)return stop(r);
 return Object.freeze({stopped:false,reason:null,cloudExecutionAuthorized:false});
 }});
}
module.exports={createStopController};
