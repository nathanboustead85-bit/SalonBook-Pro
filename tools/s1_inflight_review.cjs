'use strict';
// One ordering a controller must guard against. No Firestore or network calls.
const assert = require('node:assert/strict');
const {plan,database,roots} = require('../verification/s1/fixture.cjs');
const {createSyntheticBooking} = require('../staging-backend/synthetic-booking.cjs');

async function examine() {
  const session='abc123abc123';
  const p=plan(session,'2027-02-01',true,
    {session,database,roots,frozen:true,complete:true,documents:[],descendants:[]});
  const rows=Object.fromEntries(p.creates.map(r=>[r.path,r.data]));
  const pending={};
  const collection=name=>({doc:id=>({path:name+'/'+id,collection:key=>collection(name+'/'+id+'/'+key)})});
  const caller=new AbortController();
  let dispatchAllowed=true;
  const db={projectId:'boustio-staging',databaseId:'boustio-synthetic',collection,
    async runTransaction(fn) {
      const result=await fn({
        get:async ref=>({exists:Object.hasOwn(rows,ref.path),data:()=>rows[ref.path]}),
        create(ref,value) {
          assert.ok(!Object.hasOwn(rows,ref.path) && !Object.hasOwn(pending,ref.path));
          pending[ref.path]=value;
        }
      });
      // The transaction has been submitted. Simulate stopping the caller
      // before the database makes the already accepted changes visible.
      dispatchAllowed=false;
      caller.abort();
      assert.equal(Object.keys(rows).length,2);
      assert.equal(Object.keys(pending).length,8);
      Object.assign(rows,pending);
      return result;
    }};
  const book=createSyntheticBooking({db,clock:()=>1,environment:{GCLOUD_PROJECT:db.projectId},
    verify:async()=>({uid:rows[roots[0]].owner,projectId:db.projectId,verified:true,
      emailVerified:true,provider:'password',revoked:false,expiresAt:100})});
  assert.ok(dispatchAllowed);
  await book({method:'POST',origin:'https://boustio-staging.web.app',
    url:'/api/synthetic-booking',body:p.booking});
  assert.ok(!dispatchAllowed && caller.signal.aborted);
  assert.deepEqual(rows,p.expected);
  console.log('Simulated one prior submission, zero new dispatches, eight changes visible after caller stop.');
}
examine().catch(error=>{console.error(error);process.exitCode=1;});
