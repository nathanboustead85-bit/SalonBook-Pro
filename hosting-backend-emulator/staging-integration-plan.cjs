// Planning contract only: no Firebase initialization, credentials, or deployment.
const projectId='boustio-staging';
const candidateOrigin='https://boustio-staging.web.app';
const routes=Object.freeze(['/api/public-business','/api/catalogue','/api/availability','/api/customer-history','/api/business-calendar','/api/business-customers','/api/synthetic-booking','/api/synthetic-manage','/api/business-booking','/api/business-manage']);
function plan(){
 return {projectId,candidateOrigin,approvedOrigin:null,hosting:{public:'website',apiPrefix:'/api/',bookingPrefix:'/book/',provisioned:false},backend:{routes:[...routes],runtime:'nodejs22',region:null,enabled:false,syntheticOnly:true,requireVerifiedSession:true,requireBusinessScope:true,denyDirectClientDatabaseAccess:true},billingUpgrade:false,deployment:false,networkActivation:false,liveBookings:false,payments:false,messaging:false,devMigration:false,launchGates:'ALL_SEVEN_OPEN'};
}
module.exports={plan};
