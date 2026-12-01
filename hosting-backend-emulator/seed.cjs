const assert=require('node:assert/strict');
const {initializeApp}=require('firebase-admin/app');
const {getFirestore}=require('firebase-admin/firestore');
if(process.env.FIRESTORE_EMULATOR_HOST!=='127.0.0.1:8080')throw Error('Emulator required');
initializeApp({projectId:'demo-boustio-backend'});
const db=getFirestore();
(async()=>{
 const monday=new Date();monday.setUTCDate(monday.getUTCDate()+7+(8-monday.getUTCDay())%7);
 const date=monday.toISOString().slice(0,10);
 const demo=require('../website/data/demo-business.json'),kody=require('../website/data/kody-blends.json');
 const root=db.collection('previewBusinesses');
 await root.doc('demo-boustio').set(demo);
 await root.doc('kody-blends').set(kody);
 await root.doc('kody-blends').collection('appointments').doc('synthetic-conflict').set({date,staffId:'kb-staff-001',start:'10:00',end:'11:00',status:'confirmed'});
 await root.doc('demo-boustio').collection('appointments').doc('other-business').set({date,staffId:'kb-staff-001',start:'09:00',end:'10:00',status:'confirmed'});
 await root.doc('kody-blends').collection('appointments').doc('cancelled').set({date,staffId:'kb-staff-001',start:'13:00',end:'14:00',status:'cancelled'});
 assert.equal((await root.doc('kody-blends').get()).exists,true);
 await db.terminate();
})().catch(e=>{console.error(e);process.exitCode=1;});
