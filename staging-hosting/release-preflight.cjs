const a=require('node:assert/strict'),fs=require('node:fs'),crypto=require('node:crypto');
const root=__dirname;
const expected={'firebase.json':'ac0860337da7c4626776c3c7ea68a89a49b041d7631be7854cd2c5c4684e6cf0','public/index.html':'51d976ecda67a4c370a93316cfea45fdea105b4bd63167ea75b4c95b207725ea'};
function prepare({sites,releases,identity,gates,config,hashes}){
 a.deepEqual(sites,['boustio-staging']);a.deepEqual(releases,[]);
 a.equal(identity.project,'boustio-staging');a.equal(identity.site,'boustio-staging');a.equal(identity.status,'UNAPPROVED');a.equal(identity.deploymentEnabled,false);
 a.equal(config.approval,null);a.equal(config.projectId,null);
 for(const k of ['liveBookings','payments','messaging','deployment','devMigration'])a.equal(config[k],false);
 a.equal(Object.keys(gates.gates).length,7);a(Object.values(gates.gates).every(x=>x.status==='OPEN'));
 a.deepEqual(hashes,expected);
 return {project:'boustio-staging',site:'boustio-staging',candidate:expected,releaseType:'DEPLOY',recoveryType:'SITE_DISABLE',verification:'HTTPS exact content and security headers',activation:'BLOCKED',cloudWrites:false};
}
function local(sites,releases){
 const read=p=>JSON.parse(fs.readFileSync(root+'/'+p,'utf8'));
 const hashes=Object.fromEntries(Object.keys(expected).map(p=>[p,crypto.createHash('sha256').update(fs.readFileSync(root+'/'+p)).digest('hex')]));
 return prepare({sites,releases,identity:read('deployment-identity-plan.json'),gates:read('../security/phase51-consolidated-gates.json'),config:read('../docs/shared-staging-environment.json'),hashes});
}
module.exports={prepare,local};
if(require.main===module){const s=JSON.parse(fs.readFileSync(process.argv[2],'utf8')),r=JSON.parse(fs.readFileSync(process.argv[3],'utf8'));a(!s.nextPageToken);a(!r.nextPageToken);console.log(JSON.stringify(local(s.sites.map(x=>x.name.split('/').pop()),r.releases||[]),null,2));}
