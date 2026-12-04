const {createStore}=require('./staging-firestore-adapter.cjs');
const {readCalendar}=require('./staging-calendar-service.cjs');
const {rehearse}=require('./staging-http-boundary.cjs');
function createInternalCalendar({app,auth,db,clock}){
 if(app?.options?.projectId!=='boustio-staging'||auth?.app!==app||typeof clock!=='function')throw Error('Invalid staging dependencies');
 const store=createStore(db,app);
 return req=>rehearse(req,authorization=>readCalendar({method:req.method,path:req.url,projectId:'boustio-staging',origin:'https://boustio-staging.web.app'},authorization,{auth,store,clock}));
}
module.exports={createInternalCalendar};
