"use strict";
// Progressive enhancement for the demonstration catalogue only.
// All choices flow through the original validated select/date controls.
(() => {
  const service = document.getElementById("service");
  const staff = document.getElementById("staff");
  const date = document.getElementById("date");
  const time = document.getElementById("time");
  const booking = document.getElementById("bookingContent");
  if (!service || !staff || !date || !time || !booking) return;
  const make = (tag, className, text) => {
    const el = document.createElement(tag);
    el.className = className;
    if (text !== undefined) el.textContent = text;
    return el;
  };
  const serviceHeading = make("div","premium-choice-heading","Choose a service");
  const serviceGrid = make("div","premium-choice-grid");
  serviceGrid.setAttribute("role","group");
  serviceGrid.setAttribute("aria-label","Service cards");
  service.after(serviceHeading,serviceGrid);
  const dateHeading = make("div","premium-choice-heading","Choose a day");
  const dayGrid = make("div","premium-day-grid");
  dayGrid.setAttribute("role","group");
  dayGrid.setAttribute("aria-label","Quick date selection");
  date.after(dateHeading,dayGrid);
  const timeHeading = make("div","premium-choice-heading","Choose a time");
  const timeGrid = make("div","premium-time-grid");
  timeGrid.setAttribute("role","group");
  timeGrid.setAttribute("aria-label","Illustrative time choices");
  time.after(timeHeading,timeGrid);
  const choose = (control,value) => {
    if (control.disabled || !Array.from(control.options || []).some(o => o.value === value && value)) return;
    control.value = value;
    control.dispatchEvent(new Event("change",{bubbles:true}));
  };
  function renderServices() {
    serviceGrid.replaceChildren();
    const options = Array.from(service.options).filter(o => o.value);
    serviceHeading.hidden = !options.length || booking.classList.contains("hidden");
    serviceGrid.hidden = serviceHeading.hidden;
    for (const option of options) {
      const button = make("button","premium-choice",option.textContent);
      button.type = "button";
      button.disabled = service.disabled;
      button.setAttribute("aria-pressed",String(service.value === option.value));
      button.addEventListener("click",() => choose(service,option.value));
      serviceGrid.append(button);
    }
  }
  function renderDates() {
    dayGrid.replaceChildren();
    const start = date.min;
    if (date.disabled || !/^\d{4}-\d{2}-\d{2}$/.test(start)) {
      dateHeading.hidden = true; dayGrid.hidden = true; return;
    }
    dateHeading.hidden = false; dayGrid.hidden = false;
    const [year,month,day] = start.split("-").map(Number);
    for (let i=0;i<7;i++) {
      const d = new Date(year,month-1,day+i);
      const value = [d.getFullYear(),String(d.getMonth()+1).padStart(2,"0"),String(d.getDate()).padStart(2,"0")].join("-");
      if (date.max && value > date.max) break;
      const label = d.toLocaleDateString("en-GB",{weekday:"short",day:"numeric",month:"short"});
      const button = make("button","premium-day",label);
      button.type = "button";
      button.setAttribute("aria-pressed",String(date.value === value));
      button.addEventListener("click",() => { date.value=value; date.dispatchEvent(new Event("change",{bubbles:true})); });
      dayGrid.append(button);
    }
  }
  function renderTimes() {
    timeGrid.replaceChildren();
    const options = Array.from(time.options).filter(o=>o.value);
    timeHeading.hidden = time.disabled || !options.length;
    timeGrid.hidden = timeHeading.hidden;
    for (const option of options) {
      const button = make("button","premium-time",option.textContent);
      button.type = "button";
      button.setAttribute("aria-pressed",String(time.value === option.value));
      button.addEventListener("click",()=>choose(time,option.value));
      timeGrid.append(button);
    }
  }
  // Listen after the original handlers have run (microtask), and observe asynchronous catalogue loading.
  let scheduled = false;
  const refresh = () => {
    if (scheduled) return;
    scheduled = true;
    queueMicrotask(() => {
      scheduled = false;
      if (document.body.classList.contains("real-public") || booking.classList.contains("hidden")) {
        for(const element of [serviceHeading,serviceGrid,dateHeading,dayGrid,timeHeading,timeGrid]) element.hidden=true;
        return;
      }
      renderServices();renderDates();renderTimes();
      const summary=document.getElementById("summary");
      if(summary) summary.textContent=summary.textContent.replace(/\b(\d{4})-(\d{2})-(\d{2})\b/g,(_,y,m,d)=>new Date(+y,+m-1,+d).toLocaleDateString("en-GB",{weekday:"short",day:"numeric",month:"short",year:"numeric"}));
    });
  };
  for(const control of [service,staff,date,time]) {
    control.addEventListener("change",refresh);
  }
  for(const control of [service,time]) {
    new MutationObserver(refresh).observe(control,{childList:true});
  }
  refresh();

  // Local-only rehearsal: synthetic details, no submission or persistence.
  const panel = booking.querySelector("button.disabled-action")?.closest("section");
  if (!panel) return;
  const heading = panel.querySelector("h2");
  const form = make("div","summary");
  form.style.cssText="display:grid;gap:8px;padding:16px";
  const setVisible = visible => {form.hidden=!visible;form.style.display=visible?"grid":"none";};
  form.hidden = true;
  const note = make("p","","Use fictional details only. Nothing is sent or saved.");
  const fields = [["previewName","Example customer name","text"],["previewEmail","Example email","email"],["previewPhone","Example telephone number","tel"]];
  const inputs = fields.map(([id,label,type]) => {
    const l=make("label","",label); l.htmlFor=id; l.style.margin="8px 0 0";
    const input=make("input",""); input.id=id; input.type=type; input.required=true;
    input.style.margin="0"; input.maxLength=type==="tel"?25:120; input.autocomplete="off";
    if(type==="tel"){input.inputMode="tel";input.placeholder="07700 900123";}
    if(type==="email") input.placeholder="test@example.com"; form.append(l,input); return input;
  });
  const review=make("button","premium-choice","Review preview"); review.type="button";
  const confirm=make("button","premium-choice","Simulate confirmation"); confirm.type="button"; confirm.disabled=true;
  const status=make("div","summary");
  const receipt=make("div","summary"); receipt.hidden=true;
  const again=make("button","premium-choice","Book again — preview"); again.type="button"; again.hidden=true;
  again.style.cssText="width:100%;min-height:52px";
  receipt.style.whiteSpace="pre-line"; status.setAttribute("role","status");
  review.style.cssText="width:100%;min-height:52px";
  confirm.style.cssText="width:100%;min-height:52px;background:#087f80;color:white";
  status.style.whiteSpace="pre-line";
  form.prepend(note); form.append(review,confirm,status,receipt,again); panel.append(form);
  let reviewed=null, completed=false;
  const selection=()=> {
    if (document.body.classList.contains("real-public") || booking.classList.contains("hidden") ||
        !["/book","/book/","/book/demo-boustio","/book/demo-boustio/","/book/kody-blends","/book/kody-blends/"].includes(location.pathname) ||
        [service,staff,date,time].some(c=>c.disabled||!c.value) ||
        !Array.from(time.options).some(o=>o.value===time.value)) return null;
    return [service,staff,date,time].map(c=>c.value).join("|");
  };
  const invalidate=()=>{reviewed=null;completed=false;confirm.disabled=true;status.textContent="";receipt.hidden=true;receipt.replaceChildren();again.hidden=true;};
  const sync=()=>{invalidate();setVisible(!!selection());heading.textContent=form.hidden?"Confirmation — coming soon":"Customer details and preview confirmation";};
  for(const c of [service,staff,date,time]) c.addEventListener("change",sync);
  for(const input of inputs) input.addEventListener("input",invalidate);
  review.addEventListener("click",()=>{
    invalidate();
    if(!selection()) return;
    for(const input of inputs) {
      if(!input.value.trim() || !input.reportValidity()) {status.textContent="Enter valid fictional customer details.";return;}
    }
    if(!/\p{L}/u.test(inputs[0].value) || inputs[0].value.trim().length<2){status.textContent="Enter a fictional name with at least two characters.";inputs[0].focus();return;}
    const digits=inputs[2].value.replace(/[\s()-]/g,"");
    if(!/^\+?[0-9]{10,15}$/.test(digits)){status.textContent="Enter a valid fictional telephone number (10–15 digits).";inputs[2].focus();return;}
    reviewed=JSON.stringify([selection(),...inputs.map(i=>i.value)]);
    status.textContent=document.getElementById("summary").textContent+"\nReview complete — simulation only.";
    confirm.disabled=false;
  });
  confirm.addEventListener("click",()=>{
    if(completed || !reviewed || !selection() || reviewed!==JSON.stringify([selection(),...inputs.map(i=>i.value)])) return;
    const appointment=document.getElementById("summary").textContent;
    completed=true;confirm.disabled=true;reviewed=null;
    receipt.replaceChildren(make("h3","","Preview receipt"),make("p","",appointment),make("p","","Simulation only · No payment taken"));
    receipt.hidden=false;again.hidden=false;
    status.textContent="Preview complete. No appointment was created, reserved or sent.";
    for(const input of inputs) input.value="";
  });
  again.addEventListener("click",()=>{
    if(!completed) return;
    for(const input of inputs) input.value="";
    invalidate();
    time.value="";time.dispatchEvent(new Event("change",{bubbles:true}));
    service.focus();service.scrollIntoView({block:"center"});
  });
  window.addEventListener("pagehide",()=>{for(const input of inputs) input.value="";invalidate();});
  sync();

})();
