'use strict';
// Resolve only known offline suites. Each guide section owns exactly one checksum.
const {readFileSync}=require('node:fs');
const {join}=require('node:path');
const {createHash}=require('node:crypto');
const read=path=>readFileSync(join(__dirname,'..',path));
const suites=new Map([
 ['demo-boustio-g3',['firebase.phase73.json','firestore.rules','']],
 ['demo-boustio-g3-hosting',['firebase.backend-emulator.json','hosting-backend-emulator/firestore.rules','Website emulator rules']],
 ['demo-boustio-g3-candidate',['firebase.g3-candidate.json','security/candidates/phase57-9-firestore.rules','Android backup candidate']]
]);
function checkRules(project,load=read){
 if(!suites.has(project))throw Error('Unexpected emulator project');
 const [configPath,file,title]=suites.get(project);
 const config=JSON.parse(load(configPath));
 if(config.firestore?.rules!==file)throw Error('Mismatched emulator rules file');
 const emulator=config.emulators?.firestore;
 if(emulator?.host!=='127.0.0.1'||emulator.port!==8080)throw Error('Unexpected emulator endpoint');
 const guide=load('docs/BOUSTIO-FIRESTORE-OWNER-CHECKS.md').toString();
 const [intro,...sections]=guide.split(/^## /m);
 const matches=title?sections.filter(s=>s.split(/\r?\n/,1)[0]===title):[intro];
 if(matches.length!==1)throw Error('Missing or ambiguous rules evidence');
 const digests=matches[0].match(/\b[0-9a-f]{64}\b/g);
 const actual=createHash('sha256').update(load(file)).digest('hex');
 if(digests?.length!==1||digests[0]!==actual)throw Error('Review the local rules checksum for '+file);
}
module.exports={checkRules};
