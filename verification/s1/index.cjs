'use strict';
// Review package only. No permit is issued. An independently reviewed release
// must bind the private approval record and enforce caller limits externally.
const permit = null;
const {onRequest} = require('firebase-functions/v2/https');
const {admits} = require('./window.cjs');
const {createIdentityBoundCalendar} = require('./calendar-entry.cjs');
const {createIdentityBoundBooking} = require('./booking-composition.cjs');
const {createIdentityBoundVerifier} = require('./booking-verifier-entry.cjs');
const {createIdentityPolicy,audience,writer,verifier} = require('./service-identity.cjs');
const {createGoogleIdentityAdapter} = require('./google-identity-adapter.cjs');
const {createGoogleSdkDependencies} = require('./google-sdk-dependencies.cjs');

const projectId = 'boustio-staging';
const database = 'boustio-synthetic';
const clock = () => Math.floor(Date.now()/1000);
function runtime(name, authRequired, databaseRequired) {
  const {initializeApp,getApps} = require('firebase-admin/app');
  const app = getApps().find(a => a.name === name) || initializeApp({projectId},name);
  if (app.options.projectId !== projectId) throw Error('Wrong project');
  const result = {app,clock,environment:process.env};
  if (authRequired) result.auth = require('firebase-admin/auth').getAuth(app);
  if (databaseRequired) result.db = require('firebase-admin/firestore').getFirestore(app,database);
  return result;
}
function privateEndpoint(target,serviceAccount,compose) {
  return onRequest({region:'europe-west2',serviceAccount,invoker:'private',
    ingressSettings:'ALLOW_INTERNAL_ONLY',cpu:1,concurrency:1,minInstances:0,
    maxInstances:1,timeoutSeconds:15,memory:'256MiB'}, async (req,res) => {
    res.set('Cache-Control','no-store');
    const approved = admits(permit,target,Date.now());
    if (!approved || process.env.GCLOUD_PROJECT !== projectId ||
        process.env.FIRESTORE_EMULATOR_HOST || process.env.FIREBASE_AUTH_EMULATOR_HOST ||
        process.env.GOOGLE_APPLICATION_CREDENTIALS || process.env.FUNCTION_TARGET !== target) {
      return res.status(503).json({error:'Unavailable',acceptingBookings:false});
    }
    const sdk = createGoogleSdkDependencies({environment:process.env,loadSdk:()=>require('google-auth-library')});
    const adapter = createGoogleIdentityAdapter(sdk);
    const identityPolicy = createIdentityPolicy({...adapter,clock});
    return compose({approved,identityPolicy,...adapter})(req,res);
  });
}
exports.stagingCalendar = privateEndpoint('stagingCalendar',
  'boustio-staging-calendar@boustio-staging.iam.gserviceaccount.com',
  ({approved,readRuntimeIdentity}) => createIdentityBoundCalendar({
    approved,readRuntimeIdentity,loadRuntime:()=>runtime('boustio-calendar',true,true)
  }));
exports.stagingBookingVerifier = privateEndpoint('stagingBookingVerifier',verifier,
  ({approved,identityPolicy}) => createIdentityBoundVerifier({
    approved,identityPolicy,loadRuntime:()=>runtime('boustio-booking-verifier',true,false)
  }));
exports.stagingBookingWriter = privateEndpoint('stagingBookingWriter',writer,
  ({approved,identityPolicy,getServiceToken}) => createIdentityBoundBooking({
    approved,identityPolicy,getServiceToken,endpoint:audience,
    loadWriter:()=>runtime('boustio-booking-writer',false,true),fetcher:globalThis.fetch
  }));
