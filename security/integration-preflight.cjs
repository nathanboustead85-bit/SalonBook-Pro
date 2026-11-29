'use strict';
// Local integration only. No network calls or cloud authorization.
function integrationPreflight(config,env){
 if(!config||config.projectId!=='demo-boustio'||config.syntheticOnly!==true||config.liveFeaturesEnabled!==false)throw Error('Unsafe integration configuration');
 for(const k of ['bookings','payments','messaging','deployment'])if(config.live?.[k]!==false)throw Error('Live feature not disabled: '+k);
 if(env?.GCLOUD_PROJECT!=='demo-boustio')throw Error('Project mismatch');
 for(const k of ['FIRESTORE_EMULATOR_HOST','FIREBASE_AUTH_EMULATOR_HOST'])if(!/^127\.0\.0\.1:[0-9]{1,5}$/.test(env[k]||'')||Number(env[k].split(':')[1])<1||Number(env[k].split(':')[1])>65535)throw Error('Invalid local endpoint: '+k);
 for(const k of ['android','businessWeb','customerWeb','backend'])if(config.components?.[k]?.projectId!==config.projectId||config.components[k].contractVersion!==1)throw Error('Component mismatch: '+k);
 return Object.freeze({projectId:config.projectId,localIntegrationReady:true,cloudExecutionAuthorized:false,liveFeaturesEnabled:false});
}
module.exports={integrationPreflight};
