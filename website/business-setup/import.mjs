// Values only. Never fetch workbook relationships or execute spreadsheet expressions.
function check(ok){if(!ok)throw Error('Invalid or unsupported file')}
function csv(text,separator){
  // Excel may declare the dialect on a line before the actual CSV header.
  // Only consume a complete directive at the start of a CSV, never in TSV.
  const declaration=separator===null&&/^sep=([,;])(?:\r\n|\r|\n)/i.exec(text)
  if(declaration){
    separator=declaration[1]
    text=text.slice(declaration[0].length)
  }
  // Otherwise infer the dialect from the header. Quoted separators are data.
  const separators=[',',';','\t']
  const result=[]
  let row=[],field='',quoted=false,closed=false
  for(let i=0;i<=text.length;i++){
    const c=text[i]??'\n'
    if(quoted){
      if(c==='"'){
        if(text[i+1]==='"'){field+='"';i++}
        else{quoted=false;closed=true}
      }else field+=c
    }else if((separator?c===separator:separators.includes(c))||c==='\n'||c==='\r'){
      row.push(field.trim());field='';closed=false
      check(row.length<=32)
      if(c!=='\n'&&c!=='\r')separator??=c
      else{
        check(separator||!row.some(Boolean))
        if(c==='\r'&&text[i+1]==='\n')i++
        if(row.some(Boolean)){
          if(declaration&&!result.length)check(row.length>=2)
          check(result.length<1001)
          result.push(row)
        }
        row=[]
      }
    }else if(c==='"'&&!field&&!closed)quoted=true
    else{
      check(!closed&&!(result.length===0&&separators.includes(c)))
      field+=c
    }
  }
  check(!quoted)
  return result
}
const decode=bytes=>new TextDecoder('utf-8',{fatal:true}).decode(bytes)
// Excel Unicode text exports declare byte order. Never guess an encoding for workbook XML.
function delimitedText(bytes){
  const encoding=bytes[0]===255&&bytes[1]===254?'utf-16le':
    bytes[0]===254&&bytes[1]===255?'utf-16be':'utf-8'
  const text=new TextDecoder(encoding,{fatal:true}).decode(bytes)
  check(!text.includes('\u0000'))
  return text
}
async function workbook(bytes){
  const view=new DataView(bytes.buffer),u16=i=>view.getUint16(i,true),u32=i=>view.getUint32(i,true)
  const end=bytes.length-22,parts=new Map()
  check(end>0&&u32(end)===0x06054b50&&u16(end+10)<=128&&u16(end+20)===0)
  let at=u32(end+16),total=0
  for(let n=0;n<u16(end+10);n++){
    check(u32(at)===0x02014b50&&!(u16(at+8)&1))
    const method=u16(at+10),size=u32(at+20),length=u32(at+24),offset=u32(at+42)
    const name=decode(bytes.slice(at+46,at+46+u16(at+28)))
    check(!parts.has(name)&&!name.includes('..')&&!/vbaProject|externalLinks|embeddings|activex/i.test(name))
    check(u32(offset)===0x04034b50&&u16(offset+8)===method)
    const start=offset+30+u16(offset+26)+u16(offset+28)
    check(start+size<=end&&length<=2097152&&(total+=length)<=4194304)
    parts.set(name,{method,start,size,length,crc:u32(at+16)})
    at+=46+u16(at+28)+u16(at+30)+u16(at+32)
  }
  check(at===end&&[...parts.keys()].filter(n=>/^xl\/worksheets\/[^/]+\.xml$/.test(n)).length===1)
  async function xml(path){
    const {method,start,size,length,crc}=parts.get(path)
    let data=bytes.slice(start,start+size)
    if(method===8){
      const reader=new Blob([data]).stream().pipeThrough(new DecompressionStream('deflate-raw')).getReader()
      data=new Uint8Array(length)
      let count=0
      try{
        while(true){
          const {value,done}=await reader.read()
          if(done)break
          check(count+value.length<=length)
          data.set(value,count);count+=value.length
        }
        check(count===length)
      }finally{await reader.cancel()}
    }else check(method===0&&size===length)
    let sum=-1
    for(const b of data){sum^=b;for(let i=0;i<8;i++)sum=(sum>>>1)^((sum&1)?0xedb88320:0)}
    check(((~sum)>>>0)===crc)
    const text=decode(data)
    check(!/<!DOCTYPE|<!ENTITY/i.test(text))
    const doc=new DOMParser().parseFromString(text,'application/xml')
    check(!doc.querySelector('parsererror'))
    return doc
  }
  const tags=(el,tag)=>Array.from(el.getElementsByTagNameNS('*',tag))
  const book=await xml('xl/workbook.xml')
  const settings=tags(book,'workbookPr')
  check(tags(book,'sheet').length===1&&settings.length<=1)
  const epoch=settings[0]?.getAttribute('date1904')
  check(epoch==null||['0','false'].includes(epoch.trim()))
  // Read displayed text without copying phonetic guides or formatting whitespace.
  function displayed(node){
    return tags(node,'t').filter(t=>t.parentElement===node||
      (t.parentElement.localName==='r'&&t.parentElement.parentElement===node))
      .map(t=>t.textContent).join('')
  }
  const shared=parts.has('xl/sharedStrings.xml')?tags(await xml('xl/sharedStrings.xml'),'si').map(displayed):[]
  const sheet=await xml('xl/worksheets/sheet1.xml')
  check(!tags(sheet,'f').length)
  // Excel can omit the row number. Infer it from the first cell, never from
  // the record count, because a sheet may skip empty rows.
  let previousRow=0
  return tags(sheet,'row').map(row=>{
    const declared=row.getAttribute('r')
    check(declared===null||/^\d+$/.test(declared))
    let rowNumber=declared===null?null:Number(declared)
    const values=[]
    for(const cell of tags(row,'c')){
      const address=/^([A-Z]{1,2})(\d+)$/.exec(cell.getAttribute('r'))
      check(address&&cell.parentElement===row)
      const col=address[1],cellRow=Number(address[2])
      rowNumber??=cellRow
      check(rowNumber===cellRow)
      const i=[...col].reduce((v,c)=>v*26+c.charCodeAt(0)-64,0)-1
      check(i<32&&values[i]===undefined)
      const type=cell.getAttribute('t')||'n'
      check(['s','inlineStr','str','n'].includes(type))
      const data=tags(cell,'v'),inline=tags(cell,'is')
      check(data.length<=1&&inline.length<=1)
      const v=data[0]?.textContent.trim()??''
      if(type==='s'){
        // Number('') would silently substitute the first shared string.
        check(!inline.length&&/^\d+$/.test(v)&&Number(v)<shared.length)
        values[i]=shared[Number(v)].trim()
      }else if(type==='inlineStr'){
        check(!data.length)
        values[i]=inline.length?displayed(inline[0]).trim():''
      }else{
        check(!inline.length)
        values[i]=v
      }
    }
    if(rowNumber!==null){
      check(rowNumber>previousRow&&rowNumber<=1048576)
      previousRow=rowNumber
    }
    return Array.from(values,v=>v??'')
  }).filter(row=>row.some(Boolean))
}
export async function parse(file){
  check(file&&file.size>0&&file.size<=1048576)
  const bytes=new Uint8Array(await file.arrayBuffer())
  const excel=/\.xlsx$/i.test(file.name)
  const tab=/\.tsv$/i.test(file.name)
  check(excel||tab||/\.csv$/i.test(file.name))
  const table=excel?await workbook(bytes):csv(delimitedText(bytes),tab?'\t':null)
  check(table.length>=2&&table.length<=1001&&table[0].every(Boolean)&&
    table.every(row=>row.length<=table[0].length&&row.every(value=>value.length<=300&&(!/^[=+@-]/.test(value)||/^\+44 *7700 *900\d{3}$/.test(value)))))
  return table
}
// Treat export values as local calendar fields. Never guess the order of day and month.
const englishMonths=new Map()
for(const [index,name] of ['january','february','march','april','may','june','july','august','september','october','november','december'].entries()){
  englishMonths.set(name,index+1)
  englishMonths.set(name.slice(0,3),index+1)
}
englishMonths.set('sept',9)

function appointmentFields(row,format,number){
  const invalid=field=>{
    const error=new Error('Check '+field+' in record '+number+'.')
    error.importField=field
    error.record=number
    throw error
  }
  if(row.date){
    let value=row.date
    // Check the text before conversion so a tiny time fraction cannot round to zero.
    const serial=/^(\d{5})(?:[.,]0+)?$/.exec(value)
    if(serial)value=new Date((Number(serial[1])-25569)*86400000).toISOString().slice(0,10)
    // Never let Date.parse guess the order or the language of a written date.
    const dayFirst=/^(\d{1,2}) +([a-z]{3,9}) +(\d{4})$/i.exec(value)
    const monthFirst=/^([a-z]{3,9}) +(\d{1,2}),? +(\d{4})$/i.exec(value)
    if(dayFirst||monthFirst){
      const match=dayFirst??monthFirst
      const month=englishMonths.get(match[dayFirst?2:1].toLowerCase())
      if(!month)invalid('date')
      if(format!==(dayFirst?'dmy':'mdy'))invalid('date format')
      value=match[3]+'-'+String(month).padStart(2,'0')+'-'+match[dayFirst?1:2].padStart(2,'0')
    }
    const parts=/^(\d{1,2})([./-])(\d{1,2})\2(\d{4})$/.exec(value)
    if(parts){
      if(!['dmy','mdy'].includes(format))invalid('date format')
      const [day,month]=format==='dmy'?[parts[1],parts[3]]:[parts[3],parts[1]]
      value=parts[4]+'-'+month.padStart(2,'0')+'-'+day.padStart(2,'0')
    }
    if(!/^\d{4}-\d{2}-\d{2}$/.test(value)||!Number.isFinite(Date.parse(value))||
       new Date(value).toISOString().slice(0,10)!==value)invalid('date')
    row.date=value
  }
  if(row.start){
    let mins
    if(/^0(?:[.,]\d+)?$/.test(row.start)){
      // The file parser has already separated fields and handled CSV quoting.
      const raw=Number(row.start.replace(',','.'))*1440
      mins=Math.round(raw)
      if(Math.abs(raw-mins)>=0.00001||mins>=1440)invalid('start time')
    }else{
      const parts=/^(\d{1,2}):([0-5]\d)(?::00)?\s*(am|pm)?$/i.exec(row.start)
      if(!parts)invalid('start time')
      let hour=Number(parts[1])
      if(parts[3]){
        if(hour<1||hour>12)invalid('start time')
        hour=hour%12+(parts[3].toLowerCase()==='pm'?12:0)
      }else if(hour>23)invalid('start time')
      mins=hour*60+Number(parts[2])
    }
    row.start=String(Math.floor(mins/60)).padStart(2,'0')+':'+String(mins%60).padStart(2,'0')
  }
}

export function mapped(table,columns,format='iso'){
  return mapRows(table,columns,false,format)
}

function mapRows(table,columns,staged,format){
  const indexes=Object.values(columns).filter(i=>i>=0)
  const split=columns.first>=0||columns.last>=0
  check((split?columns.name<0&&columns.first>=0:columns.name>=0)&&columns.email>=0&&new Set(indexes).size===indexes.length)
  const count=['date','start','service','staff'].filter(k=>columns[k]>=0).length
  check(count===0||count===4)
  return table.slice(1).map((row,index)=>{
    const r=Object.fromEntries(Object.entries(columns).map(([k,i])=>[k,row[i]??'']))
    if(split)r.name=[r.first,r.last].filter(Boolean).join(' ')
    delete r.first;delete r.last
    for(const key of ['preferredName','notes','phone'])if(!r[key])delete r[key]
    if(r.phone){
      r.phone=r.phone.replace(/[ ()-]/g,'').replace(/^\+44/,'0')
      if(/^7700900\d{3}$/.test(r.phone))r.phone='0'+r.phone
      if(!staged)check(/^07700900\d{3}$/.test(r.phone))
    }
    appointmentFields(r,format,index+1)
    return r
  })
}

// Keep unsupported values intact so the server can flag the original record.
function serviceMinutes(value){
  const hours=/^([0-9])\s*(?:hours?|hrs?|h)(?:\s*([0-5]?[0-9])\s*(?:minutes?|mins?|m))?$/i.exec(value)
  if(hours)return String(Number(hours[1])*60+Number(hours[2]??0))
  return /^(\d{1,3})\s*(?:minutes?|mins?|m)$/i.exec(value)?.[1]??value
}

function sterling(value){
  const marked=/^(?:£|GBP)\s*([\d,.]+)$/i.exec(value)??/^([\d,.]+)\s+GBP$/i.exec(value)
  if(!marked||!/^(?:\d{1,6}|[1-9]\d{0,2},\d{3})(?:\.\d{1,2})?$/.test(marked[1]))return value
  return marked[1].replace(',','')
}

export function catalogue(table,columns){
  check(table.length<=101)
  const keys=['service','duration','price','staff']
  const indexes=keys.map(k=>columns[k])
  check(indexes.every(i=>Number.isInteger(i)&&i>=0&&i<table[0].length)&&new Set(indexes).size===4)
  return table.slice(1).map(row=>{
    const record=Object.fromEntries(keys.map(k=>[k,row[columns[k]]??'']))
    record.duration=serviceMinutes(record.duration)
    record.price=sterling(record.price)
    return record
  })
}

// Mirror optional profile checks before sending any part of a staged file.
// Corrections are exported, so messages must never contain the source values.
function profileIssues(row,issue){
  const preferred=row.preferredName??'',notes=row.notes??''
  if(preferred&&(preferred.length>100||/[\x00-\x1f]/.test(preferred)||
      !/^[\p{L}][\p{L}\p{M} .’'-]{0,59}$/u.test(preferred.trim())))
    issue('Invalid preferred name')
  if(notes.length>300||/[\x00-\x1f]/.test(notes))issue('Use a single line of up to 300 characters for notes')
  else if(/^[=+@-]/.test(notes.trim())||/(?:\d[ -]?){12}/.test(notes))
    issue('Remove formulas and long numbers from notes')
}

function contactIssues(rows,skipExact=false){
  const emails=new Map(),phones=new Map(),issues=[]
  rows.forEach((r,i)=>{
    const record=i+1
    const issue=(reason,first='')=>issues.push({record,reason,first})
    function unique(map,value,reason){
      if(map.has(value)){
        const first=map.get(value),prior=rows[first-1]
        if(skipExact&&prior.email.trim().toLowerCase()===email&&
          ['name','phone','preferredName','notes'].every(k=>(prior[k]??'').trim()===(r[k]??'').trim()))return
        issue(reason,first)
      }
      else map.set(value,record)
    }
    profileIssues(r,issue)
    if(r.date||r.start||r.staff||r.service)issue('Separate appointments from contacts')
    if(!/^[\p{L}][\p{L}\p{M} .’'-]{0,79}$/u.test(r.name?.trim()??''))issue('Invalid contact name')
    const email=r.email.trim().toLowerCase()
    if(!/^\w[\w.+-]{0,62}@example\.test$/.test(email))issue('Invalid test email')
    else unique(emails,email,'Duplicate email')
    if(Object.hasOwn(r,'phone')){
      if(!/^07700900\d{3}$/.test(r.phone))issue('Invalid fictional phone')
      else {
        const emailMatch=emails.get(email),phoneMatch=phones.get(r.phone)
        if(emailMatch&&emailMatch!==record&&phoneMatch&&emailMatch!==phoneMatch){
          issues.push({record,reason:'Email matches contact '+emailMatch+' but phone matches contact '+phoneMatch,
            first:'',emailMatch,phoneMatch})
        }
        unique(phones,r.phone,'Duplicate phone')
      }
    }
  })
  return issues
}

export function inspectContacts(table,columns,skipExact=false){
  const rows=mapRows(table,columns,true)
  return {rows,issues:contactIssues(rows,skipExact)}
}

export function contactStage(rows,index,skipExact=false){
  check(rows.length>400&&rows.length<=1000&&Number.isInteger(index)&&index>=0&&index*250<rows.length)
  check(!contactIssues(rows,skipExact).length)
  return rows.slice(index*250,index*250+250)
}

// Match complete labels only. Never infer a field from customer data.
export function columnSuggestions(headers,catalogueMode=false){
  const service=['Service','Treatment','Service name','Treatment name','Appointment service']
  const staff=['Staff','Professional','Employee','Staff name','Staff member','Team member','Stylist','Therapist','Practitioner','Employee name','Assigned staff']
  const fields=catalogueMode?{
    service,duration:['Duration','Minutes','Duration minutes','Duration (mins)','Service duration (minutes)','Duration mins'],
    price:['Price','Price GBP','Price (£)','Price (GBP)','Service price','Service price GBP'],staff
  }:{
    name:['Name','Full name','Customer','Client name','Customer name','Client full name','Customer full name'],
    email:['Email','Email address','E-mail','Client email','Customer email','Client email address','Customer email address','E-mail address'],
    first:['First name','Given name','First name (required)','Client first name','Customer first name'],
    last:['Surname','Last name','Family name','Client surname','Client last name','Customer last name','Customer surname'],
    preferredName:['Preferred name','Nickname','Client preferred name'],
    phone:['Phone','Mobile','Telephone','Phone number','Mobile number','Mobile phone','Client phone','Client mobile','Customer mobile','Customer phone','Mobile phone number','Client phone number','Customer phone number'],
    notes:['Notes','Customer notes','Client notes','Note'],
    date:['Date','Appointment date','Booking date','Visit date','Appointment start date'],
    start:['Start','Start time','Time','Appointment time','Booking time','Booking start time','Appointment start time'],
    service,staff
  }
  const normal=value=>value.trim().replace(/([a-z])([A-Z])/g,'$1 $2').toLowerCase().replace(/[_\s-]+/g,' ')
  const labels=headers.map(normal)
  const suggestions=Object.entries(fields).map(([key,aliases])=>{
    const allowed=new Set(aliases.map(normal))
    const matches=labels.flatMap((label,i)=>allowed.has(label)?[i]:[])
    return {key,label:aliases[0],matches,review:matches.length>1}
  })
  const has=key=>suggestions.some(s=>s.key===key&&s.matches.length)
  if(has('name')&&(has('first')||has('last'))){
    for(const s of suggestions)if(['name','first','last'].includes(s.key)&&s.matches.length)s.review=true
  }
  return suggestions
}

export function readiness(rows){
  const issues=[]
  rows.forEach((r,i)=>{
    const add=reason=>issues.push({record:i+1,reason})
    profileIssues(r,add)
    if(!r.name?.trim())add('Enter a customer name')
    if(!/^\w[\w.+-]{0,62}@example\.test$/i.test(r.email.trim()))add('Enter a valid @example.test address')
    const fields=['date','start','service','staff']
    if(!fields.some(k=>r[k]?.trim()))return
    const missing=fields.filter(k=>!r[k]?.trim())
    if(missing.length)add('Complete appointment fields · '+missing.join(' / '))
    if(r.start&&!/:(00|15|30|45)$/.test(r.start))add('Choose a quarter-hour start')
  })
  return issues
}

export function scheduleIssues(rows,services){
  const issues=[],dates=new Map(),contacts=new Map(),phones=new Map()
  rows.forEach((r,i)=>{
    const record=i+1
    const issue=reason=>issues.push({record,reason})
    if(!r.date||!r.start||!r.service||!r.staff)return issue('Include one complete appointment on every row')
    const matches=services.filter(s=>s.name.trim().toLowerCase()===r.service.trim().toLowerCase())
    if(matches.length!==1||!Number.isInteger(matches[0].durationMinutes)||matches[0].durationMinutes<=0)
      return issue('Match one active service with a valid duration')
    const [h,m]=r.start.split(':').map(Number)
    const start=h*60+m,end=start+matches[0].durationMinutes
    // The server accepts only same-day closing times through 23:59.
    if(end>=1440)return issue('Choose a start time that finishes before midnight')
    const staff=r.staff.trim().toLowerCase(),email=r.email.trim().toLowerCase()
    // Check identities across all batches without copying contact data into corrections.
    const priorContact=contacts.get(email)
    if(priorContact){
      const first=rows[priorContact-1]
      for(const [key,label] of [['name','name'],['phone','phone'],['preferredName','preferred name'],['notes','notes']]){
        const value=r[key]?.trim()
        if(value&&value!==first[key]?.trim())issue('Check customer '+label+' against record '+priorContact)
      }
    }else contacts.set(email,record)
    const phone=r.phone?.trim()
    if(phone){
      const owner=phones.get(phone)
      if(owner&&owner.email!==email)issue('Phone belongs to another contact in record '+owner.record)
      else if(!owner)phones.set(phone,{email,record})
    }
    const day=dates.get(r.date)||[]
    // One example per resource keeps the correction list bounded across batches.
    const overlaps=p=>start<p.end&&p.start<end
    const staffConflict=day.find(p=>p.staff===staff&&overlaps(p))
    const customerConflict=day.find(p=>p!==staffConflict&&p.email===email&&overlaps(p))
    if(staffConflict)issue('Reschedule the staff overlap with record '+staffConflict.record)
    if(customerConflict)issue('Reschedule the customer overlap with record '+customerConflict.record)
    day.push({record,staff,email,start,end})
    dates.set(r.date,day)
  })
  return issues
}

// A later appointment batch is advisory only. It cannot carry approval or recovery state.
export function availabilityIssues(reply,slug,count){
  check(Number.isInteger(count)&&count>=1&&count<=150)
  check(reply&&Object.keys(reply).length===3&&reply.slug===slug&&reply.synthetic===true&&
    Array.isArray(reply.issues)&&reply.issues.length<=count)
  const seen=new Set()
  for(const entry of reply.issues){
    check(entry&&Object.keys(entry).every(key=>['row','issue','related'].includes(key)))
    const {row,issue,related}=entry
    check(Number.isInteger(row)&&row>=2&&row<=count+1&&!seen.has(row))
    check(typeof issue==='string'&&issue.trim().length>0)
    if(Object.hasOwn(entry,'related'))check(Number.isInteger(related)&&related>=2&&related<row)
    seen.add(row)
  }
  return reply.issues
}
