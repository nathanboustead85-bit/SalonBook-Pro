const {test}=require('node:test'),a=require('node:assert/strict'),{local}=require('./release-preflight.cjs');
test('verified first release candidate remains blocked',()=>{const p=local(['boustio-staging'],[]);a.equal(p.activation,'BLOCKED');a.equal(p.cloudWrites,false)});
test('reject additional or foreign site',()=>{a.throws(()=>local(['boustio-staging','other'],[]));a.throws(()=>local(['production'],[]))});
test('reject changed release baseline',()=>a.throws(()=>local(['boustio-staging'],[{name:'unexpected'}])));
