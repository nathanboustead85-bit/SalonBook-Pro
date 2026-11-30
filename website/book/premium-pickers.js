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
    if (date.disabled || !/^\\d{4}-\\d{2}-\\d{2}$/.test(start)) {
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
    });
  };
  for(const control of [service,staff,date,time]) {
    control.addEventListener("change",refresh);
  }
  for(const control of [service,time]) {
    new MutationObserver(refresh).observe(control,{childList:true});
  }
  refresh();
})();
