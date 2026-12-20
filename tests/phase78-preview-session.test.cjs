'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const vm=require('node:vm');
const html=require('node:fs').readFileSync(require.resolve('../website/manage/index.html'),'utf8');
const visit={id:'test-visit',revision:1,service:'Fixture',staff:'Team',date:'2027-01-20',start:'10:00',status:'confirmed'};
function fixture(){
 const fields={},timers=new Map(),requests=[],events={};
 const on=(name,callback)=>{events[name]=callback;};
 function element(tag){
  return {tag,children:[],querySelector(name){return this.children.find(c=>c.tag===name);},
   append(child){const last=this.children.at(-1);if(last)last.nextElementSibling=child;this.children.push(child);},
   prepend(child){this.children=[child,...this.children.filter(c=>c!==child)];},
   replaceChildren(...children){this.children=children;}};
 }
 const get=id=>fields[id]??=element();
 get('business').value='demo-boustio';
 const response=(status,appointments=[visit])=>({ok:status===200,status,json:async()=>({
  previewOnly:true,acceptingBookings:false,appointments
 })});
 const context=vm.createContext({
  location:{origin:'http://127.0.0.1:5000',search:''},navigator:{onLine:true},URLSearchParams,AbortSignal,
  document:{getElementById:get,createElement:element,addEventListener:on},window:{addEventListener:on},
  setTimeout(fn,ms){timers.set(fn,ms);return fn;},clearTimeout(fn){timers.delete(fn);},
  fetch(url,options){return new Promise(resolve=>requests.push({url,options,resolve,reply:(status,rows)=>resolve(response(status,rows))}));}
 });
 vm.runInContext(html.split('<script>')[1].split('</script>')[0],context);
 const login=async(identity="synthetic",rows=[visit])=>{
  const ready=vm.runInContext("session",context)(Date.now(),identity,3600,"refresh");
  requests.at(-1).reply(200,rows);
  await ready;
 };
 const tick=()=>{
  const polls=[...timers].filter(([,ms])=>ms===5000);
  assert.equal(polls.length,1);
  const fn=polls[0][0];
  timers.delete(fn);
  fn();
 };
 return {get,requests,login,tick,events,context,polls:()=>[...timers.values()].filter(ms=>ms===5000).length};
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

test('a valid poll clears a changed or missing appointment before another confirmation',async()=>{
 for(const rows of [[],[visit,visit],...[{id:'other'},{revision:2},{status:'cancelled'},
  {date:'2027-01-21'},{start:'12:15'},{staff:'Other'},{serviceId:'replacement'}].map(change=>[{...visit,...change}])]){
  const {get,requests,login,tick,polls}=fixture();
  await login();
  get('history').children[0].children[1].onclick();
  tick();
  requests[1].reply(200,rows);
  await flush();
  assert.equal(get('preview').hidden,true);
  assert.equal(get('preview').children.length,0);
  assert.equal(get('refresh').disabled,false);
  assert.equal(get('history').children.length,0);
  assert.equal(polls(),1);
  tick();
  requests[2].reply(200,[]);
  await flush();
  assert.equal(get('status').textContent,'No appointments');
  assert.equal(requests.length,3);
  assert.ok(requests.every(r=>r.url.startsWith('/api/customer-history?')));
 }
});

test('a change to another visit leaves the selected appointment preview in place',async()=>{
 const {get,requests,login,tick,polls}=fixture();
 await login();
 get('history').children[0].children[1].onclick();
 const original=get('preview').children[0];
 tick();
 requests[1].reply(200,[{...visit,id:'other',revision:2},{...visit}]);
 await flush();
 assert.equal(get('preview').children[0],original);
 assert.equal(polls(),1);
});

test('a previous customer history body finishing after account switch cannot replace the new view',async()=>{
 const {get,login,requests,tick,polls}=fixture();
 await login('fixture-first');
 tick();
 let finish;
 requests.at(-1).resolve({ok:true,status:200,json:()=>new Promise(resolve=>{finish=resolve;})});
 await flush();
 assert.equal(typeof finish,'function');
 get('signout').onclick();
 await login('fixture-second',[{...visit,service:'Second service'}]);
 const current=get('history').children[0];
 assert.match(current.children[0].textContent,/Second service/);
 finish({previewOnly:true,acceptingBookings:false,appointments:[visit]});
 await flush();
 assert.deepEqual(get('history').children,[current]);
 assert.equal(polls(),1);
 tick();
 assert.equal(requests.at(-1).options.headers.Authorization,'Bearer fixture-second');
 requests.at(-1).reply(200,[]);
 await flush();
 assert.equal(get('history').children.length,0);
});

test('offline and hidden previews discard in-flight history until a fresh server response',async()=>{
 for(const event of ['offline','visibilitychange']){
  const {get,login,requests,tick,polls,events,context}=fixture();
  await login();
  get('history').children[0].children[1].onclick();
  tick();
  if(event==='offline')context.navigator.onLine=false;
  else context.document.hidden=true;
  events[event]();
  requests.at(-1).reply(200);
  await flush();
  assert.equal(get('history').children.length,0);
  assert.equal(get('preview').children.length,0);
  assert.equal(get('preview').hidden,true);
  assert.equal(polls(),0);
  context.document.hidden=false;
  context.navigator.onLine=true;
  events[event==='offline'?'online':event]();
  assert.equal(requests.length,3);
  assert.equal(get('history').children.length,0);
  requests.at(-1).reply(200,[{...visit,service:'After reconnect'}]);
  await flush();
  assert.match(get('history').children[0].children[0].textContent,/After reconnect/);
  assert.equal(polls(),1);
 }
});

test('page exit clears private history and ignores an unfinished renewal',async()=>{
 const {get,login,requests,polls,events}=fixture();
 await login();
 get('password').value='fixture';
 const renewal=get('renew').onclick();
 assert.match(requests.at(-1).url,/securetoken/);
 events.pagehide();
 requests.at(-1).resolve({ok:true,json:async()=>({id_token:'fixture-new',expires_in:3600,refresh_token:'fixture-refresh'})});
 await renewal;
 assert.equal(requests.length,2);
 assert.equal(get('password').value,'');
 assert.equal(get('status').textContent,'Signed out');
 assert.equal(get('history').children.length,0);
 assert.equal(get('renew').disabled,true);
 assert.equal(polls(),0);
});

test('practice payment responses respect the session that requested them',async()=>{
 for(const outcome of ['current rejection','late rejection','late success','current success']){
  const {get,login,requests,polls}=fixture();
  const slug='test-'+'a'.repeat(32);
  get('business').value=slug;
  const panel=get('preview');
  panel.scrollIntoView=()=>{};
  await login('fixture-first');
  const button=get('history').children[0].children.find(b=>b.textContent==='Payment summary');
  button.onclick();
  const box=panel.children[0],note=box.children[2];
  Object.defineProperty(box,'isConnected',{get:()=>panel.children.includes(box)});
  const summary=requests.at(-1);
  assert.equal(summary.url,'/api/appointment-summary');
  assert.equal(summary.options.cache,'no-store');
  assert.equal(summary.options.headers.Authorization,'Bearer fixture-first');
  const switched=outcome.startsWith('late');
  if(switched){
   get('signout').onclick();
   await login('fixture-second',[]);
   button.onclick();
   assert.equal(requests.length,3);
  }
  if(outcome.endsWith('rejection'))summary.reply(401);
  else summary.resolve({ok:true,status:200,json:async()=>({
   synthetic:true,slug,id:visit.id,receipt:'a'.repeat(16),checkedAt:1,business:'Practice',
   total:1000,deposit:0,balance:0,refunds:0,tips:0,outstanding:1000,transactions:[]
  })});
  await flush();
  if(outcome==='current success'){
   assert.match(note.textContent,/Practice review/);
   assert.equal(panel.hidden,false);
   assert.equal(polls(),2);
   continue;
  }
  assert.equal(panel.hidden,true);
  assert.equal(panel.children.length,0);
  assert.equal(get('history').children.length,0);
  assert.equal(polls(),switched?1:0);
  if(switched)assert.equal(get('status').textContent,'No appointments');
  else assert.match(get('status').textContent,/Session expired/);
 }
});
