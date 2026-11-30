'use strict';
const fs = require('node:fs');
const assert = require('node:assert/strict');
const read = p => fs.readFileSync(p,'utf8');
const cfg = JSON.parse(read('firebase.preview.json'));
assert.equal(cfg.hosting.public,'website');
assert.equal(Object.hasOwn(cfg,'functions'),false,'Preview must not deploy Functions');
assert.equal(Object.hasOwn(cfg,'firestore'),false,'Preview must not deploy database rules');
assert.equal(Object.hasOwn(cfg,'storage'),false,'Preview must not deploy Storage');
assert.ok(!JSON.stringify(cfg).includes('salonbook-pro-ad5ff'),'No production project references');
assert.ok(!JSON.stringify(cfg).includes('getPublicBusinessProfile'),'No live API rewrite');
assert.deepEqual(cfg.hosting.rewrites,[{source:'/book/**',destination:'/book/index.html'}]);
const book=read('website/book/index.html');
const chat=read('website/book/customer-chat.js');
assert.ok(book.includes('Booking unavailable — preview only'),'Booking disabled in preview');
assert.ok(book.includes('Never submit or persist a selection as a booking.'),'No booking persistence');
assert.match(chat,/const CHAT_ENABLED\s*=\s*false\s*;/,'Chat disabled');
for (const [slug,path] of [['demo-boustio','website/data/demo-business.json'],['kody-blends','website/data/kody-blends.json']]){
 const data=JSON.parse(read(path));
 assert.equal(data.business.slug,slug);
 assert.equal(data.business.published,true);
 assert.equal(data.schemaVersion,1);
 assert.ok(Array.isArray(data.services));
 assert.ok(Array.isArray(data.staff));
}
assert.ok(read('website/index.html').includes('<title>Boustio'));
console.log('PASS: Static preview source and fail-closed controls verified. No hosting deployment performed.');
