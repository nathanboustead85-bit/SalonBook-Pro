'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const vm=require('node:vm');
const html=require('node:fs').readFileSync(require.resolve('../website/manage/index.html'),'utf8');
function fixture(){
 const fields={},timers=new Map(),requests=[];
 function element(){
  return {children:[],append(child){this.children.push(child);},
   replaceChildren(...children){this.children=children;}};
 }
 const get=id=>fields[id]??=element();
 get('business').value='demo-boustio';
 const response=status=>({ok:status===200,status,json:async()=>({
  previewOnly:true,acceptingBookings:false,appointments:[{status:'confirmed',service:'Fixture'}]
 })});
 const context=vm.createContext({
  location:{origin:'http://127.0.0.1:5000',search:''},navigator:{onLine:true},URLSearchParams,AbortSignal,
  document:{getElementById:get,createElement:element,addEventListener(){}},window:{addEventListener(){}},
  setTimeout(fn,ms){timers.set(fn,ms);return fn;},clearTimeout(fn){timers.delete(fn);},
  fetch(url,options){return new Promise(resolve=>requests.push({url,options,reply:status=>resolve(response(status))}));}
 });
 vm.runInContext(html.split('<script>')[1].split('</script>')[0],context);
 const login=async()=>{
  const ready=vm.runInContext("session(Date.now(),'synthetic',3600,'refresh')",context);
  requests.at(-1).reply(200);
  await ready;
 };
 const tick=()=>{
  const polls=[...timers].filter(([,ms])=>ms===5000);
  assert.equal(polls.length,1);
  const fn=polls[0][0];
  timers.delete(fn);
  fn();
 };
 return {get,requests,login,tick,polls:()=>[...timers.values()].filter(ms=>ms===5000).length};
}
const flush=()=>new Promise(resolve=>setImmediate(resolve));

test('customer preview retains valid edits but clears private content on rejected access',async()=>{
 for(const status of [401,403]){
  const {get,requests,login,tick}=fixture();
  await login();
  get('history').children[0].children[1].onclick();
  const preview=get('preview'),original=preview.children[0];
  assert.equal(preview.hidden,false);
  tick();
  assert.equal(requests.length,2);
  assert.equal(requests[1].url,requests[0].url);
  assert.equal(requests[1].options.cache,'no-store');
  requests[1].reply(200);
  await flush();
  assert.equal(preview.children[0],original);
  tick();
  requests[2].reply(status);
  await flush();
  assert.equal(preview.hidden,true);
  assert.equal(preview.children.length,0);
  assert.equal(get('history').children.length,0);
  assert.equal(get('renew').disabled,true);
  assert.equal(get('refresh').disabled,true);
 }
});

test('a late denial for a previous session cannot clear the next customer preview',async()=>{
 for(const status of [401,403]){
  const {get,requests,login,tick}=fixture();
  await login();
  get('history').children[0].children[1].onclick();
  tick();
  assert.equal(requests.length,2);
  const previous=requests[1];
  get('signout').onclick();
  await login();
  get('history').children[0].children[1].onclick();
  previous.reply(status);
  await flush();
  assert.equal(get('preview').hidden,false);
  assert.equal(get('history').children.length,1);
  assert.equal(get('refresh').disabled,false);
  tick();
  assert.equal(requests.length,4);
 }
});

test('an unavailable preview check hides private details and resumes ordinary polling',async()=>{
 const {get,requests,login,tick}=fixture();
 await login();
 get('history').children[0].children[1].onclick();
 tick();
 requests[1].reply(503);
 await flush();
 assert.equal(get('preview').hidden,true);
 assert.equal(get('history').children.length,0);
 assert.match(get('status').textContent,/History unavailable/);
 tick();
 requests[2].reply(200);
 await flush();
 assert.equal(get('history').children.length,1);
 assert.equal(get('preview').hidden,true);
});

test('a delayed successful preview check cannot restart polling after sign-out',async()=>{
 const {get,requests,login,tick,polls}=fixture();
 await login();
 get('history').children[0].children[1].onclick();
 tick();
 get('signout').onclick();
 requests[1].reply(200);
 await flush();
 assert.equal(get('history').children.length,0);
 assert.equal(get('preview').hidden,true);
 assert.equal(get('status').textContent,'Signed out');
 assert.equal(polls(),0);
});
