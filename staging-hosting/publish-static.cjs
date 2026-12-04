const a=require('node:assert/strict'),fs=require('node:fs'),crypto=require('node:crypto'),zlib=require('node:zlib');
const {local}=require('./release-preflight.cjs');
const {verifyHttps}=require('./first-release.cjs');
const root=__dirname,base='https://firebasehosting.googleapis.com/v1beta1/sites/boustio-staging';
const read=p=>JSON.parse(fs.readFileSync(root+'/'+p,'utf8'));
function authorize(plan,approval){
 a.equal(plan.activation,'BLOCKED');a.equal(plan.project,'boustio-staging');a.equal(plan.site,'boustio-staging');
 a.equal(approval.scope,'static staging Hosting only');a.equal(approval.project,plan.project);a.equal(approval.site,plan.site);
 a.equal(approval.ownerApproval,true);a.equal(approval.independentReviewWaivedForStaticStagingOnly,true);a.equal(approval.productionGatesChanged,false);
 a.deepEqual(approval.candidateSha256,plan.candidate);
}
async function publish(){
 a.equal(process.env.GITHUB_EVENT_NAME,'workflow_dispatch');a.equal(process.env.GITHUB_REF,'refs/heads/boustio-release-integration');a.equal(process.env.GITHUB_REPOSITORY_ID,'1438383994');a.equal(process.env.PUBLISH_STATIC,'true');
 const token=process.env.ACCESS_TOKEN;a(token);
 async function api(url,method='GET',body,raw=false){
 const r=await fetch(url,{method,redirect:'error',signal:AbortSignal.timeout(30000),headers:{Authorization:'Bearer '+token,...(body?{'Content-Type':raw?'application/octet-stream':'application/json'}:{})},body:body?(raw?body:JSON.stringify(body)):undefined});
 if(!r.ok){let detail='';try{const e=await r.json();detail=String(e.error?.message||e.message||'').replace(/[\r\n]/g,' ').slice(0,600).split(token).join('[redacted]');}catch{}throw Error('Hosting API '+method+' '+new URL(url).pathname+' failed: '+r.status+' '+detail);}
 console.log('Hosting API '+method+' '+new URL(url).pathname+' succeeded');
 return raw?null:r.json();
 }
 const project='https://firebasehosting.googleapis.com/v1beta1/projects/boustio-staging';
 const sites=await api(project+'/sites?pageSize=100'),releases=await api(base+'/releases?pageSize=10');
 a(!sites.nextPageToken);a(!releases.nextPageToken);
 const plan=local(sites.sites.map(s=>s.name.split('/').pop()),releases.releases||[]);authorize(plan,read('STATIC-RELEASE-APPROVAL.json'));
 const cfg=read('firebase.json').hosting;
 const headers=cfg.headers.map(h=>({glob:h.source,headers:Object.fromEntries(h.headers.map(x=>[x.key,x.value]))}));
 const version=await api(base+'/versions','POST',{config:{headers}});
 a.match(version.name,/^sites\/boustio-staging\/versions\/[A-Za-z0-9_-]+$/);
 const v='https://firebasehosting.googleapis.com/v1beta1/'+version.name;
 const compressed=zlib.gzipSync(fs.readFileSync(root+'/public/index.html'));
 const hash=crypto.createHash('sha256').update(compressed).digest('hex');
 const p=await api(v+':populateFiles','POST',{files:{'/index.html':hash}});
 const required=p.uploadRequiredHashes===undefined?[]:p.uploadRequiredHashes;
 a(Array.isArray(required));a(required.every(h=>h===hash));
 console.log('Required file uploads: '+required.length);
 if(required.length){const u=new URL(p.uploadUrl);a.equal(u.protocol,'https:');a.equal(u.hostname,'upload-firebasehosting.googleapis.com');a(!u.username&&!u.password&&!u.search&&!u.hash);a.equal(u.pathname,'/upload/'+version.name+'/files');await api(u.href.replace(/\/$/,'')+'/'+hash,'POST',compressed,true);}
 await api(v+'?updateMask=status','PATCH',{status:'FINALIZED'});
 const latest=await api(base+'/releases?pageSize=10');a(!latest.nextPageToken);a.deepEqual(latest.releases||[],[]);
 const release=await api(base+'/releases?versionName='+encodeURIComponent(version.name),'POST',{type:'DEPLOY',message:'Approved static staging connectivity check'});
 console.log('Created staging release '+release.name);
 await verifyHttps();console.log('HTTPS content and security headers verified');
}
module.exports={authorize};
if(require.main===module)publish().catch(e=>{console.error(e.message);process.exitCode=1});
