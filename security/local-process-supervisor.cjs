'use strict';
const {spawn}=require('node:child_process');
const {assertLocal}=require('./synthetic-dataset.cjs');
// Only fixed synthetic programs; no shell, no user-supplied executable or cloud transport.
const programs=Object.freeze({
  normal:"process.stdout.write('synthetic-ok\\n')",
  stalled:"setInterval(()=>{},1000)",
  resistant:"process.on('SIGTERM',()=>{});setInterval(()=>{},1000)"
});
function createLocalProcessSupervisor(env,{timeoutMs=100,graceMs=50}={}){
 assertLocal(env);
 for(const v of [timeoutMs,graceMs])if(!Number.isInteger(v)||v<1||v>60000)throw Error('Invalid timeout');
 let used=false,stopped=false,child=null;
 return Object.freeze({
  stop(){stopped=true;if(child&&!child.killed)child.kill('SIGTERM');},
  async run(modes){
   if(used||stopped)throw Error('Supervisor stopped or already used');
   if(!Array.isArray(modes)||modes.length>1000||modes.some(m=>!Object.hasOwn(programs,m)))throw Error('Invalid synthetic programs');
   used=true;const results=[];
   for(const mode of modes){
    if(stopped)break;
    const result=await new Promise((resolve,reject)=>{
     const proc=spawn(process.execPath,['-e',programs[mode]],{stdio:'ignore',shell:false,env:{PATH:process.env.PATH||''}});
     child=proc;let timedOut=false,escalated=false,finished=false;
     const terminate=()=>{if(finished)return;timedOut=true;stopped=true;proc.kill('SIGTERM');};
     const timeout=setTimeout(terminate,timeoutMs);
     const escalation=setTimeout(()=>{if(!finished&&timedOut){escalated=true;proc.kill('SIGKILL');}},timeoutMs+graceMs);
     const finish=(error,code,signal)=>{
      if(finished)return;finished=true;clearTimeout(timeout);clearTimeout(escalation);child=null;
      if(error){stopped=true;reject(error);}else resolve(Object.freeze({mode,code,signal,timedOut,escalated}));
     };
     proc.once('error',e=>finish(e,null,null));
     proc.once('close',(code,signal)=>finish(null,code,signal));
    });
    results.push(result);
    if(result.timedOut||result.code!==0){stopped=true;break;}
   }
   return Object.freeze({results,stopped,cloudExecutionAuthorized:false});
  }
 });
}
module.exports={createLocalProcessSupervisor};
