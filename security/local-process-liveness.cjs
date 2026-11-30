'use strict';
const fs=require('node:fs');
const {assertLocal}=require('./synthetic-dataset.cjs');
function inspectGroup(env,groupId){
 assertLocal(env);
 if(process.platform!=='linux'||!fs.existsSync('/proc'))throw Error('Linux procfs required');
 if(!Number.isSafeInteger(groupId)||groupId<=1)throw Error('Invalid process group');
 const live=[],zombies=[];
 for(const entry of fs.readdirSync('/proc')){
  if(!/^\d+$/.test(entry))continue;
  let stat;
  try{stat=fs.readFileSync('/proc/'+entry+'/stat','utf8');}catch(e){if(['ENOENT','ESRCH','EACCES'].includes(e.code))continue;throw e;}
  const close=stat.lastIndexOf(')');if(close<0)throw Error('Malformed proc stat');
  const fields=stat.slice(close+2).trim().split(/\s+/);
  if(Number(fields[2])!==groupId)continue;
  const item=Object.freeze({pid:Number(entry),state:fields[0]});
  if(fields[0]==='Z'||fields[0]==='X')zombies.push(item);else live.push(item);
 }
 return Object.freeze({groupId,live:Object.freeze(live),zombies:Object.freeze(zombies),clear:live.length===0});
}
async function waitForGroupExit(env,groupId,{timeoutMs=2000,pollMs=25}={}){
 if(!Number.isInteger(timeoutMs)||timeoutMs<1||timeoutMs>10000||!Number.isInteger(pollMs)||pollMs<1||pollMs>timeoutMs)throw Error('Invalid liveness wait');
 const deadline=Date.now()+timeoutMs;
 while(true){
  const result=inspectGroup(env,groupId);
  if(result.clear)return result;
  if(Date.now()>=deadline)throw Error('Live orphan process remains');
  await new Promise(resolve=>setTimeout(resolve,pollMs));
 }
}
module.exports={inspectGroup,waitForGroupExit};
