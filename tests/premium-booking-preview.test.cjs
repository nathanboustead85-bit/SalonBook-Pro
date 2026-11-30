'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const booking=fs.readFileSync(path.join(__dirname,'../website/book/index.html'),'utf8');
const home=fs.readFileSync(path.join(__dirname,'../website/index.html'),'utf8');
test('premium mobile booking CSS and viewport remain present',()=>{
 assert.match(booking,/<meta name="viewport" content="width=device-width, initial-scale=1">/);
 assert.match(booking,/Premium mobile booking presentation/);
 assert.match(booking,/@media \(max-width:480px\)/);
 assert.match(booking,/min-height:52px/);
 assert.match(booking,/background:linear-gradient\(125deg,#087f80,#075b60\)/);
 assert.match(booking,/select:focus-visible/);
});
test('demo booking is explicitly preview-only and submit is disabled',()=>{
 assert.match(booking,/Bookings are not open yet/);
 assert.match(booking,/No appointment will be created or reserved/);
 assert.match(booking,/<button class="disabled-action" type="button" disabled>/);
 assert.match(booking,/Confirmation — coming soon/);
});
test('chat remains disabled in markup',()=>{
 assert.match(booking,/<input id="chatName"[^>]*disabled/);
 assert.match(booking,/<textarea id="chatMessage"[^>]*disabled/);
 assert.match(booking,/<button id="chatSend" type="button" disabled>/);
 assert.match(booking,/Customer messaging is not live yet/);
});
test('booking retains existing catalogue logic and no real booking endpoint is introduced',()=>{
 assert.match(booking,/const catalogueFiles = Object.freeze/);
 assert.match(booking,/loadCatalogue\(\)/);
 assert.match(booking,/\/book\/customer-chat\.js/);
 assert.equal((booking.match(/<style>/g)||[]).length,1);
 assert.equal((booking.match(/<\/style>/g)||[]).length,1);
});
test('homepage still links to preview with development warning',()=>{
 assert.match(home,/href="\/book\/"/);
 assert.match(home,/Development preview/);
 assert.match(home,/does not\s+accept or confirm real appointments/);
});

test('progressive service/date/time pickers retain native validated controls',()=>{
 const picker=fs.readFileSync(path.join(__dirname,'../website/book/premium-pickers.js'),'utf8');
 assert.match(booking,/src="\/book\/premium-pickers\.js"/);
 assert.match(booking,/\.premium-choice\[aria-pressed="true"\]/);
 assert.match(picker,/new MutationObserver\(refresh\)/);
 assert.match(picker,/control\.dispatchEvent\(new Event\("change"/);
 assert.match(picker,/date\.dispatchEvent\(new Event\("change"/);
 assert.match(picker,/booking\.classList\.contains\("hidden"\)/);
 assert.doesNotMatch(picker,/\bfetch\s*\(/);
 assert.doesNotMatch(picker,/\blocalStorage\b|\bsessionStorage\b/);
});

test('confirmation rehearsal remains local and invalidates stale reviews',()=>{
 const picker=fs.readFileSync(path.join(__dirname,'../website/book/premium-pickers.js'),'utf8');
 assert.match(picker,/Use fictional details only/);
 assert.match(picker,/input.reportValidity\(\)/);
 assert.match(picker,/completed=true;confirm.disabled=true;reviewed=null/);
 assert.match(picker,/reviewed!==JSON.stringify/);
 assert.match(picker,/No appointment was created, reserved or sent/);
 assert.match(picker,/pagehide/);
 assert.doesNotMatch(picker,/\bfetch\s*\(|\blocalStorage\b|\bsessionStorage\b|XMLHttpRequest|sendBeacon/);
});

test('refined preview includes fictional telephone and UK date formatting',()=>{
 const picker=fs.readFileSync(path.join(__dirname,'../website/book/premium-pickers.js'),'utf8');
 assert.match(picker,/previewPhone/);
 assert.match(picker,/10–15 digits/);
 assert.match(picker,/year:"numeric"/);
 assert.match(picker,/width:100%;min-height:52px/);
 assert.match(picker,/form.style.display=visible/);
});

test('receipt excludes customer details and book-again resets time',()=>{
 const picker=fs.readFileSync(path.join(__dirname,'../website/book/premium-pickers.js'),'utf8');
 assert.match(picker,/receipt.replaceChildren\(make\("h3","","Preview receipt"\),make\("p","",appointment\)/);
 assert.match(picker,/Simulation only · No payment taken/);
 assert.match(picker,/time.value="";time.dispatchEvent/);
 assert.match(picker,/receipt.hidden=true;receipt.replaceChildren/);
 assert.match(picker,/fictional name with at least two characters/);
});
