import {practiceSession} from './session.mjs'
// Temporary, per-tab business records. Never read or write a live diary.
const fields = {Customers:'customer', Employees:'employee', Services:'service'}
const text = value => String(value).replaceAll('&','&amp;').replaceAll('<','&lt;')
  .replaceAll('>','&gt;').replaceAll('"','&quot;')
const isoDay = date => [date.getFullYear(),String(date.getMonth()+1).padStart(2,'0'),String(date.getDate()).padStart(2,'0')].join('-')
const timeAt = slot => String(9+Math.floor(slot/2)).padStart(2,'0') + (slot%2 ? ':30' : ':00')

const option = (id, label, current) => `<option value="${id}" ${id===current?'selected':''}>${text(label)}</option>`
const action = (key, label, id='', cls='') => `<button type="button" class="${cls}" data-edit="${key}" data-record="${id}">${label}</button>`

export function createStudio(model, names, today, dayAt, format, pounds) {
  const records = {
    Customers:names.map(name=>({name})),
    Employees:model.staff.map(person=>({name:person.name.split(' ')[0], role:'Stylist'})),
    Services:model.services.map(service=>({...service}))
  }
  const originals = model.services.map(service=>({...service}))
  const changes = new Map()
  let serial = names.length

  const session=practiceSession(records,()=>({
    records, serial,
    days:Array.from(changes,([n,rows])=>[isoDay(dayAt(n)),rows.map(v=>({
      index:v.index,customer:v.customer,employee:v.employee,serviceId:v.serviceId,
      slot:v.slot,service:v.snapshot??v.service
    }))])
  }))
  const restored=session.restore()
  if(restored){
    Object.assign(records,restored.records)
    serial=restored.serial
    for(const [day,rows] of restored.calendar){
      changes.set((Date.parse(day)-Date.parse(isoDay(today)))/86400000,rows)
    }
  }
  const note=()=>'<p class="practice">Sample details only · '+session.label+'</p>'

  function visits(n) {
    const date = dayAt(n)
    const seed = Math.floor(Date.UTC(date.getFullYear(),date.getMonth(),date.getDate())/86400000)
    const entries = changes.get(n) ?? names.slice(0,8+seed%5).map((_,index)=>{
      const serviceId = (index+seed)%3===0 ? 1 : 0
      return {index,customer:index,employee:index%model.staff.length,serviceId,
        service:originals[serviceId],slot:[0,1,2,4,5,6,8,9,10,12,13,14][index]}
    })
    return entries.map(v=>{
      const start = new Date(date)
      start.setHours(9,v.slot*30,0,0)
      return {...v,snapshot:v.snapshot??v.service,name:text(records.Customers[v.customer].name),
        staff:text(records.Employees[v.employee].name),time:timeAt(v.slot),
        service:{...v.service,name:text((v.snapshot??v.service).name)}, done:start<=today}
    }).sort((a,b)=>a.slot-b.slot || a.employee-b.employee)
  }

  function directory(key) {
    return note()+action(key,'Add '+fields[key],'','primary')+records[key].map((item,i)=>{
      const extra = key==='Services' ? pounds(item.price)+' · '+item.duration+' min' : item.role||''
      return `<div class="row"><span><strong>${text(item.name)}</strong><small>${text(extra)}</small></span>
        ${action(key,'Edit',i)}</div>`
    }).join('')
  }

  function edit(key,id,n,refresh) {
    const details = document.querySelector('#details')
    const day = format(dayAt(n))
    const rows = visits(n)
    const appointment = key==='Appointments' || key==='Cancel'
    const current = appointment ? rows.find(v=>v.index===id) : records[key][id]
    const heading = document.querySelector('#heading')
    const select = (label,field,group) => `<label>${label}<select name="${field}" required>
      <option value="">Choose ${label.toLowerCase()}</option>${records[group].map((item,i)=>
        option(i,item.name+(group==='Services'?' · '+pounds(item.price)+' · '+item.duration+' min':''),current?.[field])).join('')}</select></label>`
    let fieldsHtml = ''
    if (key==='Cancel') {
      heading.textContent='Cancel appointment?'
      fieldsHtml=`<p>${current.name} · ${day} · ${current.time}</p>`
    } else if (appointment) {
      heading.textContent=current?'Edit appointment':'Add appointment'
      fieldsHtml=`<label>Appointment date · <span id="ukDate">${day}</span><input type="date" name="date" value="${isoDay(dayAt(n))}" min="${isoDay(dayAt(-365))}" max="${isoDay(dayAt(730))}" required></label><p>Practice hours 09:00–17:00</p>`+
        select('Customer','customer','Customers')+select('Employee','employee','Employees')+
        select('Service','serviceId','Services')+
        `<label>Start time<select name="slot" required>${Array.from({length:16},(_,i)=>option(i,timeAt(i),current?.slot)).join('')}</select></label>`
      if(current) fieldsHtml+=`<p>Keeping the service preserves its agreed price of ${pounds(current.service.price)} and duration of ${current.service.duration} minutes.</p>`
    } else {
      heading.textContent=(current?'Edit ':'Add ')+fields[key]
      fieldsHtml=`<label>Name<input name="name" required maxlength="50" value="${text(current?.name||'')}"></label>`
      if(key==='Employees') fieldsHtml+=`<label>Role<input name="role" required maxlength="40" value="${text(current?.role||'')}"></label>`
      if(key==='Services') fieldsHtml+=`<label>Price (£)<input name="price" inputmode="decimal" required value="${current?.price.toFixed(2)??''}"></label>
        <label>Duration in minutes<input type="number" name="duration" min="15" max="480" step="15" required value="${current?.duration??30}"></label>
        <p>Changes apply to new appointments.</p>`
    }
    details.innerHTML=note()+`<form autocomplete="off">${fieldsHtml}<p role="alert"></p>
      <button type="submit" class="primary">${key==='Cancel'?'Confirm cancellation':'Save changes'}</button>
      <button type="button" data-panel="${appointment?'Appointments':key}">Back</button></form>`
    const form=details.querySelector('form')
    form.querySelector('input,select,button').focus()
    form.oninput=({target})=>{
      form.querySelector('[role=alert]').textContent=''
      if(target.name==='date')form.querySelector('#ukDate').textContent=target.value?format(new Date(target.value+'T12:00:00')):''
    }
    form.onsubmit=e=>{
      e.preventDefault()
      const values=Object.fromEntries(new FormData(form))
      const fail=message=>{form.querySelector('[role=alert]').textContent=message}
      let destination=n
      if(appointment){
        const original=rows.filter(v=>v.index!==id)
        if(key!=='Cancel'){
          destination=(Date.parse(values.date)-Date.parse(isoDay(today)))/86400000
          if(!Number.isInteger(destination)||destination < -365||destination > 730)return fail('Choose a date within the preview range.')
        }
        const remaining=destination===n ? original : visits(destination).slice()
        if(key!=='Cancel'){
          const customer=Number(values.customer), employee=Number(values.employee)
          const serviceId=Number(values.serviceId), slot=Number(values.slot)
          const service=current?.serviceId===serviceId ? current.snapshot : records.Services[serviceId]
          const start=slot*30, end=start+service.duration
          if(end>480)return fail('Choose an earlier start to finish by 17:00.')
          if(remaining.some(v=>(v.employee===employee||v.customer===customer) &&
            start<v.slot*30+v.service.duration && end>v.slot*30)){
            return fail('This customer or employee already has an appointment at that time.')
          }
          remaining.push({customer,employee,serviceId,slot,service,index:current?.index??serial++})
        }
        if(destination!==n)changes.set(n,original)
        changes.set(destination,remaining)
      } else {
        const name=values.name.trim().replace(/\s+/g,' ')
        if(!name) return fail('Enter a name.')
        if(records[key].some((item,i)=>i!==id && item.name.toLowerCase()===name.toLowerCase()))
          return fail('This name is already in use.')
        const item={name}
        if(key==='Employees'){
          item.role=values.role.trim()
          if(!item.role || name==='Everyone')return fail('Use a distinct employee name and enter a role.')
        }
        if(key==='Services'){
          if(!/^\d{1,6}(\.\d{1,2})?$/.test(values.price))return fail('Use a GBP price with up to two decimal places.')
          item.price=Number(values.price)
          item.duration=Number(values.duration)
        }
        records[key][id??records[key].length]=item
      }
      session.changed()
      refresh(appointment?'Appointments':key,destination)
    }
  }
  return {session,visits,records,edit,directory,action,text}
}


