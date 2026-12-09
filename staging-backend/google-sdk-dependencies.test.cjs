'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const {createGoogleSdkDependencies} = require('./google-sdk-dependencies.cjs');

test('constructing dependencies never loads the SDK', () => {
  let loads = 0;
  createGoogleSdkDependencies({
    environment: {},
    loadSdk() { loads++; throw new Error('Unexpected SDK load'); }
  });
  assert.equal(loads, 0);
});

for (const environment of [
  {},
  {GCLOUD_PROJECT: 'demo-boustio'},
  {GCLOUD_PROJECT: 'boustio-staging', FIRESTORE_EMULATOR_HOST: 'localhost:8080'},
  {GCLOUD_PROJECT: 'boustio-staging', FIREBASE_AUTH_EMULATOR_HOST: 'localhost:9099'}
]) {
  test('disallowed environment rejects project lookup without loading SDK: ' + JSON.stringify(environment), async () => {
    let loads = 0;
    const deps = createGoogleSdkDependencies({
      environment,
      loadSdk() { loads++; throw new Error('Unexpected SDK load'); }
    });
    await assert.rejects(deps.readProject(), /Wrong runtime/);
    await assert.rejects(deps.readEmail(), /Wrong runtime/);
    assert.equal(loads, 0);
  });
}

test('incorrect audience is rejected before SDK loading', async () => {
  let loads = 0;
  const deps = createGoogleSdkDependencies({
    environment: {GCLOUD_PROJECT: 'boustio-staging'},
    loadSdk() { loads++; throw new Error('Unexpected SDK load'); }
  });
  await assert.rejects(deps.oauthClient.verifyIdToken({audience: 'invalid'}), /Wrong audience/);
  await assert.rejects(deps.identityClient.fetchIdToken('invalid'), /Wrong audience/);
  assert.equal(loads, 0);
});
