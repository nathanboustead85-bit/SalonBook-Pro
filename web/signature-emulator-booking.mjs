import {bindEmulatorBookingForm} from "./emulator-booking-form.mjs";
if(location.origin!=="http://127.0.0.1:8766")throw Error("Isolated preview required");
const signin=document.querySelector("#signin"),status=document.querySelector("#authStatus"),form=document.querySelector("#booking");
let identity=null;
signin.addEventListener("submit",async event=>{
 event.preventDefault();
 const button=signin.querySelector("button");button.disabled=true;
 try{
 const response=await fetch("/api/emulator/signin",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({email:document.querySelector("#email").value,password:document.querySelector("#password").value})});
 if(!response.ok)throw Error("Sign-in rejected");
 identity=await response.json();
 if(!identity.uid||!identity.token)throw Error("Invalid identity");
 form.elements.businessId.value=identity.uid;
 signin.hidden=true;document.querySelector("#bookingPanel").hidden=false;status.textContent="Signed in to isolated TEST account.";
 }catch{status.textContent="Test sign-in unavailable.";}finally{document.querySelector("#password").value="";button.disabled=false;}
});
bindEmulatorBookingForm({form,status:document.querySelector("#status"),retryButton:document.querySelector("#retry"),getIdentity:async()=>identity});
