import {shopPanel,pendingOrders} from './shop.mjs'
import {financialPanel,revenue} from './financials.mjs'
import {createStudio} from './studio.mjs'
import {dashboardModel} from '../business/dashboard/dashboard.mjs'

const model = dashboardModel()
const $ = selector => document.querySelector(selector)
const paths = {
 Dashboard:'M3 10 12 3 21 10V21H15V14H9V21H3Z',
 Appointments:'M3 6Q3 4 5 4H19Q21 4 21 6V19Q21 21 19 21H5Q3 21 3 19ZM7 2V7M17 2V7M3 10H21M7 14H10M14 14H17M7 17H10',
 Customers:'M15 21V19Q15 15 8 15T1 19V21M12 8A4 4 0 1 1 4 8A4 4 0 1 1 12 8M16 5Q22 8 16 12M18 15Q23 16 22 21',
 Employees:'M16 7A4 4 0 1 1 8 7A4 4 0 1 1 16 7M4 21V19Q4 14 12 14T20 19V21Z',
 Services:'M9 6A3 3 0 1 1 3 6A3 3 0 1 1 9 6M9 18A3 3 0 1 1 3 18A3 3 0 1 1 9 18M8 8 21 20M8 16 21 4',
 Financials:'M17 6Q16 3 12 3Q7 3 8 9L9 15Q9 19 5 20H19M5 12H15',
 Reports:'M3 21V14H7V21ZM10 21V9H14V21ZM17 21V3H21V21Z',
 Loyalty:'M12 2 15 9 22 10 17 15 18 22 12 18 6 22 7 15 2 10 9 9Z',
 Marketing:'M3 10V15H8L20 20V4L8 10ZM8 10V15L10 21H6L5 15',
 Shop:'M2 3H5L8 16H19L22 7H6M10 20A1 1 0 1 1 8 20A1 1 0 1 1 10 20M20 20A1 1 0 1 1 18 20A1 1 0 1 1 20 20',
 Inventory:'M3 7 12 2 21 7V17L12 22 3 17ZM3 7 12 12 21 7M12 12V22M7 5 16 10',
 Import:'M6 18Q-1 15 5 9Q9 -2 18 8Q26 11 20 18H18M12 22V10M8 14 12 10 16 14',
 Settings:'M12 2 21 7V17L12 22 3 17V7ZM16 12A4 4 0 1 1 8 12A4 4 0 1 1 16 12',
 Search:'M17 10A7 7 0 1 1 3 10A7 7 0 1 1 17 10M15 15 21 21',
 Bell:'M4 18H20L18 14V10Q18 4 12 4T6 10V14ZM10 21H14M12 2V4',
 Menu:'M3 5H21M3 12H21M3 19H21',
 Help:'M22 12A10 10 0 1 1 2 12A10 10 0 1 1 22 12M9 9C9 4 18 6 14 11L12 13V14M12 17V17.5',
 Activity:'M2 12H7L10 4 14 20 17 12H22'
}
const icon = name => `<svg aria-hidden="true" viewBox="0 0 24 24"><path d="${paths[name] || paths.Menu}"/></svg>`
const tools = {Dashboard:'Dashboard',Appointments:'Appointments',Customers:'Customers',Employees:'Employees',Services:'Services & pricing',Financials:'Financials',Reports:'Reports & analytics',Loyalty:'Loyalty & rewards',Marketing:'Marketing',Inventory:'Inventory',Shop:'Boustio Shop',Import:'Smart Import',Settings:'Settings'}
const link = (name,label=tools[name]) => name === 'Dashboard'
 ? `<a href="#main" aria-current="page">${icon(name)}${label}</a>`
 : `<button data-panel="${name}">${icon(name)}${label}</button>`
const menu = Object.keys(tools).map(k=>link(k)).join('')
$('#rail').innerHTML = menu
$('#tabs').innerHTML = link('Dashboard')+link('Appointments')+link('Customers')+link('Financials','Sales')+link('Menu','More')
document.querySelectorAll('[data-icon]').forEach(el=>el.insertAdjacentHTML('afterbegin',icon(el.dataset.icon)))
$('#shortcuts').innerHTML = Object.entries({Customers:'Visit history',Financials:'Sales summary',Employees:'Staff schedule',Loyalty:'Reward options',Marketing:'Campaigns',Shop:'Collection orders',Reports:'Business trends'})
 .map(([name,caption])=>`<button data-panel="${name}">${icon(name)}<strong>${name}</strong>${caption}</button>`).join('')

const pounds = n => n.toLocaleString('en-GB',{style:'currency',currency:'GBP'})
const format = (day,options={weekday:'short',day:'numeric',month:'short',year:'numeric'})=>day.toLocaleDateString('en-GB',options)
const today = new Date()
const dayAt = n=>new Date(today.getFullYear(),today.getMonth(),today.getDate()+n,12)
let offset = 0
let view = 'Day'
let duration = 7
let selected = 'Everyone'
let team = []
const names = ['Maya Jones','Rory Clark','Tara Patel','Alex Green','Noah Lee','Ella Hill','Isla West','Ben Shaw','Zoe King','Kit Reed','Lily Scott','Leo Park']
const initials = name => name.split(' ').slice(0,2).map(x=>x[0]).join('')
const studio = createStudio(model,names,today,dayAt,format,pounds)
const {visits,records,action,directory,text} = studio
const sales = revenue
const add = '<a class="primary" href="/book/">+ Add</a>'
const row = (a,b)=>`<div class="row"><span>${a}</span><strong>${b}</strong></div>`
const card = (cls,name,title,body,action='')=>`<section class="card ${cls}"><div class="title"><h2>${icon(name)}${title}</h2>${action}</div>${body}</section>`
const visit = v=>`<button class="visit" data-visit="${v.index}"><time>${v.time}</time><span class="avatar">${initials(v.name)}</span><span><strong>${v.name}</strong><small>${v.service.name} · ${v.service.duration} min</small></span><span class="badge ${v.done?'':'next'}">${v.done?'Served':'Upcoming'}</span></button>`
const info = (id,title)=>`<button data-panel="${id}">${title} ›</button>`
function calendar(rows) {
 const controls = ['Day','Week','Staff'].map(k=>`<button data-view="${k}" aria-pressed="${view===k}">${k}</button>`).join('')+add
 let grid = ''
 if(view==='Week') {
   for(let i=0;i<7;i++) grid+=`<button class="row" data-shift="${i}">${format(dayAt(offset+i))}<b>${visits(offset+i).length} visits ›</b></button>`
 } else {
   const people = selected!=='Everyone' && view==='Staff' ? [selected] : team
   if(people.length>2)grid+='<p>Use Staff to focus on one employee.</p>'
   if(view==='Staff') grid+='<label>Staff member <select id="staff">'+['Everyone',...team].map(p=>`<option ${p===selected?'selected':''}>${p}</option>`).join('')+'</select></label>'
   for(let column=0;column<people.length;column+=2){
   grid+='<div class="schedule"><div>'+Array.from({length:16},(_,i)=>`<small>${String(9+Math.floor(i/2)).padStart(2,'0')}:${i%2?'30':'00'}</small>`).join('')+'</div>'
   for(const person of people.slice(column,column+2)) {
     grid+=`<div><strong title="${person}">${person}</strong>`
     for(let i=0;i<16;i++) {
       const v = rows.find(r=>r.staff===person && r.slot<=i && i<r.slot+r.service.duration/30)
       grid+=v?`<button class="event c${v.index%4}" data-visit="${v.index}" title="${v.name} · ${v.service.name} · ${v.time}"><b>${v.name}</b><span>${v.slot===i?v.service.name:"Continued"}</span></button>`:'<span></span>'
     }
     grid+='</div>'
   }
   grid+='</div>'
   }
 }
 return card('calendar','Appointments','Appointment calendar',grid+action('Appointments','Add practice appointment','','primary'),`<div class="controls">${controls}</div>`)
}
function chart(){
 const data = Array.from({length:duration},(_,i)=>{
   const day = offset+i-duration+1, rows=visits(day)
   return {date:format(dayAt(day),{day:'numeric',month:'short'}),amount:sales(rows),count:rows.length}
 })
 const step=350/duration
 const max=Math.max(1,...data.map(d=>d.amount))
 const bars=data.map((d,i)=>{
   const height=100*d.amount/max
   return `<g><title>${d.date} · ${pounds(d.amount)} · ${d.count} bookings</title><rect x="${i*step+4}" y="${110-height}" width="${step-8}" height="${height}" rx="3" fill="url(#mint)"/><text x="${i*step+step/2}" y="126">${duration===7?d.date:d.date.split(' ')[0]}</text></g>`
 }).join('')
 const coords=data.map((d,i)=>[step*(i+.5),110-d.count*7])
 return card('chart','Reports','Revenue & bookings',`<svg class="plot" role="img" aria-label="Revenue and bookings by day" viewBox="0 0 350 132"><defs><linearGradient id="mint" x2="0" y2="1"><stop stop-color="#12b29e"/><stop offset="1" stop-color="#98ead6"/></linearGradient></defs><path d="M0 10H350M0 35H350M0 60H350M0 85H350M0 110H350" stroke="#e3eeec"/>${bars}<polyline points="${coords.join(' ')}" stroke="#005453" stroke-width="2" fill="none"/>${coords.map(([x,y])=>`<circle cx="${x}" cy="${y}" r="3" fill="#005453"/>`).join('')}</svg>
 <div class="legend">▮ Revenue · ◆ Bookings ${info('Reports','Data')}</div>`,
 `<select aria-label="Report period" id="period"><option value="7">7 days</option><option value="14" ${duration===14?'selected':''}>14 days</option></select>`)
}
function draw() {
 $('.intro p').textContent='Sample data only · '+(studio.session.warning||studio.session.label)
 team=records.Employees.map(person=>text(person.name))
 if(!team.includes(selected))selected='Everyone'
 const rows=visits(offset), paid=rows.filter(v=>v.done), total=sales(rows)
 const average=paid.length?pounds(total/paid.length):'—'
 const label=offset===0?'Today’s':'Daily'
 $('#date').textContent=format(dayAt(offset))
 $('#hello').textContent=offset===0?`Good ${today.getHours()<12?'morning':today.getHours()<18?'afternoon':'evening'}, ${records.Employees[0].name}`:'Business overview'
 const metrics=[['Appointments',label+' appointments',rows.length,'View calendar'],['Financials',label+' revenue',pounds(total),paid.length+' served'],['Customers','Customers',new Set(rows.map(v=>v.name)).size,'On the diary'],['Reports','Average spend',average,'Per served visit'],['Shop','Shop orders',pendingOrders(),'Open · Practice']]
 $('#metrics').innerHTML=metrics.map(([key,title,value,note])=>`<button data-panel="${key}">${icon(key)}<span>${title}<strong>${value}</strong><small>${note}</small></span></button>`).join('')
 const status=row('Served',paid.length+' / '+rows.length)+`<progress aria-label="Appointments served" value="${paid.length}" max="${rows.length}"></progress>`+row('Upcoming',rows.length-paid.length)+row('Revenue',pounds(total))+row('Average spend',average)
 const treatments = [...new Set(rows.map(v=>v.service.name))]
 const mix=treatments.map(name=>row(name,rows.filter(v=>v.service.name===name).length)).join('')
 const share=rows.length?Math.round(rows.filter(v=>v.service.name===treatments[0]).length/rows.length*100):0
 const split=`<div class="split"><svg viewBox="0 0 112 112" aria-hidden="true"><circle cx="56" cy="56" r="46" stroke="#87dacc"/><circle cx="56" cy="56" r="46" stroke="#007b72" stroke-dasharray="${share} 100" pathLength="100" transform="rotate(-90 56 56)"/><text x="56" y="55">${rows.length}</text><text x="56" y="72">visits</text></svg><div>${mix}</div></div>`
 const staff=team.map(p=>row(p,rows.filter(v=>v.staff===p).length+' visits')).join('')
 const recent=(paid.length ? paid.slice(-3).reverse() : rows.slice(0,3))
 const feature=rows.find(v=>!v.done)||rows[0]
 $('#panels').innerHTML=calendar(rows)
   +card('list','Appointments',label+' appointments',rows.slice(Math.max(0,Math.min(paid.length-1,rows.length-4))).slice(0,4).map(visit).join(''),info('Appointments','View all'))
   +`<a href="/book/" class="primary mobile create">${icon('Appointments')} New appointment</a>`
   +card('overview','Activity',label+' overview',status)
   +card('recent','Appointments',paid.length?'Recent activity':'Coming up',recent.map(visit).join(''),info('Activity','All'))
   +chart()
   +card('performance','Reports','Business performance',split+row('Booked value',pounds(rows.reduce((n,v)=>n+v.service.price,0))))
   +card('insights','Customers','Customer spotlight',feature?`<button class="spot" data-visit="${feature.index}"><span class="avatar">${initials(feature.name)}</span>${feature.name} · ${feature.time} ›</button>`+row('Customers',rows.length):'<p>No appointments for this date.</p>')
   +card('attendance','Employees','Staff schedule',staff+`<p>Attendance · Isolated app only</p>`,info('Employees','Team'))
   +card('campaigns','Marketing','Campaigns','<p>Campaign tools are in the isolated app. No messages are sent.</p>')
   +card('stock','Inventory','Stock alerts','<p>Review available units and storefront listings.</p>'+info('Inventory','Inventory'))
   +card('rewards','Loyalty','Loyalty rewards','<p>Points and rewards stay in the isolated app.</p>'+info('Loyalty','Details'))
   +card('store','Shop','Boustio Shop','<p>Products, stock and practice orders</p>'+info('Shop','Shop details'))
   +card('upcoming','Appointments','Next seven days',Array.from({length:3},(_,i)=>{
     const n=offset+i+1
     return row(format(dayAt(n),{weekday:'short',day:'numeric',month:'short'}),visits(n).length+' visits')
   }).join('')+row('Seven-day total',Array.from({length:7},(_,i)=>visits(offset+i+1).length).reduce((a,b)=>a+b,0)))
   +card('actions','Menu','Quick actions','<div class="controls">'+link('Customers')+link('Services')+link('Shop')+'</div><a class="primary" href="/book/">+ New appointment</a>')
}
const modal=$('dialog')
function openPanel(key, index) {
 const rows=visits(offset)
 const v=rows.find(item=>item.index===index)
 const sections={
  Menu:link('Search','Search')+menu, Search:'<label>Search this preview<input type="text" inputmode="search" id="query" autocomplete="off"></label><div id="results" aria-live="polite"></div>',
  Help:'<p>Explore sample visits, staff and sales. Choose a date with the arrows or select the date to return to today. New appointment opens the customer booking preview.</p>',
  Account:row('Business',model.business)+row('Bookings',model.bookingStatus)+row('Registration',model.registrationStatus),
  Premium:'<p>Planned Premium price · £24.99 per month with commission-free direct bookings. Subscriptions are unavailable in this preview.</p>',
  Settings:studio.session.settings()+row('Publishing',model.publishingStatus)+row('Online bookings',model.bookingStatus)+info('Account','Account details'),
  Appointments:'<p class="practice">'+format(dayAt(offset))+' · '+studio.session.label+'</p>'+action('Appointments','Add appointment','','primary')+rows.map(visit).join('')+'<a class="primary" href="/book/">New appointment</a>',
  Activity:rows.filter(r=>r.done).reverse().map(visit).join('')||'<p>No completed appointments on this date.</p>',
  Customers:'<h3>Visits on '+format(dayAt(offset))+'</h3>'+rows.slice().sort((a,b)=>a.name.localeCompare(b.name)).map(visit).join('')+'<h3>Customer directory</h3>'+directory('Customers'),
  Services:directory('Services'),
  Employees:directory('Employees')+team.map(p=>row(p,rows.filter(r=>r.staff===p).length+' visits')).join(''),


  Visit:v?row('Date',format(dayAt(offset)))+row('Customer',v.name)+row('Appointment',v.time+' · '+v.service.name)+row('Staff',v.staff)+row('Price',pounds(v.service.price))+action('Appointments','Edit appointment',v.index,'primary')+action('Cancel','Cancel appointment',v.index):''
 }
 $('#heading').textContent=tools[key]||({Visit:'Appointment details',Activity:'Recent activity'}[key]||key)
 $('#details').innerHTML=sections[key]??'<p>This feature is available in the isolated Boustio app only. No live actions are available here.</p>'
 modal.scrollTop=0
 if(key==='Financials'||key==='Reports'){
   financialPanel({studio,offset,dayAt,format,pounds,row,period:duration,analytics:key==='Reports'})
 }
 if(key==='Shop'||key==='Inventory')shopPanel($('#details'),key,draw)
 if(studio.session.warning){
   const warning=document.createElement('p')
   warning.setAttribute('role','alert')
   warning.textContent=studio.session.warning
   $('#details').prepend(warning)
 }
 if(!modal.open) modal.showModal()
 $('#close').focus()
 if(key==='Search'){
  const input=$('#query')
  input.oninput=()=>{
    const q=input.value.trim().toLowerCase()
    const matches=s=>s.toLowerCase().includes(q)
    $('#results').innerHTML=Object.keys(tools).filter(k=>k!=='Dashboard'&&matches(tools[k])).map(k=>link(k)).join('')+
     rows.filter(r=>matches([r.name,r.staff,r.service.name,r.time].join(' '))).map(visit).join('')||'<p>No matches</p>'
  }
  input.oninput()
  input.focus()
 }
}
document.addEventListener('click',event=>{
 const control=event.target.closest('button,a')
 if(!control)return
 const d=control.dataset
 if(control.id==='close'||control.hash==='#main') modal.close()
 else if(control.id==='sessionToggle'){
   studio.session.toggle()
   draw()
   openPanel('Settings')
   $('#sessionToggle').focus()
 }
 else if(d.edit){
   if(!modal.open)modal.showModal()
   studio.edit(d.edit,d.record===''?null:Number(d.record),offset,(key,destination)=>{
     offset=destination
     selected='Everyone'
     draw()
     openPanel(key)
   })
   modal.scrollTop=0
 }
 else if(d.panel) openPanel(d.panel)
 else if(d.visit!==undefined) openPanel('Visit',Number(d.visit))
 else if(d.day!==undefined){offset=Number(d.day)?offset+Number(d.day):0;draw()}
 else if(d.view){view=d.view;draw();$('[data-view="'+view+'"]').focus()}
 else if(d.shift!==undefined){offset+=Number(d.shift);view='Day';draw();$('#date').focus()}
})
document.addEventListener('change',({target})=>{
 if(target.id==='period')duration=Number(target.value)
 else if(target.id==='staff')selected=text(target.value)
 else return
 draw()
 $('#'+target.id).focus()
})
draw()




window.addEventListener('pageshow',event=>{if(event.persisted){modal.close();draw()}})

