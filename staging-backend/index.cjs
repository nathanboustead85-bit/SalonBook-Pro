const {onRequest}=require('firebase-functions/v2/https');
exports.stagingCalendar=onRequest({region:'europe-west2',maxInstances:1,timeoutSeconds:15,memory:'256MiB',invoker:'private',serviceAccount:'boustio-staging-calendar@boustio-staging.iam.gserviceaccount.com'},(req,res)=>{res.set('Cache-Control','no-store');res.status(503).json({error:'Unavailable',acceptingBookings:false});});
