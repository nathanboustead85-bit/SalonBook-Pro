'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const vm=require('node:vm');
const fs=require('node:fs');
const html=fs.readFileSync(require.resolve('../website/account-action/index.html'),'utf8');
const script=html.split('<script>')[1].split('</script>')[0];

function page(mode='resetPassword'){
 const fields=Object.fromEntries(['heading','status','passwordLabel','password','form','confirm'].map(id=>[id,{value:'',hidden:id==='form'||id==='passwordLabel'}]));
 const requests=[];
 let leave;
 const location={origin:'http://127.0.0.1:5000',pathname:'/account-action/',search:'?mode='+mode+'&oobCode=synthetic'};
 vm.runInNewContext(script,{
  URLSearchParams,AbortSignal,location,
  history:{replaceState:()=>{location.search='';}},
  window:{addEventListener:(name,fn)=>{if(name==='pagehide')leave=fn;}},
  document:{getElementById:id=>fields[id]},
  fetch:(url,options)=>new Promise(resolve=>requests.push({url,options,reply:ok=>resolve({ok,json:async()=>({})})}))
 });
 assert.equal(location.search,'');
 return {fields,requests,leave,submit:()=>fields.form.onsubmit({preventDefault(){}})};
}
const flush=()=>new Promise(resolve=>setImmediate(resolve));

test('a late recovery check cannot reopen a discarded page',async()=>{
 const p=page();
 p.leave();
 p.requests[0].reply(true);
 await flush();
 assert.equal(p.fields.form.hidden,true);
 assert.match(p.fields.status.textContent,/closed/i);
 await p.submit();
 assert.equal(p.requests.length,1);
});

test('navigating away clears the password and closes either ready account form',async()=>{
 for(const mode of ['resetPassword','verifyEmail']){
  const p=page(mode);
  if(mode==='resetPassword'){p.requests[0].reply(true);await flush();}
  assert.equal(p.fields.form.hidden,false);
  p.fields.password.value='synthetic-only';
  p.leave();
  assert.equal(p.fields.password.value,'');
  assert.equal(p.fields.form.hidden,true);
  const count=p.requests.length;
  await p.submit();
  assert.equal(p.requests.length,count);
 }
});

test('late account action outcomes cannot replace the closed page status',async()=>{
 for(const ok of [true,false]){
  const p=page('verifyEmail');
  const pending=p.submit();
  await p.submit();
  assert.equal(p.requests.length,1);
  p.leave();
  p.requests[0].reply(ok);
  await pending;
  assert.match(p.fields.status.textContent,/closed/i);
 }
});

test('an expired unused reset link never opens the form or sends a password',async()=>{
 const p=page();
 p.requests[0].reply(false);
 await flush();
 assert.equal(p.fields.form.hidden,true);
 assert.match(p.fields.status.textContent,/Invalid or expired/);
 await p.submit();
 assert.equal(p.requests.length,1);
 assert.equal(Object.hasOwn(JSON.parse(p.requests[0].options.body),'newPassword'),false);
});

test('only a validated reset form can submit once and an active page shows success',async()=>{
 const p=page();
 await p.submit();
 assert.equal(p.requests.length,1);
 p.requests[0].reply(true);
 await flush();
 p.fields.password.value='synthetic-only';
 const pending=p.submit();
 await p.submit();
 assert.equal(p.requests.length,2);
 for(const {options} of p.requests){
  assert.equal(options.credentials,'omit');
  assert.equal(options.redirect,'error');
 }
 assert.equal(p.fields.password.value,'');
 p.requests[1].reply(true);
 await pending;
 assert.match(p.fields.status.textContent,/Password updated/);
 assert.equal(p.fields.form.hidden,true);
});
