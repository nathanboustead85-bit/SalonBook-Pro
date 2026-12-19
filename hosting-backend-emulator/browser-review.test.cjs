'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const {render}=require('./browser-review.cjs');
const sha='a'.repeat(40);
const engines=['chromium','firefox','webkit'];
const results={race:engines,history:engines,revocation:engines,directory:engines};

test('browser review reports only fixed labels and the reviewed revision',()=>{
 const report=render({sha,results,detail:'private diagnostic'},sha);
 assert.equal(report.split('| Pass | Pass | Pass |').length-1,4);
 assert.ok(report.includes('/blob/'+sha+'/docs/'));
 assert.match(report,/seven launch gates remain OPEN/);
 assert.doesNotMatch(report,/private diagnostic/);
});

test('browser review rejects stale revisions and incomplete or duplicate browser observations',()=>{
 for(const revision of [undefined,'main','b'.repeat(40)]){
  assert.throws(()=>render({sha:revision,results},sha),/revision/);
 }
 for(const key of Object.keys(results)){
  for(const group of [undefined,engines.slice(1),[...engines,'webkit'],['chromium','chromium','webkit'],
    ['chromium','firefox','other']]){
   assert.throws(()=>render({sha,results:{...results,[key]:group}},sha),/Incomplete browser evidence/);
  }
 }
});
