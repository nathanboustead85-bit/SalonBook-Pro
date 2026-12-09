const {onRequest}=require('firebase-functions/v2/https');
const {createIdentityBoundCalendar}=require('./calendar-entry.cjs');
async function readCalendarIdentity(){
 const {createGoogleSdkDependencies}=require('./google-sdk-dependencies.cjs');
 const deps=createGoogleSdkDependencies({environment:process.env,loadSdk:()=>require('google-auth-library')});
 return {projectId:await deps.readProject(),email:await deps.readEmail()};
}
const APPROVED=false;
function loadRuntime(){
 if(process.env.GCLOUD_PROJECT!=='boustio-staging'||process.env.FIRESTORE_EMULATOR_HOST||process.env.FIREBASE_AUTH_EMULATOR_HOST)throw Error('Wrong runtime');
 const {initializeApp,getApps}=require('firebase-admin/app');
 const {getAuth}=require('firebase-admin/auth');
 const {getFirestore}=require('firebase-admin/firestore');
 const app=getApps().find(a=>a.name==='boustio-calendar')||initializeApp({projectId:'boustio-staging'},'boustio-calendar');
 return {app,auth:getAuth(app),db:getFirestore(app,'boustio-synthetic'),clock:()=>Math.floor(Date.now()/1000),environment:process.env};
}
exports.stagingCalendar=onRequest({region:'europe-west2',maxInstances:1,timeoutSeconds:15,memory:'256MiB',invoker:'private',serviceAccount:'boustio-staging-calendar@boustio-staging.iam.gserviceaccount.com'},createIdentityBoundCalendar({approved:APPROVED,loadRuntime,readRuntimeIdentity:readCalendarIdentity}));

const {createDisabledSdkRuntime}=require('./identity-runtime.cjs');
function loadVerifierRuntime(){
 if(process.env.GCLOUD_PROJECT!=='boustio-staging'||process.env.FIRESTORE_EMULATOR_HOST||process.env.FIREBASE_AUTH_EMULATOR_HOST)throw Error('Wrong verifier runtime');
 const {initializeApp,getApps}=require('firebase-admin/app');
 const {getAuth}=require('firebase-admin/auth');
 const app=getApps().find(a=>a.name==='boustio-booking-verifier')||initializeApp({projectId:'boustio-staging'},'boustio-booking-verifier');
 return {auth:getAuth(app),clock:()=>Math.floor(Date.now()/1000)};
}
// Candidate loader remains unreachable while identity runtime approval is false.
function loadWriterRuntime(){
 if(process.env.GCLOUD_PROJECT!=='boustio-staging'||process.env.FIRESTORE_EMULATOR_HOST||process.env.FIREBASE_AUTH_EMULATOR_HOST)throw Error('Wrong writer runtime');
 const {initializeApp,getApps}=require('firebase-admin/app');
 const {getFirestore}=require('firebase-admin/firestore');
 const app=getApps().find(a=>a.name==='boustio-booking-writer')||initializeApp({projectId:'boustio-staging'},'boustio-booking-writer');
 return {db:getFirestore(app,'boustio-synthetic'),clock:()=>Math.floor(Date.now()/1000),environment:process.env};
}
// Transport is lazy and remains unreachable while runtime approval is false.
const fetchVerifier=(...args)=>globalThis.fetch(...args);
const identityRuntime=createDisabledSdkRuntime({clock:()=>Math.floor(Date.now()/1000),loadWriter:loadWriterRuntime,loadVerifier:loadVerifierRuntime,fetcher:fetchVerifier});
exports.stagingBookingVerifier=onRequest({region:'europe-west2',maxInstances:1,timeoutSeconds:15,memory:'256MiB',invoker:'private',serviceAccount:'boustio-staging-auth-verifier@boustio-staging.iam.gserviceaccount.com'},identityRuntime.verifier);

exports.stagingBookingWriter=onRequest({region:'europe-west2',maxInstances:1,timeoutSeconds:15,memory:'256MiB',invoker:'private',serviceAccount:'boustio-staging-booking-writer@boustio-staging.iam.gserviceaccount.com'},identityRuntime.writer);
