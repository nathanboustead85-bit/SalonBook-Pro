'use strict';
const {createHash}=require('node:crypto');
const {startTrial}=require('../commercial/subscription-lifecycle.cjs');
const {entitlement}=require('../commercial/subscription-entitlements.cjs');

const slugFor=uid=>'test-'+createHash('sha256').update(uid).digest('hex').slice(0,32);
const validSlug=slug=>typeof slug==='string' && /^test-[a-f0-9]{32}$/.test(slug);
const exact=(object,keys)=>object && typeof object==='object' && !Array.isArray(object) &&
  Object.keys(object).length===keys.length && keys.every(key=>Object.hasOwn(object,key));
const clean=(v,max)=>typeof v==='string' && v.length<=max && !/[\u0000-\u001f]/.test(v);
const units=n=>Number.isSafeInteger(n) && n>=0 && n<=9999;
function refs(business){
  const privateData=business.collection('privatePreview');
  return {subscription:privateData.doc('subscription'),shop:privateData.doc('shop')};
}

// Called only during authenticated setup. Replays cannot reset a trial or overwrite a shop.
async function provision(tx,business,uid,firstSetup){
  if(business.id!==slugFor(uid))throw Error('Invalid scope');
  const {subscription,shop}=refs(business);
  const [record,existing]=await Promise.all([tx.get(subscription),tx.get(shop)]);
  const now=Date.now();
  if(existing.exists)return;
  if(!record.exists && !firstSetup)return;
  const plan=record.exists?record.data():startTrial(null,business.id,now);
  if(!entitlement(plan,business.id,now).commercialAccess)return;
  if(!record.exists)tx.create(subscription,plan);
  tx.create(shop,{synthetic:true,business:business.id,owner:uid,listed:false,revision:0,products:[]});
}

function product(p){
  return exact(p,['id','name','description','price','stock','visible']) &&
    typeof p.id==='string' && /^[a-z0-9-]{1,40}$/.test(p.id) && clean(p.name,70) && p.name.trim().length>0 &&
    clean(p.description,250) && Number.isSafeInteger(p.price) && p.price>0 && p.price<=99999999 &&
    units(p.stock) && typeof p.visible==='boolean';
}
const denied={status:403}, absent={status:404}, invalid={status:400};
async function access(db,body,actor){
  if(process.env.FUNCTIONS_EMULATOR!=='true'||process.env.GCLOUD_PROJECT!=='demo-boustio-backend'||
     process.env.FIRESTORE_EMULATOR_HOST!=='127.0.0.1:8080')throw Error('Emulator required');
  if(!validSlug(body?.slug))return invalid;
  const {slug,action}=body;
  if(!actor && action!=='public')return denied;
  if(actor && (actor.firebase?.sign_in_provider!=='password' ||
    (actor.previewBusiness ? actor.previewBusiness!==slug : slugFor(actor.uid)!==slug)))return denied;
  const business=db.collection('previewBusinesses').doc(slug);
  const {subscription,shop}=refs(business);
  return db.runTransaction(async tx=>{
    const [businessDoc,planDoc,shopDoc]=await Promise.all([tx.get(business),tx.get(subscription),tx.get(shop)]);
    const profile=businessDoc.data(),plan=planDoc.data(),state=shopDoc.data();
    const unavailable=actor?denied:absent;
    if(!profile?.syntheticOwner || slugFor(profile.syntheticOwner)!==slug ||
       profile.business?.slug!==slug || profile.business.acceptingBookings!==false ||
       state?.synthetic!==true || state.business!==slug || state.owner!==profile.syntheticOwner ||
       plan?.businessId!==slug || !Number.isSafeInteger(plan.startedAt) || plan.startedAt>Date.now() ||
       !entitlement(plan,slug,Date.now()).commercialAccess)return unavailable;
    if(!Array.isArray(state.products)||!state.products.every(product)||
       !Number.isSafeInteger(state.revision)||typeof state.listed!=='boolean')return unavailable;
    const summary={synthetic:true,acceptingOrders:false,slug,name:profile.business.name};
    if(!actor){
      if(!state.listed||profile.business.published!==true)return absent;
      return {status:200,body:{...summary,products:state.products.filter(p=>p.visible).map(p=>({
        id:p.id,name:p.name,description:p.description,price:p.price,inStock:p.stock>0
      }))}};
    }
    const owner=actor.uid===state.owner && !actor.previewBusiness;
    let edit=owner;
    if(!owner){
      if(actor.previewBusiness!==slug||!/^[a-zA-Z0-9-]{1,128}$/.test(actor.uid))return denied;
      const member=(await tx.get(business.collection('memberships').doc(actor.uid))).data();
      if(member?.synthetic!==true||member.uid!==actor.uid||member.business!==slug||
         member.active!==true||member.role!=='EMPLOYEE'||!Array.isArray(member.grants)||
         !member.grants.includes('SHOP_READ'))return denied;
      edit=member.grants.includes('SHOP_PRODUCTS');
    }
    if(action==='read'){
      if(!exact(body,['slug','action']))return invalid;
    }else{
      if(action==='visibility'){
        if(!owner)return denied;
        if(!exact(body,['slug','action','revision','listed'])||typeof body.listed!=='boolean')return invalid;
      }else if(action==='product'){
        if(!edit)return denied;
        if(!exact(body,['slug','action','revision','product'])||!product(body.product))return invalid;
      }else return invalid;
      if(body.revision!==state.revision)return {status:409};
      if(action==='visibility')state.listed=body.listed;
      else{
        const i=state.products.findIndex(p=>p.id===body.product.id);
        if(i===-1 && state.products.length>=200)return {status:409};
        state.products[i===-1?state.products.length:i]=body.product;
      }
      state.revision++;
      tx.update(shop,{listed:state.listed,products:state.products,revision:state.revision});
    }
    return {status:200,body:{...summary,owner,edit,revision:state.revision,listed:state.listed,products:state.products}};
  });
}
module.exports={provision,access};
