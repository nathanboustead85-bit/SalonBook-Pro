// A single, versioned snapshot. Never enumerate or clear unrelated origin storage.
const key = 'boustio.dashboard.practice.v1'
const limit = 512 * 1024
function check(ok) {
  if (!ok) throw new Error('Invalid practice data')
}
function name(value, size=50) {
  check(typeof value==='string' && value.trim() && value.length<=size)
  return value
}
function service(item) {
  const {price,duration} = item
  check(Number.isFinite(price) && price>=0 && price<=999999.99 && Math.round(price*100)/100===price)
  check(Number.isInteger(duration) && duration>=15 && duration<=480 && duration%15===0)
  return {name:name(item.name),price,duration}
}
function unpack(raw, defaults) {
  check(raw.length<=limit)
  const {records,days,serial} = JSON.parse(raw)
  const clean = {}
  for (const group of Object.keys(defaults)) {
    const list = records[group]
    check(Array.isArray(list) && list.length>=defaults[group].length)
    clean[group]=list.map(item=>{
      if(group==='Services')return service(item)
      if(group==='Employees')return {name:name(item.name),role:name(item.role,40)}
      return {name:name(item.name)}
    })
    check(new Set(clean[group].map(item=>item.name.toLowerCase())).size===list.length)
  }
  check(Number.isSafeInteger(serial) && serial>=defaults.Customers.length && serial<10000000)
  check(Array.isArray(days))
  const calendar=new Map()
  for(const [day,rows] of days){
    check(typeof day==='string' && new Date(day).toISOString().slice(0,10)===day && !calendar.has(day))
    check(Array.isArray(rows))
    const ids=new Set(), occupied=new Set()
    calendar.set(day,rows.map(({index,customer,employee,serviceId,slot,service:entry})=>{
      check(Number.isInteger(index) && index>=0 && index<serial && !ids.has(index))
      ids.add(index)
      for(const [id,group] of [[customer,'Customers'],[employee,'Employees'],[serviceId,'Services']]){
        check(Number.isInteger(id) && id>=0 && id<clean[group].length)
      }
      const snapshot=service(entry)
      check(Number.isInteger(slot) && slot>=0 && slot*30+snapshot.duration<=480)
      for(let i=slot*2;i<slot*2+snapshot.duration/15;i++){
        for(const token of ['c'+customer+'-'+i,'e'+employee+'-'+i]){
          check(!occupied.has(token))
          occupied.add(token)
        }
      }
      return {index,customer,employee,serviceId,slot,service:snapshot}
    }))
  }
  return {records:clean,calendar,serial}
}

export function practiceSession(defaults, snapshot) {
  let enabled=false, stale=false, warning=''
  function save() {
    try {
      const raw=JSON.stringify(snapshot())
      unpack(raw,defaults)
      sessionStorage.setItem(key,raw)
      enabled=true
      stale=false
      warning=''
    } catch {
      warning='Could not save these changes. They are in memory only. Check browser storage before reloading.'
    }
  }
  function clear(){
    try {
      sessionStorage.removeItem(key)
      enabled=false
      stale=false
      warning=''
    } catch {
      warning='Unable to remove the saved copy. Check browser storage permissions.'
    }
  }
  function restore(){
    try {
      const raw=sessionStorage.getItem(key)
      if(raw===null)return
      const result=unpack(raw,defaults)
      enabled=true
      return result
    } catch {
      stale=true
      warning='Saved practice data could not be restored. Using fresh samples. Clear the saved copy before enabling recovery.'
    }
  }
  function settings(){
    return '<h3>Practice session</h3><p>Keep sample records across reloads in this browser tab. Only use fictional details. Browser session recovery may restore this tab.</p>'+
      '<button class="primary" id="sessionToggle">'+(enabled||stale?'Clear saved copy':'Keep changes in this tab')+'</button>'+
      '<p>Clearing the saved copy leaves current edits in memory until reload.</p>'
  }
  return {restore,settings,changed(){if(enabled)save()},toggle(){if(enabled||stale)clear();else save()},
    get warning(){return warning},get label(){return warning?'Check Settings':enabled?'Saved in this tab':'Changes reset on reload'}}
}
