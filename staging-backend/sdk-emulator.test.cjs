const {test}=require('node:test'),a=require('node:assert/strict'),{initializeApp,deleteApp}=require('firebase-admin/app'),{getFirestore}=require('firebase-admin/firestore'),{createHash}=require('node:crypto');
const {createStore}=require('./staging-firestore-adapter.cjs');
test('real SDK read-only synthetic calendar and foreign owner rejection',async()=>{
 a.equal(process.env.FIRESTORE_EMULATOR_HOST,'127.0.0.1:8080');
 a.equal(process.env.GCLOUD_PROJECT,'demo-boustio-sdk');
 const app=initializeApp({projectId:'demo-boustio-sdk'});
 try{
 const db=getFirestore(app,'boustio-synthetic');
 const defaultDb=getFirestore(app);
 // Production adapter must reject emulator project; exercise identical adapter logic with an explicitly isolated project constant.
 a.throws(()=>createStore(db,app));
 const fs=require('node:fs'),Module=require('node:module');
 const source=fs.readFileSync(require.resolve('./staging-firestore-adapter.cjs'),'utf8').replaceAll('boustio-staging','demo-boustio-sdk');
 const m=new Module(__filename,module);m._compile(source,__filename);
 const uid='sdk-synthetic-owner',slug='test-'+createHash('sha256').update(uid).digest('hex').slice(0,32);
 await db.collection('syntheticBusinessSetup').doc(uid).set({details:{synthetic:true}});
 const ref=db.collection('previewBusinesses').doc(slug);
 await ref.set({syntheticOwner:uid,business:{slug,acceptingBookings:false},services:[{id:'s',name:'Haircut'}],staff:[{id:'t',name:'Test staff'}]});
 await ref.collection('appointments').doc('a').set({synthetic:true,date:'2026-12-04',start:'09:00',end:'09:30',status:'confirmed',revision:1,serviceId:'s',staffId:'t'});
 const defaultBusiness=defaultDb.collection('previewBusinesses').doc(slug);
 await defaultDb.collection('syntheticBusinessSetup').doc(uid).set({details:{synthetic:true}});
 await defaultBusiness.set({syntheticOwner:uid,business:{slug,acceptingBookings:false},services:[{id:'s',name:'Default-only service'}],staff:[{id:'t',name:'Test staff'}]});
 await defaultBusiness.collection('appointments').doc('default-only').set({synthetic:true,date:'2026-12-04',start:'10:00',end:'10:30',status:'confirmed',revision:1,serviceId:'s',staffId:'t'});
 a.throws(()=>m.exports.createStore(defaultDb,app), /Wrong staging database/);
 const store=m.exports.createStore(db,app);
 const result=await store.readOwnerSnapshot(uid,slug,501);
 a.equal(result.rows.length,1);
 a.equal(result.rows[0].id,'a');
 a.equal(result.rows[0].service,'Haircut');
 await ref.update({syntheticOwner:'foreign'});
 a.equal(await store.readOwnerSnapshot(uid,slug,501),null);
 }finally{await deleteApp(app);}
});
