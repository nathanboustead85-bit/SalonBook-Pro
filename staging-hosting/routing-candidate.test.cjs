const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const live=require('./firebase.json');
const candidate=require('./routing-candidate.json');
test('candidate adds only exact calendar route; approved static config unchanged',()=>{
 const {rewrites,...rest}=candidate.hosting;
 assert.deepEqual(rest,live.hosting);
 assert.equal(live.hosting.site,'boustio-staging');
 assert.equal(live.hosting.rewrites,undefined);
 assert.deepEqual(rewrites,[{source:'/api/business-setup',function:{functionId:'stagingCalendar',region:'europe-west2'}}]);
 assert.equal(fs.existsSync(__dirname+'/public/api/business-setup'),false);
});
test('backend remains private and disabled',()=>{
 const source=fs.readFileSync(require.resolve('../staging-backend/index.cjs'),'utf8');
 assert.match(source,/exports\.stagingCalendar=onRequest/);
 assert.match(source,/region:'europe-west2'/);
 assert.match(source,/invoker:'private'/);
 assert.match(source,/res\.status\(503\)/);
 const config=require('../docs/shared-staging-environment.json');
 assert.equal(config.approval,null);
 assert.equal(config.deployment,false);
});
