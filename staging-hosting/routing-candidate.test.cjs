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
 assert.match(source,/const APPROVED=false;/);
 assert.match(source,/createCalendarEntry\(\{approved:APPROVED,loadRuntime\}\)/);
 const config=require('../docs/shared-staging-environment.json');
 assert.equal(config.approval,null);
 assert.equal(config.deployment,false);
});

test('disabled calendar entry returns 503 without loading runtime',async()=>{
 const {createCalendarEntry}=require('../staging-backend/calendar-entry.cjs');
 let loaded=false,status,body;
 const headers={};
 const res={set(k,v){headers[k]=v;return this;},status(v){status=v;return this;},json(v){body=v;return this;}};
 await createCalendarEntry({approved:false,loadRuntime(){loaded=true;throw Error('Unexpected runtime');}})({},res);
 assert.equal(loaded,false);
 assert.equal(status,503);
 assert.deepEqual(body,{error:'Unavailable',acceptingBookings:false});
 assert.equal(headers['Cache-Control'],'no-store');
});
