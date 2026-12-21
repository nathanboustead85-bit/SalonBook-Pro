'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const media=require('../web/chat/media-controls.js');
const read=p=>fs.readFileSync(path.join(__dirname,'..',p),'utf8');
test('image selection is limited to allowed MIME types and 5 MB',()=>{
 for(const type of ['image/jpeg','image/png','image/webp'])assert.equal(media.validatePhoto({type,size:123}).ok,true);
 for(const type of ['image/svg+xml','text/html','application/pdf','image/gif'])assert.equal(media.validatePhoto({type,size:123}).ok,false);
 assert.equal(media.validatePhoto({type:'image/jpeg',size:5*1024*1024+1}).code,'PHOTO_SIZE');
 assert.equal(media.validatePhoto({type:'image/jpeg',size:0}).ok,false);
});
test('voice selection enforces 60 seconds, 10 MB and accepted formats',()=>{
 for(const type of ['audio/webm','audio/ogg','audio/mp4'])assert.equal(media.validateVoice({type,size:1024},60).ok,true);
 assert.equal(media.validateVoice({type:'audio/webm',size:1024},60.01).code,'VOICE_DURATION');
 assert.equal(media.validateVoice({type:'audio/webm',size:10*1024*1024+1},30).code,'VOICE_SIZE');
 assert.equal(media.validateVoice({type:'audio/mpeg',size:1024},30).code,'VOICE_TYPE');
 assert.equal(media.validateVoice({type:'audio/webm',size:1024},0).ok,false);
});
test('business inbox integrates photo and voice UI with disabled default',()=>{
 const html=read('web/chat/business-inbox.html'),js=read('web/chat/business-inbox.js');
 for(const id of ['businessPhoto','businessRecord','businessMediaPreview','businessMediaStatus'])assert.match(html,new RegExp('id="'+id+'"'));
 assert.match(html,/media-controls\.js/);
 assert.match(js,/BoustioMediaControls\.mount/);
 assert.match(js,/disabled:\(\)=>!selected\(\)/);
});
test('preview media cannot be uploaded or sent by browser code',()=>{
 for(const path of ['web/chat/media-controls.js','web/chat/business-inbox.js']){
  const js=read(path);
  assert.doesNotMatch(js,/\bfetch\s*\(|XMLHttpRequest|WebSocket|firebase|localStorage|sessionStorage|indexedDB|\.upload\s*\(/);
  assert.doesNotMatch(js,/innerHTML/);
 }
});
test('all production launch gates remain open',()=>{
 const gates=require('../security/phase51-consolidated-gates.json');
 assert.equal(Object.keys(gates.gates).length,7);
 for(const gate of Object.values(gates.gates))assert.equal(gate.status,'OPEN');
 for(const key of ['messaging','deployment','payments','liveBookings'])assert.equal(gates[key],false);
});

function recordingFixture(){
 const pending=[],recorders=[],tracks=[];
 let time=0;
 function element(){
  return {addEventListener(name,fn){this[name]=fn},setAttribute(){},replaceChildren(){}};
 }
 const context={
  module:{exports:{}},document:{createElement:element},Blob,Date:{now:()=>time},
  setTimeout:()=>1,clearTimeout(){},
  navigator:{mediaDevices:{getUserMedia:()=>new Promise(resolve=>pending.push(resolve))}},
  MediaRecorder:class{
   constructor(){recorders.push(this);this.mimeType='audio/webm'}
   start(){this.state='recording'}
   stop(){this.state='inactive'}
   finish(){this.ondataavailable({data:new Blob(['test'])});this.onstop()}
  }
 };
 require('node:vm').runInNewContext(read('web/chat/media-controls.js'),context);
 const recordButton=element(),preview=element(),status=element();
 const controls=context.module.exports.mount({recordButton,preview,status,photoInput:element()});
 function grant(){
  const track={stopped:false,stop(){this.stopped=true}};
  tracks.push(track);
  pending.shift()({getTracks:()=>[track]});
 }
 return {controls,grant,recorders,tracks,preview,status,click:()=>recordButton.click(),tick:ms=>{time+=ms}};
}

test('a conversation switch cancels pending microphone access without starting a recorder',async()=>{
 const f=recordingFixture();
 const wait=f.click();
 f.controls.clear();f.grant();await wait;
 assert.equal(f.tracks[0].stopped,true);
 assert.equal(f.recorders.length,0);
 assert.equal(f.controls.snapshot().voice,null);
});

test('late callbacks from a previous chat cannot stop or populate the new recording',async()=>{
 const f=recordingFixture();
 const first=f.click();f.grant();await first;
 f.controls.clear();
 assert.equal(f.tracks[0].stopped,true);
 const next=f.click();f.grant();await next;
 f.tick(1200);f.recorders[0].finish();f.recorders[0].onerror();
 assert.equal(f.controls.snapshot().voice,null);
 assert.equal(f.tracks[1].stopped,false);
 f.controls.stop();f.tick(900);f.recorders[1].finish();
 assert.equal(f.tracks[1].stopped,true);
 assert.equal(f.controls.snapshot().voice.seconds,1.2);
 assert.equal(f.controls.snapshot().voice.size,4);
});

test('a late timer cannot turn an overlong recording into a 60 second preview',async()=>{
 const f=recordingFixture();
 const start=f.click();f.grant();await start;
 f.tick(61000);f.controls.stop();f.recorders[0].finish();
 assert.equal(f.controls.snapshot().voice,null);
 assert.equal(f.preview.hidden,true);
 assert.equal(f.tracks[0].stopped,true);
});

test('leaving the inbox releases the microphone and ignores a queued voice preview',async()=>{
 const f=recordingFixture();
 const start=f.click();f.grant();await start;
 f.tick(1000);f.controls.stop();f.controls.dispose();f.recorders[0].finish();
 assert.equal(f.tracks[0].stopped,true);
 assert.equal(f.preview.hidden,true);
 assert.equal(f.controls.snapshot().voice,null);
 await f.click();assert.equal(f.recorders.length,1);
});
