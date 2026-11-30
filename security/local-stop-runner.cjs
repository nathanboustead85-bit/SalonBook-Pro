'use strict';
const {assertLocal}=require('./synthetic-dataset.cjs');
const {createStopController}=require('./staging-stop-controller.cjs');
// Sequential local rehearsal; no external worker or cloud authorization.
function createLocalRunner(plan,env,{maxTaskMs=30000}={}){
 if(!Number.isFinite(maxTaskMs)||maxTaskMs<=0||maxTaskMs>60000)throw Error('Invalid task watchdog');
 assertLocal(env);
 const controller=createStopController(plan),abort=new AbortController();
 let running=false,used=false;
 function stop(){const state=controller.emergencyStop();abort.abort();return state;}
 return Object.freeze({stop,async run(tasks,telemetry,clock){
 if(running||used)throw Error('Runner already used');
 if(!Array.isArray(tasks)||tasks.length>1000||tasks.some(t=>typeof t!=='function'))throw Error('Invalid local tasks');
 running=true;used=true;let dispatched=0,completed=0,state;
 try{
 for(const task of tasks){
 if(abort.signal.aborted)break;
 state=controller.observe(await telemetry(),clock());
 if(state.stopped){abort.abort();break;}
 if(abort.signal.aborted)break;
 dispatched++;
 let timer;
 try{
   await Promise.race([
     Promise.resolve().then(()=>task(abort.signal)),
     new Promise((_,reject)=>{timer=setTimeout(()=>{stop();reject(Error('Local task watchdog exceeded'));},maxTaskMs);})
   ]);
   if(abort.signal.aborted)break;
   completed++;
 }finally{clearTimeout(timer);}

 }
 }catch(e){stop();throw e;}finally{running=false;}
 return Object.freeze({dispatched,completed,stopped:abort.signal.aborted,cloudExecutionAuthorized:false});
 }});
}
module.exports={createLocalRunner};
