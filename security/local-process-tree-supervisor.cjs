'use strict';
const {spawn}=require('node:child_process');
const {assertLocal}=require('./synthetic-dataset.cjs');
// Linux-only synthetic process group. No arbitrary executable, cloud transport or shell.
const code=Object.freeze({
 normal:"process.exit(0)",
 tree:"const {spawn}=require('node:child_process');spawn(process.execPath,['-e','setInterval(()=>{},1000)'],{stdio:'ignore'});setInterval(()=>{},1000)",
 resistantTree:"const {spawn}=require('node:child_process');spawn(process.execPath,['-e','process.on(\"SIGTERM\",()=>{});setInterval(()=>{},1000)'],{stdio:'ignore'});process.on('SIGTERM',()=>{});setInterval(()=>{},1000)"
});
function createTreeSupervisor(env,{timeoutMs=350,graceMs=150}={}){
 assertLocal(env);
 if(process.platform!=='linux')throw Error('Linux-only process group rehearsal');
 for(const n of [timeoutMs,graceMs])if(!Number.isInteger(n)||n<1||n>60000)throw Error('Invalid limit');
 let used=false,stopped=false;
 return Object.freeze({async run(modes){
  if(used||stopped)throw Error('Supervisor already used');
  if(!Array.isArray(modes)||modes.length>1000||modes.some(m=>!Object.hasOwn(code,m)))throw Error('Invalid synthetic mode');
  used=true;const results=[];
  for(const mode of modes){
   if(stopped)break;
   const result=await new Promise((resolve,reject)=>{
    const proc=spawn(process.execPath,['-e',code[mode]],{detached:true,stdio:'ignore',shell:false,env:{PATH:process.env.PATH||''}});
    let finished=false,timedOut=false,escalated=false;
    const signalGroup=signal=>{if(proc.pid)try{process.kill(-proc.pid,signal);}catch(e){if(e.code!=='ESRCH')throw e;}};
    const timeout=setTimeout(()=>{timedOut=true;stopped=true;signalGroup('SIGTERM');},timeoutMs);
    const escalation=setTimeout(()=>{if(timedOut){escalated=true;signalGroup('SIGKILL');}},timeoutMs+graceMs);
    const finish=(err,exitCode,signal)=>{
     if(finished)return;finished=true;clearTimeout(timeout);
     // Keep escalation timer alive after parent exits: descendants can outlive it.
     if(!timedOut)clearTimeout(escalation);
     if(err){stopped=true;reject(err);}else resolve(Object.freeze({mode,code:exitCode,signal,timedOut,escalated,groupId:proc.pid}));
    };
    proc.once('error',e=>finish(e,null,null));proc.once('close',(c,s)=>finish(null,c,s));
   });
   results.push(result);
   if(result.timedOut||result.code!==0){stopped=true;break;}
  }
  return Object.freeze({results,stopped,cloudExecutionAuthorized:false});
 }});
}
module.exports={createTreeSupervisor};
