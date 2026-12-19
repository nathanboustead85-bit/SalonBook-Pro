(function(root){
"use strict";
const OWNER="E5sYhpGqSbbUERwRm72GGP8LA0o2";
const {validateSelection}=typeof module==="object"?require("./staging-submission.js"):root.BoustioStagingSubmission;
function bindForm({document,approved,identity,submit}){
 const form=document.getElementById("booking"),status=document.getElementById("status"),button=document.getElementById("submit");
 const fields=["service","staff","date","start"].map(id=>document.getElementById(id));
 let busy=false,pending=false,confirmed=false;
 button.disabled=approved!==true;
 form.addEventListener("submit",async event=>{
  event.preventDefault();
  if(approved!==true||busy||confirmed)return;
  busy=true;button.disabled=true;
  try{
   const user=identity.currentUser;
   if(!user||user.uid!==OWNER||user.emailVerified!==true)throw Error("identity");
   const selection=fields.map(f=>f.value);
   const token=await user.getIdToken(true);
   if(identity.currentUser!==user||user.uid!==OWNER||user.emailVerified!==true)throw Error("identity changed");
   if(fields.some((field,i)=>field.value!==selection[i])){
    status.textContent="Selection changed. Review the details and submit again.";
    return;
   }
   const [serviceId,staffId,date,start]=selection;
   const details={serviceId,staffId,date,start};
   if(!pending){
    try{validateSelection(details);}
    catch{
     status.textContent="Check the appointment date, time, service and professional, then try again.";
     return;
    }
   }
   pending=true;fields.forEach(f=>f.disabled=true);
   const id=await submit(details,token);
   confirmed=true;pending=false;
   if(identity.currentUser!==user||user.uid!==OWNER||user.emailVerified!==true){status.textContent="Session changed. Sign in again to check booking status.";return;}
   status.textContent="Test booking confirmed. Reference: "+id;
  }catch{
   status.textContent=pending?"Booking not confirmed. Retry the same selection.":"Verified staging sign-in required.";
  }finally{
   busy=false;button.disabled=confirmed||approved!==true;
  }
 });
}
if(typeof module==="object")module.exports={bindForm};
else bindForm({document:root.document,approved:false,identity:{currentUser:null},submit:root.BoustioStagingSubmission.create()});
})(typeof window==="undefined"?null:window);
