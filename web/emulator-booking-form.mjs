import {createEmulatorBookingClient} from "./emulator-booking-client.mjs";
export function bindEmulatorBookingForm({form,status,retryButton,getIdentity,origin,fetchImpl,onConfirmed=()=>{}}){
 const client=createEmulatorBookingClient({getIdentity,origin,fetchImpl});
 const submit=form.querySelector('[type="submit"]');
 if(!submit||!status||!retryButton)throw Error("Booking controls required");
 let busy=false,confirmed=false;
 status.setAttribute("role","status");
 retryButton.hidden=true;
 retryButton.type="button";
 async function perform(retry){
  if(busy||confirmed)return;
  busy=true;submit.disabled=true;retryButton.disabled=true;
  status.textContent="Confirming your appointment…";
  try{
   const receipt=retry?await client.retry():await client.submit(Object.fromEntries(new FormData(form)));
   confirmed=true;
   status.textContent="Your appointment is confirmed.";
   try{await onConfirmed(receipt);}catch{status.textContent="Your appointment is confirmed. Calendar refresh pending.";}
  }catch{
   status.textContent=client.hasPending()?"Booking confirmation unavailable. Retry the same booking.":"Unable to submit. Check your sign-in and booking details.";
  }finally{
   busy=false;submit.disabled=confirmed||client.hasPending();retryButton.disabled=false;retryButton.hidden=confirmed||!client.hasPending();
  }
 }
 const onSubmit=e=>{e.preventDefault();void perform(false);};
 const onRetry=()=>{void perform(true);};
 form.addEventListener("submit",onSubmit);
 retryButton.addEventListener("click",onRetry);
 return ()=>{form.removeEventListener("submit",onSubmit);retryButton.removeEventListener("click",onRetry);};
}
