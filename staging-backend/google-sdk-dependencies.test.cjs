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

test('cached SDK clients reject a changed runtime before invoking SDK methods', async () => {
  const {audience} = require('./service-identity.cjs');
  const environment = {GCLOUD_PROJECT: 'boustio-staging'};
  let calls = 0;
  class GoogleAuth {
    async getProjectId() { calls++; return 'boustio-staging'; }
    async getCredentials() { calls++; return {}; }
    async getIdTokenClient() { calls++; throw Error('Unexpected call'); }
  }
  class OAuth2Client {
    async verifyIdToken() { calls++; return {}; }
  }
  const deps = createGoogleSdkDependencies({environment, loadSdk: () => ({GoogleAuth, OAuth2Client})});
  await deps.readProject();
  await deps.oauthClient.verifyIdToken({audience});
  assert.equal(calls, 2);
  environment.FIRESTORE_EMULATOR_HOST = 'localhost:8080';
  await assert.rejects(deps.readProject(), /Wrong runtime/);
  await assert.rejects(deps.readEmail(), /Wrong runtime/);
  await assert.rejects(deps.oauthClient.verifyIdToken({audience}), /Wrong runtime/);
  await assert.rejects(deps.identityClient.fetchIdToken(audience), /Wrong runtime/);
  assert.equal(calls, 2);
});

test('disabled Google identity composition rejects requests without SDK or runtime access', async () => {
  const {createDisabledGoogleRuntime} = require('./identity-runtime.cjs');
  let calls = 0;
  const forbidden = () => { calls++; throw Error('Unexpected dependency access'); };
  const deps = createGoogleSdkDependencies({
    environment: {GCLOUD_PROJECT: 'demo-boustio'},
    loadSdk: forbidden
  });
  const runtime = createDisabledGoogleRuntime({
    ...deps, clock: forbidden, loadWriter: forbidden,
    loadVerifier: forbidden, fetcher: forbidden
  });
  for (const handler of [runtime.writer, runtime.verifier]) {
    let status, body;
    const response = {set() {}, status(value) {
      status = value;
      return {json(value) { body = value; }};
    }};
    await handler({}, response);
    assert.equal(status, 503);
    assert.equal(body.error, 'Unavailable');
  }
  assert.equal(calls, 0);
});
