'use strict';
// Exercise the installed SDK with an explicitly injected Compute client.
// No credential discovery, real token, metadata request or live IAM inference.
const assert = require('node:assert/strict');
const {createRequire} = require('node:module');
const path = require('node:path');
const local = createRequire(path.resolve(process.argv[2], 'package.json'));
const sdk = createRequire(local.resolve('google-auth-library'));
const metadata = sdk.resolve('gcp-metadata');
const target = 'https://fixture.example.invalid';
const calls = [];
require.cache[metadata] = {loaded:true, exports:{
  async instance(options) {
    calls.push(options.property);
    return 'fixture-only';
  }
}};
const {GoogleAuth, Compute} = local('google-auth-library');
async function verify() {
  const client = new Compute();
  const auth = new GoogleAuth({authClient:client});
  const provider = (await auth.getIdTokenClient(target)).idTokenProvider;
  assert.equal(provider,client);
  assert.equal(await provider.fetchIdToken(target),'fixture-only');
  assert.deepEqual(calls,['service-accounts/default/identity?format=full&audience='+target]);
  console.log('Injected Compute provider used the audience-bound metadata stub');
}
verify().catch(error=>{console.error(error);process.exitCode=1;});
