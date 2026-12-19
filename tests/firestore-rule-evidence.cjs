'use strict';
// Read-only preflight. Keep paths fixed even if a fixture configuration changes.
const {readFileSync}=require('node:fs');
const {join}=require('node:path');
const {createHash}=require('node:crypto');
const read=path=>readFileSync(join(__dirname,'..',path));
function checkRules(project,load=read){
 const hosting=project==='demo-boustio-g3-hosting';
 if(!hosting&&project!=='demo-boustio-g3')throw Error('Unexpected emulator project');
 const file=hosting?'hosting-backend-emulator/firestore.rules':'firestore.rules';
 const config=JSON.parse(load(hosting?'firebase.backend-emulator.json':'firebase.phase73.json'));
 if(config.firestore?.rules!==file)throw Error('Mismatched emulator rules file');
 const guide=load('docs/BOUSTIO-FIRESTORE-OWNER-CHECKS.md').toString();
 const sections=guide.split(/^## Website emulator rules\r?$/m);
 if(sections.length!==2)throw Error('Missing or ambiguous rules evidence');
 const section=sections[hosting?1:0].split(/^## /m)[0];
 const digests=section.match(/\b[0-9a-f]{64}\b/g);
 const actual=createHash('sha256').update(load(file)).digest('hex');
 if(digests?.length!==1||digests[0]!==actual)throw Error('Review the local rules checksum for '+file);
}
module.exports={checkRules};
