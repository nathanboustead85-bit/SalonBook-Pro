const a=require('node:assert/strict'),fs=require('node:fs');
const {local}=require('./release-preflight.cjs');
const {verifyHttps}=require('./first-release.cjs');
function command(plan,approval){
 a.equal(plan.project,'boustio-staging');a.equal(plan.site,'boustio-staging');
 a.equal(plan.activation,'BLOCKED');a.equal(plan.cloudWrites,false);
 a.equal(approval.independentReview,false);a.equal(approval.ownerApproval,false);
 return {executable:'firebase',args:['deploy','--only','hosting','--project','boustio-staging','--config','firebase.json','--non-interactive'],cwd:__dirname,enabled:false};
}
function prepare(sites,releases){return command(local(sites,releases),{independentReview:false,ownerApproval:false})}
module.exports={command,prepare,verifyHttps};
if(require.main===module){
 const s=JSON.parse(fs.readFileSync(process.argv[2],'utf8')),r=JSON.parse(fs.readFileSync(process.argv[3],'utf8'));
 a(!s.nextPageToken);a(!r.nextPageToken);
 const c=prepare(s.sites.map(x=>x.name.split('/').pop()),r.releases||[]);
 console.log(JSON.stringify(c,null,2));
 console.log('Deployment command prepared but execution disabled; no cloud writes');
}
